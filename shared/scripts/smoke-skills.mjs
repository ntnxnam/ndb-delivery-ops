#!/usr/bin/env node
/**
 * Smoke: every registered skill loads, has valid frontmatter, and can be read
 * completely through the chunked read_skill contract (no silent truncation).
 * Also probes read_skill_file with path-traversal guards.
 *
 * Run after `npm run build`: node shared/scripts/smoke-skills.mjs
 */
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadAgentPack } from '../dist/agentPack/index.js';
import { createPackTools } from '../dist/agentRuntime/index.js';

const failures = [];
const fail = (message) => failures.push(message);
let skillCount = 0;
let readSkillFileProbed = false;

for (const packName of ['lighthouse', 'loom', 'shared']) {
  let pack;
  try {
    pack = loadAgentPack(packName);
  } catch (err) {
    // shared pack may not exist yet (Phase 0 loader supports it, but no manifest until Phase 3)
    if (packName === 'shared') continue;
    throw err;
  }
  const tools = createPackTools(pack);
  const readSkill = tools.find((tool) => tool.name === 'read_skill');
  const readSkillFile = tools.find((tool) => tool.name === 'read_skill_file');
  if (!readSkillFile) {
    fail(`${packName}: missing read_skill_file tool`);
  }

  for (const [name, skill] of pack.skills) {
    skillCount += 1;
    if (!skill.frontmatter.name) fail(`${packName}/${name}: missing frontmatter name`);
    if (skill.frontmatter.name && skill.frontmatter.name !== name) {
      fail(`${packName}/${name}: frontmatter name is ${skill.frontmatter.name}`);
    }
    if (!skill.frontmatter.description) fail(`${packName}/${name}: missing description`);
    if (!skill.body.trim()) fail(`${packName}/${name}: empty body`);

    let offset = 0;
    let combined = '';
    let guard = 0;
    while (guard < 100) {
      guard += 1;
      const chunk = readSkill.execute({ name, offset, limit: 12000 });
      if (chunk.error) {
        fail(`${packName}/${name}: ${chunk.error}`);
        break;
      }
      combined += chunk.body;
      if (!chunk.truncated) break;
      if (chunk.nextOffset === null || chunk.nextOffset <= offset) {
        fail(`${packName}/${name}: invalid continuation offset`);
        break;
      }
      offset = chunk.nextOffset;
    }
    if (combined !== skill.body) {
      fail(`${packName}/${name}: chunked read did not preserve the full body`);
    }
  }

  for (const [alias, canonical] of pack.skillAliases) {
    const chunk = readSkill.execute({ name: alias });
    if (chunk.error || chunk.name !== canonical) {
      fail(`${packName}: alias ${alias} did not resolve to ${canonical}`);
    }
  }

  // Probe read_skill_file: path-traversal guards + chunked read (once, on first available skill)
  if (readSkillFile && pack.skills.size > 0 && !readSkillFileProbed) {
    const firstSkill = [...pack.skills.values()][0];
    const skillName = firstSkill.name;
    const skillDir = firstSkill.path.replace(/\/SKILL\.md$/, '');
    const testFile = join(skillDir, '_smoke_probe.tmp');
    const probeContent = 'smoke probe content for read_skill_file — chunk test\n'.repeat(50);
    try {
      writeFileSync(testFile, probeContent, 'utf8');
      // Valid read
      const r1 = readSkillFile.execute({ name: skillName, path: '_smoke_probe.tmp' });
      if (r1.error) fail(`${packName}/${skillName}: read_skill_file valid read failed: ${r1.error}`);
      else if (r1.body !== probeContent) fail(`${packName}/${skillName}: read_skill_file content mismatch`);
      // Chunked
      const r2 = readSkillFile.execute({ name: skillName, path: '_smoke_probe.tmp', offset: 0, limit: 100 });
      if (r2.error) fail(`${packName}/${skillName}: read_skill_file chunked failed: ${r2.error}`);
      // Traversal rejected
      const r3 = readSkillFile.execute({ name: skillName, path: '../SKILL.md' });
      if (!r3.error) fail(`${packName}/${skillName}: read_skill_file should reject .. traversal`);
      // Absolute rejected
      const r4 = readSkillFile.execute({ name: skillName, path: '/etc/passwd' });
      if (!r4.error) fail(`${packName}/${skillName}: read_skill_file should reject absolute path`);
      readSkillFileProbed = true;
    } finally {
      try { rmSync(testFile, { force: true }); } catch {}
    }
  }
}

if (!readSkillFileProbed) {
  fail('read_skill_file was not probed (no skills available or no tmp write)');
}

if (failures.length) {
  console.error(`FAIL: ${failures.length} skill issue(s)`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(`skills ok: ${skillCount} canonical skills readable in full; aliases resolve; read_skill_file probed`);
