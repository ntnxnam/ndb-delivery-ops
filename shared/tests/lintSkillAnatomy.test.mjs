import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

import { lintSkills, parseArgs } from '../scripts/lint-skill-anatomy.mjs';

const scriptPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'lint-skill-anatomy.mjs');
const tmpRoot = mkdtempSync(join(os.tmpdir(), 'skill-anatomy-'));
const packRoot = join(tmpRoot, 'agent-pack');
after(() => rmSync(tmpRoot, { recursive: true, force: true }));

const manifests = {
  lighthouse: { name: 'lighthouse', skills: [] },
  loom: { name: 'loom', skills: [] },
};

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function scenarios(skill, count = 3) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${skill}-${index + 1}`,
    skills: [skill],
    query: `Scenario ${index + 1} for ${skill}`,
    files: [],
    expected_behavior: ['Produces a cited answer'],
  }));
}

const OWNER = 'tpm-specialist';

function frontmatterFor(pack, name, overrides = {}) {
  return {
    name,
    description: `Builds a cited summary for a release. Use when the user asks for a ${name} summary.`,
    metadata: { pack, owner: OWNER, freedom: 'medium', status: 'active' },
    ...overrides,
  };
}

const COMPLIANT_BODY = [
  '# Example skill',
  '',
  'Builds a cited summary from release data.',
  '',
  '## Quick start',
  '',
  '1. Read [the contract](reference/CONTRACT.md) for inputs and outputs.',
  '2. Read [the guide](reference/GUIDE.md) for per-mode detail.',
  '3. Call `shared/src/services/exampleService.ts` through the pack tools.',
  '',
  'Background: [spec](https://example.com/spec).',
  '',
  '```text',
  'See ../outside.md and agent-pack/lighthouse/rules/x.mdc (example only)',
  '```',
  '',
].join('\n');

const LONG_GUIDE = ['# Guide', '', '## Contents', '', '- [Modes](#modes)', '- [Rules](#rules)', '', '## Modes', '']
  .concat(Array.from({ length: 110 }, (_, i) => `Line ${i + 1}`))
  .join('\n');

/**
 * @param {object} spec
 * @param {string} spec.pack folder pack
 * @param {string} spec.name folder name
 * @param {object|string|null} [spec.frontmatter] object → YAML, string → raw, null → none
 * @param {string} [spec.body]
 * @param {Record<string,string>} [spec.files] extra files relative to the skill folder
 * @param {false|unknown} [spec.evals] false → no evals/evals.json
 * @param {string|false} [spec.register] manifest pack, or false
 * @param {object} [spec.entry] extra manifest entry fields
 */
function makeSkill(spec) {
  const dir = join(packRoot, spec.pack, 'skills', spec.name);
  const fm = spec.frontmatter === undefined ? frontmatterFor(spec.pack, spec.name) : spec.frontmatter;
  const head = fm === null ? '' : `---\n${typeof fm === 'string' ? fm : YAML.stringify(fm)}---\n`;
  write(join(dir, 'SKILL.md'), head + (spec.body ?? '# Skill\n\nDoes one thing.\n'));
  for (const [rel, content] of Object.entries(spec.files || {})) write(join(dir, rel), content);
  if (spec.evals !== false) {
    const evals = spec.evals === undefined ? scenarios(spec.name) : spec.evals;
    write(join(dir, 'evals', 'evals.json'), typeof evals === 'string' ? evals : JSON.stringify(evals, null, 2));
  }
  const register = spec.register === undefined ? (spec.pack === 'shared' ? 'loom' : spec.pack) : spec.register;
  if (register) {
    const path = spec.pack === 'shared' ? `../shared/skills/${spec.name}/SKILL.md` : `skills/${spec.name}/SKILL.md`;
    manifests[register].skills.push({ name: spec.name, owner: OWNER, path, ...spec.entry });
  }
}

write(join(packRoot, 'lighthouse', 'context', 'domain', 'gates.md'), '# Gates\n');
write(join(packRoot, 'loom', 'context', 'plan-mode.md'), '# Plan mode\n');

makeSkill({
  pack: 'lighthouse',
  name: 'good-skill',
  frontmatter: frontmatterFor('lighthouse', 'good-skill', {
    'allowed-tools': 'lighthouse:release_gate_get',
    metadata: {
      pack: 'lighthouse',
      owner: OWNER,
      freedom: 'low',
      status: 'active',
      version: '1.0.0',
      audience: ['tpm'],
      context: ['context/domain/gates.md'],
    },
  }),
  body: COMPLIANT_BODY,
  files: { 'reference/CONTRACT.md': '# Contract\n\nInputs and outputs.\n', 'reference/GUIDE.md': LONG_GUIDE },
});

makeSkill({
  pack: 'shared',
  name: 'shared-good',
  frontmatter: frontmatterFor('shared', 'shared-good', {
    metadata: { pack: 'shared', owner: OWNER, freedom: 'high', status: 'draft', context: ['context/plan-mode.md'] },
  }),
});

makeSkill({
  pack: 'loom',
  name: 'manual-good',
  frontmatter: {
    name: 'manual-good',
    description: 'Runs the release pipeline end to end on explicit request.',
    'disable-model-invocation': true,
    metadata: { pack: 'loom', owner: OWNER, freedom: 'high', status: 'active' },
  },
});

makeSkill({ pack: 'lighthouse', name: 'no-frontmatter', frontmatter: null });
makeSkill({ pack: 'lighthouse', name: 'bad-yaml', frontmatter: 'name: bad-yaml\ndescription: [unclosed\n' });
makeSkill({ pack: 'lighthouse', name: 'list-frontmatter', frontmatter: '- name\n- description\n' });

makeSkill({
  pack: 'lighthouse',
  name: 'extra-keys',
  frontmatter: { ...frontmatterFor('lighthouse', 'extra-keys'), audience: ['tpm'], whenToUse: 'often' },
});

makeSkill({ pack: 'lighthouse', name: 'name-mismatch', frontmatter: frontmatterFor('lighthouse', 'Name_Mismatch') });
makeSkill({ pack: 'lighthouse', name: 'claude-helper' });
makeSkill({ pack: 'lighthouse', name: 'xml-name', frontmatter: frontmatterFor('lighthouse', '<b>xml-name</b>') });
makeSkill({ pack: 'lighthouse', name: 'long-name', frontmatter: frontmatterFor('lighthouse', 'a'.repeat(65)) });

makeSkill({
  pack: 'lighthouse',
  name: 'no-trigger',
  frontmatter: frontmatterFor('lighthouse', 'no-trigger', { description: 'Builds a cited summary for a release.' }),
});
makeSkill({
  pack: 'lighthouse',
  name: 'first-person',
  frontmatter: frontmatterFor('lighthouse', 'first-person', {
    description: 'I can help you build summaries. Use when the user asks for a summary.',
  }),
});
makeSkill({
  pack: 'loom',
  name: 'manual-trigger',
  frontmatter: frontmatterFor('loom', 'manual-trigger', {
    'disable-model-invocation': true,
    description: 'Runs the pipeline. Use when the user says run it.',
  }),
});
makeSkill({
  pack: 'lighthouse',
  name: 'long-desc',
  frontmatter: frontmatterFor('lighthouse', 'long-desc', { description: `Use when asked. ${'x'.repeat(1100)}` }),
});
makeSkill({
  pack: 'lighthouse',
  name: 'xml-desc',
  frontmatter: frontmatterFor('lighthouse', 'xml-desc', { description: 'Builds <summary> output. Use when asked.' }),
});
makeSkill({
  pack: 'lighthouse',
  name: 'no-desc',
  frontmatter: { name: 'no-desc', metadata: { pack: 'lighthouse', owner: OWNER, freedom: 'medium', status: 'active' } },
});

makeSkill({
  pack: 'lighthouse',
  name: 'long-body',
  body: Array.from({ length: 520 }, (_, i) => `Line ${i + 1}`).join('\n'),
});
makeSkill({ pack: 'lighthouse', name: 'heavy-body', body: `# Heavy\n\n${'word '.repeat(4500)}\n` });

makeSkill({
  pack: 'lighthouse',
  name: 'bad-links',
  body: [
    '# Bad links',
    '',
    'See [sibling](../good-skill/SKILL.md) and [abs](/etc/hosts).',
    'Load `agent-pack/lighthouse/rules/product-agnostic.mdc` first.',
    'Gate semantics live in context/domain/gates.md.',
    'Local notes at /Users/someone/notes.md and ~/notes/todo.md.',
    'Cites `apps/delivery-ops/server/routes/example.js` and `mcp/lighthouse/src/index.ts`.',
    '',
    '```bash',
    'cat ../../rules/product-agnostic.mdc',
    '```',
  ].join('\n'),
  files: { 'reference/NOTES.md': '# Notes\n\nSee [rules](../../../rules/x.mdc).\n' },
});

makeSkill({
  pack: 'lighthouse',
  name: 'orphan-ref',
  body: '# Orphan\n\nRead [contract](reference/CONTRACT.md).\n',
  files: { 'reference/CONTRACT.md': '# Contract\n', 'reference/ORPHAN.md': '# Orphan\n' },
});

makeSkill({
  pack: 'lighthouse',
  name: 'no-toc',
  body: '# No toc\n\nRead [guide](reference/GUIDE.md).\n',
  files: { 'reference/GUIDE.md': Array.from({ length: 120 }, (_, i) => `Line ${i + 1}`).join('\n') },
});

makeSkill({
  pack: 'lighthouse',
  name: 'low-no-contract',
  frontmatter: frontmatterFor('lighthouse', 'low-no-contract', {
    metadata: { pack: 'lighthouse', owner: OWNER, freedom: 'low', status: 'active' },
  }),
});

makeSkill({ pack: 'lighthouse', name: 'no-evals', evals: false });
makeSkill({ pack: 'lighthouse', name: 'few-evals', evals: scenarios('few-evals', 2) });
makeSkill({ pack: 'lighthouse', name: 'bad-evals', evals: [{ id: 'a' }, { query: 'q' }, 'nope', ...scenarios('bad-evals', 1)] });
makeSkill({ pack: 'lighthouse', name: 'object-evals', evals: { scenarios: scenarios('object-evals') } });

mkdirSync(join(packRoot, 'lighthouse', 'skills', 'data-folder'), { recursive: true });
write(join(packRoot, 'lighthouse', 'skills', 'data-folder', 'contract.json'), '{}');
symlinkSync('good-skill', join(packRoot, 'lighthouse', 'skills', 'good-alias'));
manifests.lighthouse.skills.find((entry) => entry.name === 'good-skill').aliases = ['good-alias'];

makeSkill({
  pack: 'lighthouse',
  name: 'meta-mismatch',
  frontmatter: frontmatterFor('lighthouse', 'meta-mismatch', {
    metadata: { pack: 'loom', owner: 'someone-else', freedom: 'extreme', status: 'live', context: ['context/missing.md'] },
  }),
});
makeSkill({ pack: 'lighthouse', name: 'unregistered', register: false });
makeSkill({
  pack: 'shared',
  name: 'shared-context-miss',
  frontmatter: frontmatterFor('shared', 'shared-context-miss', {
    metadata: { pack: 'shared', owner: OWNER, freedom: 'medium', status: 'active', context: ['context/domain/gates.md'] },
  }),
});

makeSkill({
  pack: 'lighthouse',
  name: 'dated',
  body: [
    '# Dated',
    '',
    'Merged from older skills.',
    'Fixed on 2026-11-13.',
    'Accurate as of March 2026.',
    'Added in Phase 3.',
    '',
    '```text',
    'created >= "2026-01-01"',
    '```',
  ].join('\n'),
});

for (const [pack, manifest] of Object.entries(manifests)) {
  write(join(packRoot, pack, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

const result = lintSkills({ packRoot });

function of(skill, rule) {
  return result.violations.filter((v) => v.skill === skill && (!rule || v.rule === rule));
}

function assertRule(skill, rule, severity, pattern) {
  const hits = of(skill, rule).filter((v) => v.severity === severity && (!pattern || pattern.test(v.message)));
  assert.ok(
    hits.length > 0,
    `${skill}: expected ${severity} ${rule}${pattern ? ` matching ${pattern}` : ''}; got ${JSON.stringify(of(skill))}`
  );
  return hits;
}

test('compliant skills produce no violations', () => {
  for (const skill of ['good-skill', 'shared-good', 'manual-good']) {
    assert.deepEqual(of(skill), [], `${skill}: ${JSON.stringify(of(skill), null, 2)}`);
  }
  const good = result.skills.find((s) => s.skill === 'good-skill');
  assert.equal(good.pack, 'lighthouse');
  const shared = result.skills.find((s) => s.skill === 'shared-good');
  assert.equal(shared.pack, 'shared');
  assert.deepEqual(shared.registeredBy, ['loom']);
});

test('source-code citations are info only and fenced code is ignored', () => {
  const goodCites = result.info.sourceCitations.filter((c) => c.skill === 'good-skill');
  assert.equal(goodCites.length, 1);
  assert.equal(goodCites[0].token, 'shared/src/services/exampleService.ts');
  const badLinkCites = result.info.sourceCitations.filter((c) => c.skill === 'bad-links').map((c) => c.token);
  assert.deepEqual(badLinkCites.sort(), ['apps/delivery-ops/server/routes/example.js', 'mcp/lighthouse/src/index.ts']);
  assert.ok(!of('bad-links', 'links').some((v) => /apps\/|mcp\/|rules\/product-agnostic\.mdc — leaves/.test(v.message)));
});

test('violations carry pack, skill, rule, severity, message and repo-relative file', () => {
  for (const v of result.violations) {
    assert.ok(v.pack && v.skill && v.rule && v.message);
    assert.ok(['error', 'warn'].includes(v.severity));
    if (v.file) assert.ok(!v.file.startsWith('/'), v.file);
  }
  const [hit] = assertRule('extra-keys', 'frontmatter-keys', 'error', /audience/);
  assert.equal(hit.file, 'agent-pack/lighthouse/skills/extra-keys/SKILL.md');
  assert.ok(hit.line > 1);
});

test('frontmatter-parse', () => {
  assertRule('no-frontmatter', 'frontmatter-parse', 'error', /missing YAML frontmatter/);
  assertRule('bad-yaml', 'frontmatter-parse', 'error', /does not parse/);
  assertRule('list-frontmatter', 'frontmatter-parse', 'error', /mapping/);
});

test('frontmatter-keys', () => {
  assertRule('extra-keys', 'frontmatter-keys', 'error', /audience/);
  assertRule('extra-keys', 'frontmatter-keys', 'error', /whenToUse/);
});

test('name', () => {
  assertRule('name-mismatch', 'name', 'error', /lowercase/);
  assertRule('name-mismatch', 'name', 'error', /does not match folder/);
  assertRule('claude-helper', 'name', 'error', /anthropic|claude/);
  assertRule('xml-name', 'name', 'error', /XML/);
  assertRule('long-name', 'name', 'error', /max 64/);
});

test('description', () => {
  assertRule('no-trigger', 'description', 'error', /Use when/);
  assertRule('first-person', 'description', 'warn', /third person/);
  assertRule('manual-trigger', 'description', 'warn', /manual skill/);
  assertRule('long-desc', 'description', 'error', /1-1024/);
  assertRule('xml-desc', 'description', 'error', /XML/);
  assertRule('no-desc', 'description', 'error', /missing/);
});

test('body-length', () => {
  assertRule('long-body', 'body-length', 'error', /520 lines/);
  assertRule('heavy-body', 'body-length', 'warn', /tokens/);
  assert.equal(of('heavy-body', 'body-length').filter((v) => v.severity === 'error').length, 0);
});

test('links', () => {
  const messages = of('bad-links', 'links').map((v) => v.message);
  for (const expected of [
    /^\.\.\/good-skill\/SKILL\.md — leaves the skill folder/,
    /^\/etc\/hosts — absolute path/,
    /^agent-pack\/lighthouse\/rules\/product-agnostic\.mdc — pack document/,
    /^context\/domain\/gates\.md — pack document/,
    /^\/Users\/someone\/notes\.md — absolute path/,
    /^~\/notes\/todo\.md — absolute path/,
    /^\.\.\/\.\.\/\.\.\/rules\/x\.mdc — leaves the skill folder/,
  ]) {
    assert.ok(messages.some((m) => expected.test(m)), `missing ${expected}: ${JSON.stringify(messages)}`);
  }
  const fromReference = of('bad-links', 'links').find((v) => v.file.endsWith('reference/NOTES.md'));
  assert.equal(fromReference.line, 3);
});

test('reference-depth', () => {
  assertRule('orphan-ref', 'reference-depth', 'warn', /reference\/ORPHAN\.md/);
  assert.ok(!of('orphan-ref', 'reference-depth').some((v) => /CONTRACT/.test(v.message)));
});

test('reference-toc', () => {
  assertRule('no-toc', 'reference-toc', 'error', /table of contents/);
});

test('contract', () => {
  assertRule('low-no-contract', 'contract', 'error', /CONTRACT\.md/);
});

test('evals', () => {
  assertRule('no-evals', 'evals', 'error', /missing/);
  assertRule('few-evals', 'evals', 'error', /2 valid scenario/);
  assertRule('bad-evals', 'evals', 'error', /1 valid scenario/);
  assertRule('bad-evals', 'evals', 'error', /scenario 3 is not an object/);
  assertRule('object-evals', 'evals', 'error', /must be an array/);
});

test('skills-dir', () => {
  assertRule('good-alias', 'skills-dir', 'error', /symlink/);
  assertRule('data-folder', 'skills-dir', 'error', /no SKILL\.md/);
  assert.ok(!result.skills.some((s) => s.skill === 'good-alias' || s.skill === 'data-folder'));
});

test('metadata-manifest', () => {
  assertRule('meta-mismatch', 'metadata-manifest', 'error', /metadata\.pack/);
  assertRule('meta-mismatch', 'metadata-manifest', 'error', /metadata\.owner/);
  assertRule('meta-mismatch', 'metadata-manifest', 'error', /metadata\.freedom/);
  assertRule('meta-mismatch', 'metadata-manifest', 'error', /metadata\.status/);
  assertRule('meta-mismatch', 'metadata-manifest', 'error', /context\/missing\.md/);
  assertRule('unregistered', 'metadata-manifest', 'warn', /not registered/);
  assertRule('shared-context-miss', 'metadata-manifest', 'error', /does not resolve from agent-pack\/loom/);
});

test('time-sensitive', () => {
  const messages = assertRule('dated', 'time-sensitive', 'warn').map((v) => v.message);
  for (const expected of [/Merged/, /2026-11-13/, /as of March 2026/, /Phase 3/]) {
    assert.ok(messages.some((m) => expected.test(m)), `missing ${expected}`);
  }
  assert.ok(!messages.some((m) => m.includes('2026-01-01')));
});

test('summary counts skills per rule', () => {
  const { byRule } = result.summary;
  assert.ok(byRule.evals.skillsWithErrors >= 3);
  assert.equal(byRule['reference-toc'].skillsWithErrors, 1);
  assert.equal(result.summary.errors, result.violations.filter((v) => v.severity === 'error').length);
  assert.ok(result.summary.worst.length > 0);
});

test('pack and skill filters', () => {
  const shared = lintSkills({ packRoot, packs: ['shared'] });
  assert.deepEqual([...new Set(shared.skills.map((s) => s.pack))], ['shared']);
  const one = lintSkills({ packRoot, skills: ['good-skill', 'no-toc'] });
  assert.deepEqual(one.skills.map((s) => s.skill).sort(), ['good-skill', 'no-toc']);
  assert.ok(one.violations.every((v) => v.skill === 'no-toc'));
});

test('parseArgs', () => {
  assert.deepEqual(parseArgs(['--strict', '--skill', 'a', '--skill=b', '--pack', 'loom', '--json']), {
    strict: true,
    json: true,
    packs: ['loom'],
    skills: ['a', 'b'],
  });
  assert.throws(() => parseArgs(['--pack', 'other']));
  assert.throws(() => parseArgs(['--skill']));
  assert.throws(() => parseArgs(['--bogus']));
});

test('CLI: report mode exits 0, --strict exits 1 on errors and 0 when clean, --json is parseable', () => {
  const run = (...args) => spawnSync(process.execPath, [scriptPath, '--pack-root', packRoot, ...args], { encoding: 'utf8' });
  const report = run();
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /report mode/);
  assert.match(report.stdout, /lighthouse\/no-toc/);
  assert.equal(run('--strict').status, 1);
  assert.equal(run('--strict', '--skill', 'good-skill', '--skill', 'shared-good').status, 0);
  const json = JSON.parse(run('--json', '--skill', 'no-toc').stdout);
  assert.equal(json.violations[0].rule, 'reference-toc');
});
