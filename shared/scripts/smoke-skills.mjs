#!/usr/bin/env node
/**
 * Smoke: every registered skill loads, has valid frontmatter, and can be read
 * completely through the chunked read_skill contract (no silent truncation).
 * read_skill_file must return each skill's SKILL.md and refuse paths outside
 * the skill folder. Shared skills load through the pack manifests that list them.
 *
 * Run after `npm run build`: node shared/scripts/smoke-skills.mjs
 */
import { readFileSync } from 'node:fs';
import { loadAgentPack } from '../dist/agentPack/index.js';
import { createPackTools } from '../dist/agentRuntime/index.js';

const failures = [];
const fail = (message) => failures.push(message);
let skillCount = 0;

for (const packName of ['lighthouse', 'loom']) {
  const pack = loadAgentPack(packName);
  const tools = createPackTools(pack);
  const readSkill = tools.find((tool) => tool.name === 'read_skill');
  const readSkillFile = tools.find((tool) => tool.name === 'read_skill_file');
  if (!readSkillFile) fail(`${packName}: missing read_skill_file tool`);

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

    if (readSkillFile) {
      const own = readSkillFile.execute({ name, path: 'SKILL.md' });
      if (own.error) fail(`${packName}/${name}: read_skill_file SKILL.md: ${own.error}`);
      else if (own.totalChars !== readFileSync(skill.path, 'utf8').length) {
        fail(`${packName}/${name}: read_skill_file SKILL.md length mismatch`);
      }
      for (const path of ['../SKILL.md', '/etc/passwd']) {
        if (!readSkillFile.execute({ name, path }).error) {
          fail(`${packName}/${name}: read_skill_file accepted ${path}`);
        }
      }
    }
  }

  for (const [alias, canonical] of pack.skillAliases) {
    const chunk = readSkill.execute({ name: alias });
    if (chunk.error || chunk.name !== canonical) {
      fail(`${packName}: alias ${alias} did not resolve to ${canonical}`);
    }
  }
}

if (failures.length) {
  console.error(`FAIL: ${failures.length} skill issue(s)`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(`skills ok: ${skillCount} canonical skills readable in full; aliases resolve; read_skill_file guarded`);
