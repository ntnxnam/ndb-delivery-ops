import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { discoverSkills, lintAll, lintSkill, loadRuntime, parseArgs, parseJudgeOutput, runJob } = await import(
  '../scripts/eval-skills.mjs'
);

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'eval-skills.mjs');

function scenario(id, skill, extra = {}) {
  return { id, skills: [skill], query: `do ${id}`, expected_behavior: ['answers the request'], ...extra };
}

function makeRoot(t) {
  const root = mkdtempSync(join(os.tmpdir(), 'eval-skills-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function addSkill(root, pack, name, evals) {
  const dir = join(root, pack, 'skills', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: Fixture skill. Use when testing.\n---\n# ${name}\n`);
  if (evals !== undefined) {
    mkdirSync(join(dir, 'evals'), { recursive: true });
    writeFileSync(join(dir, 'evals', 'evals.json'), typeof evals === 'string' ? evals : JSON.stringify(evals));
  }
  return dir;
}

function lintOne(root, name, opts) {
  const [skill] = discoverSkills(root, { skill: name });
  return lintSkill(skill, opts);
}

function runCli(args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, NAI_API_KEY: '' } });
}

test('discovers skills across packs and skips symlinked aliases and non-skill folders', (t) => {
  const root = makeRoot(t);
  addSkill(root, 'alpha', 'one');
  addSkill(root, 'beta', 'two', [scenario('a', 'two')]);
  mkdirSync(join(root, 'beta', 'skills', 'contracts'), { recursive: true });
  symlinkSync(join(root, 'alpha', 'skills', 'one'), join(root, 'alpha', 'skills', 'one-alias'));

  const all = discoverSkills(root);
  assert.deepEqual(all.map((s) => `${s.pack}/${s.name}`), ['alpha/one', 'beta/two']);
  assert.equal(all[0].evalsPath, null);
  assert.ok(all[1].evalsPath.endsWith(join('evals', 'evals.json')));
  assert.deepEqual(discoverSkills(root, { pack: 'beta' }).map((s) => s.name), ['two']);
});

test('valid evals file with existing files passes', (t) => {
  const root = makeRoot(t);
  const dir = addSkill(root, 'p', 'good', [
    scenario('first', 'good', { files: ['reference/input.csv'] }),
    scenario('second', 'good'),
    scenario('third', 'good', { skills: ['good', 'other'] }),
  ]);
  mkdirSync(join(dir, 'reference'));
  writeFileSync(join(dir, 'reference', 'input.csv'), 'a,b\n');

  const r = lintOne(root, 'good', { requireMin: 3 });
  assert.deepEqual(r.errors, []);
  assert.equal(r.count, 3);
});

test('reports invalid JSON and non-array files', (t) => {
  const root = makeRoot(t);
  addSkill(root, 'p', 'broken', '{not json');
  addSkill(root, 'p', 'object', { id: 'x' });

  assert.match(lintOne(root, 'broken').errors[0], /invalid JSON/);
  assert.deepEqual(lintOne(root, 'object').errors, ['evals.json must be a JSON array']);
});

test('reports missing and mistyped fields per scenario', (t) => {
  const root = makeRoot(t);
  addSkill(root, 'p', 'fields', [
    { id: 'Not_Kebab', skills: ['fields'], query: 'q', expected_behavior: ['b'] },
    { id: 'no-query', skills: ['fields'], query: '  ', expected_behavior: ['b'] },
    { id: 'no-behaviour', skills: ['fields'], query: 'q', expected_behavior: [] },
    { id: 'blank-behaviour', skills: ['fields'], query: 'q', expected_behavior: [''] },
    { id: 'wrong-skill', skills: ['someone-else'], query: 'q', expected_behavior: ['b'] },
    { id: 'skills-string', skills: 'fields', query: 'q', expected_behavior: ['b'] },
    { id: 'files-string', skills: ['fields'], query: 'q', expected_behavior: ['b'], files: 'x.md' },
    { skills: ['fields'], query: 'q', expected_behavior: ['b'] },
    'not-an-object',
  ]);

  const errors = lintOne(root, 'fields').errors.join('\n');
  assert.match(errors, /Not_Kebab: id must be kebab-case/);
  assert.match(errors, /no-query: query must be a non-empty string/);
  assert.match(errors, /no-behaviour: expected_behavior must be a non-empty array/);
  assert.match(errors, /blank-behaviour: expected_behavior items must be non-empty strings/);
  assert.match(errors, /wrong-skill: skills must include "fields"/);
  assert.match(errors, /skills-string: skills must be an array/);
  assert.match(errors, /files-string: files must be an array/);
  assert.match(errors, /\[7\] id must be a non-empty string/);
  assert.match(errors, /\[8\] must be an object/);
});

test('reports duplicate ids, missing files and paths that leave the skill folder', (t) => {
  const root = makeRoot(t);
  addSkill(root, 'p', 'paths', [
    scenario('dup', 'paths'),
    scenario('dup', 'paths'),
    scenario('missing', 'paths', { files: ['reference/nope.md'] }),
    scenario('escape', 'paths', { files: ['../other/SKILL.md'] }),
    scenario('absolute', 'paths', { files: ['/etc/hosts'] }),
  ]);

  const errors = lintOne(root, 'paths').errors.join('\n');
  assert.match(errors, /dup: duplicate id/);
  assert.match(errors, /missing: file not found: reference\/nope\.md/);
  assert.match(errors, /escape: file must be relative/);
  assert.match(errors, /absolute: file must be relative/);
});

test('--require-min fails short files; --require-all fails skills without evals', (t) => {
  const root = makeRoot(t);
  addSkill(root, 'p', 'short', [scenario('only', 'short')]);
  addSkill(root, 'p', 'none');
  const skills = discoverSkills(root);

  assert.equal(lintAll(skills).ok, true);
  const min = lintAll(skills, { requireMin: 3 });
  assert.equal(min.ok, false);
  assert.match(min.results.find((r) => r.skill.name === 'short').errors[0], /1 scenario\(s\); at least 3 required/);
  assert.deepEqual(min.results.find((r) => r.skill.name === 'none').errors, []);
  const all = lintAll(skills, { requireAll: true });
  assert.deepEqual(all.results.find((r) => r.skill.name === 'none').errors, ['missing evals/evals.json']);
});

test('CLI lint exit codes', (t) => {
  const root = makeRoot(t);
  addSkill(root, 'p', 'none');
  assert.equal(runCli(['--lint', '--require-min', '3', '--root', root]).status, 0);
  assert.equal(runCli(['--lint', '--require-all', '--root', root]).status, 1);
  addSkill(root, 'p', 'short', [scenario('only', 'short')]);
  const res = runCli(['--lint', '--require-min', '3', '--root', root]);
  assert.equal(res.status, 1);
  assert.match(res.stdout, /✗ p\/short/);
  assert.equal(runCli(['--lint', '--skill', 'missing', '--root', root]).status, 1);
});

test('CLI dry run lists scenarios without calling models', (t) => {
  const root = makeRoot(t);
  addSkill(root, 'p', 'demo', [scenario('one', 'demo'), scenario('two', 'demo')]);
  const res = runCli(['--model', 'haiku', '--dry-run', '--root', root]);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /2 scenario\(s\) across 1 skill\(s\)/);
  assert.match(res.stdout, /p\/demo\s+one/);
  assert.match(res.stdout, /dry run — no model calls/);
});

test('runJob drives read_skill_file and grades with the judge', async (t) => {
  const root = makeRoot(t);
  const dir = addSkill(root, 'p', 'loop', [scenario('one', 'loop', { expected_behavior: ['reads the contract', 'cites it'] })]);
  mkdirSync(join(dir, 'reference'));
  writeFileSync(join(dir, 'reference', 'CONTRACT.md'), 'contract body');
  const [skill] = discoverSkills(root);
  const [{ scenarios }] = lintAll([skill]).results;

  const rt = await loadRuntime();
  const calls = [];
  const fake = {
    ...rt,
    completeChat: async (messages, options) => {
      calls.push({ messages: structuredClone(messages), options });
      if (options.model === 'judge-id') {
        return {
          content: '{"verdicts":[{"index":1,"pass":true,"reason":"read it"},{"index":2,"pass":false,"reason":"no citation"}]}',
          toolCalls: [],
          usage: { prompt_tokens: 5, completion_tokens: 2 },
        };
      }
      if (!messages.some((m) => m.role === 'tool')) {
        return {
          content: '',
          toolCalls: [{ id: 'c1', name: 'read_skill_file', arguments: '{"name":"loop","path":"reference/CONTRACT.md"}' }],
          usage: { prompt_tokens: 10, completion_tokens: 1 },
        };
      }
      return { content: 'final answer', toolCalls: [], usage: { prompt_tokens: 20, completion_tokens: 3 } };
    },
  };

  const result = await runJob(fake, { skill, scenario: scenarios[0], model: 'm', modelId: 'model-id', judgeId: 'judge-id' }, 4);
  assert.equal(result.error, undefined);
  assert.equal(result.passed, 1);
  assert.equal(result.total, 2);
  assert.equal(result.passRate, 0.5);
  assert.deepEqual(result.toolCalls, [{ name: 'read_skill_file', path: 'reference/CONTRACT.md', ok: true }]);
  assert.deepEqual(result.usage.candidate, { promptTokens: 30, completionTokens: 4 });
  assert.equal(result.verdicts[1].reason, 'no citation');
  const system = calls[0].messages[0].content;
  assert.match(system, /Skill description: Fixture skill/);
  assert.match(system, /- reference\/CONTRACT\.md/);
  assert.match(calls[1].messages.at(-1).content, /contract body/);
});

test('parseArgs validates flags', () => {
  assert.throws(() => parseArgs([]), /--lint or --model/);
  assert.throws(() => parseArgs(['--lint', '--model', 'haiku']), /mutually exclusive/);
  assert.throws(() => parseArgs(['--lint', '--require-min', '0']), /positive integer/);
  assert.throws(() => parseArgs(['--model']), /needs a value/);
  assert.throws(() => parseArgs(['--lint', '--bogus']), /unknown argument/);
  const opts = parseArgs(['--model', 'opus', '--concurrency', '4', '--min-pass-rate', '0.8', '--dry-run']);
  assert.equal(opts.model, 'opus');
  assert.equal(opts.concurrency, 4);
  assert.equal(opts.minPassRate, 0.8);
  assert.equal(opts.dryRun, true);
});

test('parseJudgeOutput accepts strict and fenced JSON and orders by index', () => {
  const strict = parseJudgeOutput(
    '{"verdicts":[{"index":2,"pass":false,"reason":"no table"},{"index":1,"pass":true,"reason":"cites keys"}]}',
    2
  );
  assert.deepEqual(strict, [
    { pass: true, reason: 'cites keys' },
    { pass: false, reason: 'no table' },
  ]);
  const fenced = parseJudgeOutput('```json\n{"verdicts":[{"index":1,"pass":true,"reason":"ok\\nextra"}]}\n```', 1);
  assert.deepEqual(fenced, [{ pass: true, reason: 'ok' }]);
  assert.deepEqual(parseJudgeOutput('[{"index":1,"pass":false,"reason":"r"}]', 1), [{ pass: false, reason: 'r' }]);
});

test('parseJudgeOutput rejects malformed verdicts', () => {
  assert.throws(() => parseJudgeOutput('Looks good to me', 1), /not valid JSON/);
  assert.throws(() => parseJudgeOutput('{"result":[]}', 1), /no verdicts array/);
  assert.throws(() => parseJudgeOutput('{"verdicts":[]}', 1), /expected 1/);
  assert.throws(() => parseJudgeOutput('{"verdicts":[{"index":3,"pass":true,"reason":"r"}]}', 1), /out of range/);
  assert.throws(
    () => parseJudgeOutput('{"verdicts":[{"index":1,"pass":true,"reason":"r"},{"index":1,"pass":true,"reason":"r"}]}', 2),
    /duplicate verdict index/
  );
  assert.throws(() => parseJudgeOutput('{"verdicts":[{"index":1,"pass":"yes","reason":"r"}]}', 1), /pass must be boolean/);
  assert.throws(() => parseJudgeOutput('{"verdicts":[{"index":1,"pass":true,"reason":" "}]}', 1), /reason must be/);
});
