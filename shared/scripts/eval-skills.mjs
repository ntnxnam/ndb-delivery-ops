#!/usr/bin/env node
/**
 * Skill evaluations — lint `evals/evals.json` files and run them against a model.
 *
 * Every folder `<root>/<pack>/skills/<name>/` with a SKILL.md is a skill
 * (symlinked alias folders are skipped). A skill may ship `evals/evals.json`:
 *
 *   [{ "id": "kebab-id", "skills": ["<name>"], "query": "user request",
 *      "files": ["optional/path/relative/to/skill"], "expected_behavior": ["..."] }]
 *
 * Lint (no model calls; no install or build needed):
 *   npm run eval:skills -- --lint [--require-min 3] [--require-all] [--skill <name>] [--pack <pack>]
 *
 * Run (needs `npm --workspace @portfolio-delivery-ops/shared run build` and NAI_* config):
 *   npm run eval:skills -- --model <alias|id> [--skill <name>] [--pack <pack>] [--judge <alias|id>]
 *                          [--concurrency 2] [--max-steps 6] [--min-pass-rate 0.8] [--out <file>] [--dry-run]
 *
 * Model calls go through shared/src/connectors/aiConnector.ts (completeChat, NAI_* env +
 * aiConfig.json). Aliases resolve via NAI_MODEL_<ALIAS> or aiConfig.json `modelAliases`;
 * the judge defaults to the `judge` alias. The skill under test gets SKILL.md (body +
 * description) as system context and the runtime's read_skill_file tool for its own folder.
 * Scenario `files` are inlined into the user message (each capped at FILE_CAP chars).
 *
 * `--root <dir>` points at another agent-pack root (fixtures, other checkouts).
 * Reports: reports/evals/<YYYY-MM-DD>-<model>.json.
 */
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');
const DIST = join(HERE, '..', 'dist');
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const FILE_CAP = 12000;
const TOOL_RESULT_CAP = 16000;
const DEFAULT_JUDGE = 'judge';

export const JUDGE_SYSTEM_PROMPT = [
  'You grade an AI assistant response against a list of expected behaviours.',
  'Judge only what is observable in the response and the tool-call trace. Do not give credit for intent.',
  'Return strict JSON and nothing else, in this exact shape:',
  '{"verdicts":[{"index":1,"pass":true,"reason":"one line"}]}',
  'Include exactly one verdict per expected behaviour, indexed from 1 in the order given.',
].join('\n');

export function parseArgs(argv) {
  const opts = {
    lint: false,
    requireMin: 0,
    requireAll: false,
    model: '',
    judge: DEFAULT_JUDGE,
    skill: '',
    pack: '',
    root: join(REPO_ROOT, 'agent-pack'),
    concurrency: 2,
    maxSteps: 6,
    minPassRate: null,
    out: '',
    dryRun: false,
    help: false,
  };
  const value = (i, flag) => {
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`${flag} needs a value`);
    return v;
  };
  const positiveInt = (raw, flag) => {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1) throw new Error(`${flag} must be a positive integer`);
    return n;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    switch (arg) {
      case '--lint': opts.lint = true; break;
      case '--require-all': opts.requireAll = true; break;
      case '--dry-run': opts.dryRun = true; break;
      case '--help': case '-h': opts.help = true; break;
      case '--require-min': opts.requireMin = positiveInt(value(i, arg), arg); i += 1; break;
      case '--concurrency': opts.concurrency = positiveInt(value(i, arg), arg); i += 1; break;
      case '--max-steps': opts.maxSteps = positiveInt(value(i, arg), arg); i += 1; break;
      case '--model': opts.model = value(i, arg); i += 1; break;
      case '--judge': opts.judge = value(i, arg); i += 1; break;
      case '--skill': opts.skill = value(i, arg); i += 1; break;
      case '--pack': opts.pack = value(i, arg); i += 1; break;
      case '--root': opts.root = resolve(value(i, arg)); i += 1; break;
      case '--out': opts.out = resolve(value(i, arg)); i += 1; break;
      case '--min-pass-rate': {
        const n = Number(value(i, arg));
        if (!(n >= 0 && n <= 1)) throw new Error('--min-pass-rate must be between 0 and 1');
        opts.minPassRate = n;
        i += 1;
        break;
      }
      default: throw new Error(`unknown argument: ${arg}`);
    }
  }
  if (!opts.help && !opts.lint && !opts.model) throw new Error('pass --lint or --model <alias|id>');
  if (opts.lint && opts.model) throw new Error('--lint and --model are mutually exclusive');
  return opts;
}

export function discoverSkills(root, { pack = '', skill = '' } = {}) {
  if (!existsSync(root)) throw new Error(`agent-pack root not found: ${root}`);
  const skills = [];
  for (const packName of readdirSync(root).sort()) {
    if (pack && packName !== pack) continue;
    const skillsDir = join(root, packName, 'skills');
    if (!existsSync(skillsDir) || !statSync(skillsDir).isDirectory()) continue;
    for (const name of readdirSync(skillsDir).sort()) {
      if (skill && name !== skill) continue;
      const dir = join(skillsDir, name);
      const st = lstatSync(dir);
      if (st.isSymbolicLink() || !st.isDirectory()) continue;
      if (!existsSync(join(dir, 'SKILL.md'))) continue;
      const evalsPath = join(dir, 'evals', 'evals.json');
      skills.push({ pack: packName, name, dir, evalsPath: existsSync(evalsPath) ? evalsPath : null });
    }
  }
  return skills;
}

const nonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

export function validateScenarios(data, skill) {
  const errors = [];
  if (!Array.isArray(data)) return { errors: ['evals.json must be a JSON array'], scenarios: [] };
  const seen = new Set();
  data.forEach((item, index) => {
    const at = `[${index}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${at} must be an object`);
      return;
    }
    const label = nonEmptyString(item.id) ? `${at} ${item.id}` : at;
    if (!nonEmptyString(item.id)) errors.push(`${at} id must be a non-empty string`);
    else if (!KEBAB.test(item.id)) errors.push(`${label}: id must be kebab-case`);
    else if (seen.has(item.id)) errors.push(`${label}: duplicate id`);
    else seen.add(item.id);

    if (!Array.isArray(item.skills) || !item.skills.every(nonEmptyString)) {
      errors.push(`${label}: skills must be an array of non-empty strings`);
    } else if (!item.skills.includes(skill.name)) {
      errors.push(`${label}: skills must include "${skill.name}"`);
    }

    if (!nonEmptyString(item.query)) errors.push(`${label}: query must be a non-empty string`);

    if (!Array.isArray(item.expected_behavior) || item.expected_behavior.length === 0) {
      errors.push(`${label}: expected_behavior must be a non-empty array`);
    } else if (!item.expected_behavior.every(nonEmptyString)) {
      errors.push(`${label}: expected_behavior items must be non-empty strings`);
    }

    if (item.files !== undefined) {
      if (!Array.isArray(item.files) || !item.files.every(nonEmptyString)) {
        errors.push(`${label}: files must be an array of non-empty strings`);
      } else {
        for (const file of item.files) {
          if (isAbsolute(file) || file.split(/[\\/]/).includes('..')) {
            errors.push(`${label}: file must be relative to the skill folder without ..: ${file}`);
          } else if (!existsSync(join(skill.dir, file)) || !statSync(join(skill.dir, file)).isFile()) {
            errors.push(`${label}: file not found: ${file}`);
          }
        }
      }
    }
  });
  return { errors, scenarios: errors.length ? [] : data };
}

export function lintSkill(skill, { requireMin = 0, requireAll = false } = {}) {
  if (!skill.evalsPath) {
    return { skill, count: 0, errors: requireAll ? ['missing evals/evals.json'] : [], scenarios: [] };
  }
  let data;
  try {
    data = JSON.parse(readFileSync(skill.evalsPath, 'utf8'));
  } catch (err) {
    return { skill, count: 0, errors: [`invalid JSON: ${err.message}`], scenarios: [] };
  }
  const { errors, scenarios } = validateScenarios(data, skill);
  const count = Array.isArray(data) ? data.length : 0;
  if (requireMin && Array.isArray(data) && count < requireMin) {
    errors.push(`${count} scenario(s); at least ${requireMin} required`);
  }
  return { skill, count, errors, scenarios };
}

export function lintAll(skills, opts = {}) {
  const results = skills.map((skill) => lintSkill(skill, opts));
  return { results, ok: results.every((r) => r.errors.length === 0) };
}

function printLint({ results, ok }, log = console.log) {
  for (const r of results) {
    const id = `${r.skill.pack}/${r.skill.name}`;
    if (r.errors.length) {
      log(`✗ ${id}`);
      for (const e of r.errors) log(`    ${e}`);
    } else if (r.skill.evalsPath) {
      log(`✓ ${id}  ${r.count} scenario(s)`);
    } else {
      log(`- ${id}  no evals`);
    }
  }
  const withEvals = results.filter((r) => r.skill.evalsPath).length;
  const failed = results.filter((r) => r.errors.length).length;
  log(`\n${results.length} skill(s), ${withEvals} with evals, ${failed} failing — ${ok ? 'PASS' : 'FAIL'}`);
}

export function parseJudgeOutput(text, expectedCount) {
  let raw = String(text ?? '').trim();
  const fenced = raw.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i);
  if (fenced) raw = fenced[1].trim();
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('judge output is not valid JSON');
  }
  const verdicts = Array.isArray(parsed) ? parsed : parsed?.verdicts;
  if (!Array.isArray(verdicts)) throw new Error('judge output has no verdicts array');
  if (verdicts.length !== expectedCount) {
    throw new Error(`judge returned ${verdicts.length} verdict(s); expected ${expectedCount}`);
  }
  const byIndex = new Map();
  for (const v of verdicts) {
    if (!v || typeof v !== 'object') throw new Error('verdict must be an object');
    if (!Number.isInteger(v.index) || v.index < 1 || v.index > expectedCount) {
      throw new Error(`verdict index out of range: ${v.index}`);
    }
    if (byIndex.has(v.index)) throw new Error(`duplicate verdict index: ${v.index}`);
    if (typeof v.pass !== 'boolean') throw new Error(`verdict ${v.index}: pass must be boolean`);
    if (!nonEmptyString(v.reason)) throw new Error(`verdict ${v.index}: reason must be a non-empty string`);
    byIndex.set(v.index, { pass: v.pass, reason: v.reason.trim().split('\n')[0] });
  }
  return Array.from({ length: expectedCount }, (_, i) => byIndex.get(i + 1));
}

function listSkillFiles(dir) {
  const out = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      const rel = relative(dir, full).split(sep).join('/');
      if (rel === 'SKILL.md' || rel === 'evals' || rel.startsWith('evals/')) continue;
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) out.push(rel);
    }
  };
  walk(dir);
  return out.sort();
}

function capped(text, cap) {
  return text.length > cap ? `${text.slice(0, cap)}…[truncated]` : text;
}

export function buildSystemPrompt(skill, body, description) {
  const files = listSkillFiles(skill.dir);
  return [
    `You are an assistant running the "${skill.name}" skill. Follow it to answer the user.`,
    description ? `Skill description: ${description}` : '',
    files.length
      ? `Files in this skill folder (read with read_skill_file, name "${skill.name}"):\n${files.map((f) => `- ${f}`).join('\n')}`
      : '',
    `--- SKILL.md ---\n${body.trim()}`,
  ].filter(Boolean).join('\n\n');
}

export function buildUserMessage(skill, scenario) {
  const parts = [scenario.query.trim()];
  for (const file of scenario.files || []) {
    const content = readFileSync(join(skill.dir, file), 'utf8');
    parts.push(`--- attached file: ${file} ---\n${capped(content, FILE_CAP)}`);
  }
  return parts.join('\n\n');
}

function addUsage(acc, usage) {
  if (!usage || typeof usage !== 'object') return;
  acc.promptTokens += Number(usage.prompt_tokens) || 0;
  acc.completionTokens += Number(usage.completion_tokens) || 0;
}

export async function loadRuntime() {
  const connector = join(DIST, 'connectors', 'aiConnector.js');
  if (!existsSync(connector)) {
    throw new Error('shared/dist missing — run `npm --workspace @portfolio-delivery-ops/shared run build`');
  }
  const ai = await import(pathToFileURL(connector).href);
  const pack = await import(pathToFileURL(join(DIST, 'agentPack', 'index.js')).href);
  const runtime = await import(pathToFileURL(join(DIST, 'agentRuntime', 'index.js')).href);
  return { ...ai, ...pack, createPackTools: runtime.createPackTools };
}

async function callWithToolFallback(rt, messages, options) {
  try {
    return await rt.completeChat(messages, options);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (options.tools?.length && /tool|400|unsupported/i.test(message)) {
      const { tools, ...rest } = options;
      return rt.completeChat(messages, rest);
    }
    throw err;
  }
}

async function runCandidate(rt, job, maxSteps) {
  const raw = readFileSync(join(job.skill.dir, 'SKILL.md'), 'utf8');
  const { frontmatter, body } = rt.parseFrontmatter(raw);
  const description = rt.frontmatterString(frontmatter, 'description');
  const loaded = {
    name: job.skill.name,
    path: join(job.skill.dir, 'SKILL.md'),
    frontmatter,
    body,
    capabilityType: 'agent',
    toolClass: 'read',
    owner: '',
  };
  const pack = { skills: new Map([[job.skill.name, loaded]]), skillAliases: new Map(), identity: { specialists: [] } };
  const tool = rt.createPackTools(pack).find((t) => t.name === 'read_skill_file');
  const tools = [{ type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.parameters } }];

  const messages = [
    { role: 'system', content: buildSystemPrompt(job.skill, body, description) },
    { role: 'user', content: buildUserMessage(job.skill, job.scenario) },
  ];
  const usage = { promptTokens: 0, completionTokens: 0 };
  const toolCalls = [];
  for (let step = 1; step <= maxSteps; step += 1) {
    const turn = await callWithToolFallback(rt, messages, { model: job.modelId, tools, temperature: 0.2 });
    addUsage(usage, turn.usage);
    const calls = (turn.toolCalls || []).filter((c) => c.name);
    if (calls.length === 0) {
      const reply = String(turn.content || '').trim();
      if (!reply) throw new Error('model produced an empty reply');
      return { reply, usage, toolCalls };
    }
    messages.push({
      role: 'assistant',
      content: turn.content || '',
      tool_calls: calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments } })),
    });
    for (const call of calls) {
      let args = {};
      try { args = JSON.parse(call.arguments || '{}'); } catch {}
      const result = call.name === tool.name ? await tool.execute(args) : { error: `unknown tool: ${call.name}` };
      toolCalls.push({ name: call.name, path: typeof args.path === 'string' ? args.path : undefined, ok: !result?.error });
      messages.push({ role: 'tool', tool_call_id: call.id, name: call.name, content: capped(JSON.stringify(result), TOOL_RESULT_CAP) });
    }
  }
  throw new Error(`exceeded ${maxSteps} tool steps without a final answer`);
}

async function runJudge(rt, job, candidate) {
  const behaviours = job.scenario.expected_behavior;
  const payload = {
    query: job.scenario.query,
    expected_behavior: behaviours.map((b, i) => ({ index: i + 1, behaviour: b })),
    tool_calls: candidate.toolCalls,
    response: candidate.reply,
  };
  const usage = { promptTokens: 0, completionTokens: 0 };
  const messages = [
    { role: 'system', content: JUDGE_SYSTEM_PROMPT },
    { role: 'user', content: JSON.stringify(payload, null, 2) },
  ];
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const turn = await rt.completeChat(messages, { model: job.judgeId, temperature: 0 });
    addUsage(usage, turn.usage);
    try {
      return { verdicts: parseJudgeOutput(turn.content, behaviours.length), usage };
    } catch (err) {
      lastError = err;
      messages.push({ role: 'assistant', content: turn.content || '' });
      messages.push({ role: 'user', content: `Invalid output (${err.message}). Reply with the JSON object only.` });
    }
  }
  throw new Error(`judge: ${lastError.message}`);
}

export async function runJob(rt, job, maxSteps) {
  const started = Date.now();
  const base = {
    pack: job.skill.pack,
    skill: job.skill.name,
    scenario: job.scenario.id,
    model: job.model,
    modelId: job.modelId,
    judgeModelId: job.judgeId,
  };
  try {
    const candidate = await runCandidate(rt, job, maxSteps);
    const latencyMs = Date.now() - started;
    const judged = await runJudge(rt, job, candidate);
    const verdicts = job.scenario.expected_behavior.map((behaviour, i) => ({ behaviour, ...judged.verdicts[i] }));
    const passed = verdicts.filter((v) => v.pass).length;
    return {
      ...base,
      verdicts,
      passed,
      total: verdicts.length,
      passRate: passed / verdicts.length,
      latencyMs,
      usage: { candidate: candidate.usage, judge: judged.usage },
      toolCalls: candidate.toolCalls,
      response: candidate.reply,
    };
  } catch (err) {
    const total = job.scenario.expected_behavior.length;
    return { ...base, verdicts: [], passed: 0, total, passRate: 0, latencyMs: Date.now() - started, error: err.message };
  }
}

async function pool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
    }
  });
  await Promise.all(runners);
  return results;
}

function pad(s, n) {
  s = String(s);
  return s.length >= n ? s : s + ' '.repeat(n - s.length);
}

function printTable(rows, headers, log = console.log) {
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
  log(headers.map((h, i) => pad(h, widths[i])).join('  '));
  log(widths.map((w) => '-'.repeat(w)).join('  '));
  for (const r of rows) log(r.map((c, i) => pad(c, widths[i])).join('  '));
}

function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '');
}

async function runModels(opts) {
  const skills = discoverSkills(opts.root, opts);
  if (opts.skill && skills.length === 0) throw new Error(`skill not found: ${opts.skill}`);
  const lint = lintAll(skills.filter((s) => s.evalsPath));
  if (!lint.ok) {
    printLint(lint);
    throw new Error('fix evals.json errors before running models');
  }
  const rt = await loadRuntime();
  const model = rt.resolveModelAlias(opts.model);
  const judge = rt.resolveModelAlias(opts.judge);
  if (opts.judge === DEFAULT_JUDGE && judge.source === 'literal') {
    throw new Error('judge model unresolved — set NAI_MODEL_JUDGE or aiConfig.json modelAliases.judge, or pass --judge');
  }
  const jobs = lint.results.flatMap((r) =>
    r.scenarios.map((scenario) => ({ skill: r.skill, scenario, model: opts.model, modelId: model.id, judgeId: judge.id }))
  );
  const date = new Date().toLocaleDateString('en-CA');
  const outFile = opts.out || join(REPO_ROOT, 'reports', 'evals', `${date}-${slug(opts.model)}.json`);

  console.log(`model ${opts.model} → ${model.id} (${model.source}); judge ${opts.judge} → ${judge.id} (${judge.source})`);
  console.log(`${jobs.length} scenario(s) across ${lint.results.length} skill(s); concurrency ${opts.concurrency}`);
  if (opts.dryRun) {
    printTable(
      jobs.map((j) => [`${j.skill.pack}/${j.skill.name}`, j.scenario.id, j.scenario.expected_behavior.length, (j.scenario.files || []).length]),
      ['skill', 'scenario', 'behaviours', 'files']
    );
    console.log(`\ndry run — no model calls; report would be written to ${relative(process.cwd(), outFile) || outFile}`);
    return 0;
  }
  if (jobs.length === 0) {
    console.log('nothing to run');
    return 0;
  }

  const results = await pool(jobs, opts.concurrency, async (job) => {
    const r = await runJob(rt, job, opts.maxSteps);
    console.log(`${r.error ? '✗' : '·'} ${r.pack}/${r.skill} ${r.scenario} ${r.error ? r.error : `${r.passed}/${r.total}`}`);
    return r;
  });

  const passed = results.reduce((n, r) => n + r.passed, 0);
  const total = results.reduce((n, r) => n + r.total, 0);
  const errors = results.filter((r) => r.error).length;
  const report = {
    generatedAt: new Date().toISOString(),
    model: opts.model,
    modelId: model.id,
    judgeModelId: judge.id,
    summary: { scenarios: results.length, errors, behaviours: total, passed, passRate: total ? passed / total : 0 },
    results,
  };
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);

  console.log('');
  printTable(
    results.map((r) => [
      `${r.pack}/${r.skill}`,
      r.scenario,
      r.error ? 'error' : `${r.passed}/${r.total}`,
      `${Math.round(r.passRate * 100)}%`,
      `${(r.latencyMs / 1000).toFixed(1)}s`,
      r.usage ? r.usage.candidate.promptTokens + r.usage.candidate.completionTokens : '-',
    ]),
    ['skill', 'scenario', 'pass', 'rate', 'latency', 'tokens']
  );
  console.log(`\n${passed}/${total} behaviours passed (${Math.round(report.summary.passRate * 100)}%), ${errors} error(s) → ${relative(process.cwd(), outFile)}`);

  if (errors) return 1;
  if (opts.minPassRate !== null && report.summary.passRate < opts.minPassRate) return 1;
  return 0;
}

export async function main(argv = process.argv.slice(2)) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    console.error(`eval:skills: ${err.message}`);
    return 2;
  }
  if (opts.help) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').match(/\/\*\*([\s\S]*?)\*\//)[1].replace(/^ \* ?/gm, ''));
    return 0;
  }
  try {
    if (opts.lint) {
      const skills = discoverSkills(opts.root, opts);
      if (opts.skill && skills.length === 0) throw new Error(`skill not found: ${opts.skill}`);
      const lint = lintAll(skills, opts);
      printLint(lint);
      return lint.ok ? 0 : 1;
    }
    return await runModels(opts);
  } catch (err) {
    console.error(`eval:skills: ${err.message}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = await main();
}
