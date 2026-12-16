#!/usr/bin/env node
/**
 * Host-agnostic smoke: canonical Lighthouse + Loom packs resolve from disk.
 * The deprecated umbrella manifest is not the runtime source of truth.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'yaml';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const packRoot = join(repoRoot, 'agent-pack');
const failures = [];
const fail = (message) => failures.push(message);

function checkFile(root, relativePath, label) {
  if (!relativePath || !existsSync(join(root, relativePath))) {
    fail(`${label}: missing ${relativePath}`);
  }
}

/** Same precedence as loadAgentPack: frontmatter metadata.context, else manifest context. */
function skillContextPaths(root, entry) {
  const skillFile = join(root, entry.path || '');
  if (!entry.path || !existsSync(skillFile)) return entry.context || [];
  const match = readFileSync(skillFile, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  let fmContext;
  try {
    const context = match ? yaml.parse(match[1], { merge: false })?.metadata?.context : undefined;
    fmContext = Array.isArray(context) ? context.map(String) : typeof context === 'string' ? [context] : undefined;
  } catch (err) {
    fail(`${entry.name}: invalid frontmatter in ${entry.path}: ${err.message}`);
  }
  return fmContext ?? entry.context ?? [];
}

function checkRouting(manifest, kind, validNames) {
  const entries = manifest.routing?.[kind] || {};
  for (const name of Object.keys(entries)) {
    if (!validNames.has(name)) fail(`${manifest.name} routing.${kind}: unknown ${name}`);
  }
}

for (const packName of ['lighthouse', 'loom']) {
  const root = join(packRoot, packName);
  const manifestPath = join(root, 'manifest.json');
  if (!existsSync(manifestPath)) {
    fail(`${packName}: missing manifest.json`);
    continue;
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  const orchestrator = manifest.identities?.find((entry) => entry.role === 'orchestrator');
  checkFile(
    root,
    manifest.identity?.orchestrator || orchestrator?.path,
    `${packName} orchestrator`
  );
  checkFile(root, manifest.memorySchema, `${packName} memory schema`);
  for (const rel of manifest.constitutionalRules || []) checkFile(root, rel, `${packName} rule`);
  for (const entry of manifest.identities || []) checkFile(root, entry.path, `${packName} identity`);
  for (const entry of manifest.skills || []) {
    checkFile(root, entry.path, `${packName} skill`);
    for (const rel of skillContextPaths(root, entry)) {
      checkFile(root, rel, `${packName} skill ${entry.name} metadata.context`);
    }
  }
  for (const entry of manifest.workflows || []) checkFile(root, entry.path, `${packName} workflow`);
  for (const entry of manifest.context || []) checkFile(root, entry.path, `${packName} context`);
  for (const entry of manifest.prompts || []) checkFile(root, entry.path, `${packName} prompt`);

  const skillNames = new Set();
  for (const entry of manifest.skills || []) {
    if (skillNames.has(entry.name)) fail(`${packName}: duplicate skill ${entry.name}`);
    skillNames.add(entry.name);
  }
  const aliases = new Set();
  for (const entry of manifest.skills || []) {
    for (const alias of entry.aliases || []) {
      if (skillNames.has(alias)) fail(`${packName}: alias ${alias} collides with a canonical skill`);
      if (aliases.has(alias)) fail(`${packName}: duplicate alias ${alias}`);
      aliases.add(alias);
    }
  }

  const knownSkillNames = new Set([...skillNames, ...aliases]);
  const skillsDir = join(root, 'skills');
  if (existsSync(skillsDir)) {
    for (const dir of readdirSync(skillsDir)) {
      const skillFile = join(skillsDir, dir, 'SKILL.md');
      if (existsSync(skillFile) && !knownSkillNames.has(dir)) {
        fail(`${packName}: filesystem skill ${dir} is not registered or an alias`);
      }
    }
  }

  const ruleNames = new Set(
    (manifest.constitutionalRules || []).map((rel) => rel.split('/').pop().replace(/\.mdc$/, ''))
  );
  const rulesDir = join(root, 'rules');
  if (existsSync(rulesDir)) {
    for (const file of readdirSync(rulesDir).filter((name) => name.endsWith('.mdc'))) {
      const name = file.replace(/\.mdc$/, '');
      if (!ruleNames.has(name)) {
        fail(`${packName}: rule ${name} is not registered in the manifest`);
      }
    }
  }

  checkRouting(manifest, 'rules', ruleNames);
  checkRouting(manifest, 'context', new Set((manifest.context || []).map((entry) => entry.name)));
  checkRouting(manifest, 'skills', skillNames);
  checkRouting(manifest, 'workflows', new Set((manifest.workflows || []).map((entry) => entry.name)));
  checkRouting(manifest, 'identities', new Set((manifest.identities || []).map((entry) => entry.name)));

  console.log(
    `${packName}: ${manifest.identities.length} identities, ${manifest.skills.length} skills, ` +
      `${manifest.workflows.length} workflows, ${manifest.constitutionalRules.length} rules`
  );
}

const umbrella = JSON.parse(readFileSync(join(packRoot, 'manifest.json'), 'utf8'));
if (!/DEPRECATED/i.test(umbrella.description || '')) {
  fail('umbrella manifest must remain explicitly marked DEPRECATED until removed');
}

if (failures.length) {
  console.error(`FAIL: ${failures.length} agent-pack issue(s)`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log('agent-pack ok: canonical Lighthouse + Loom manifests, paths, aliases, and routing resolve');
