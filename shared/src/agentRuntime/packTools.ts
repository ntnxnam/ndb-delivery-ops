import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, sep } from 'node:path';
import { frontmatterString } from '../agentPack/loadAgentPack.js';
import type { AgentPack } from '../agentPack/types.js';
import type { ContextSelection } from './controlPlane/types.js';
import type { AgentTool } from './types.js';

const SKILL_BODY_CAP = 12000;
const SKILL_FILE_CAP = 12000;

export function createPackTools(pack: AgentPack, selection?: ContextSelection): AgentTool[] {
  const selectedSkills = selection
    ? new Set(selection.artifacts.filter((artifact) => artifact.kind === 'skill').map((artifact) => artifact.id))
    : null;
  const selectedSpecialists = selection
    ? new Set(selection.artifacts.filter((artifact) => artifact.kind === 'identity').map((artifact) => artifact.id))
    : null;

  return [
    {
      name: 'list_skills',
      description: 'List portable skills in the agent pack (name, type, tool class, owner).',
      toolClass: 'read',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      execute: () =>
        [...pack.skills.values()]
          .filter((skill) => !selectedSkills || selectedSkills.has(skill.name))
          .map((s) => ({
            name: s.name,
            capabilityType: s.capabilityType,
            toolClass: s.toolClass,
            owner: s.owner,
            description: frontmatterString(s.frontmatter, 'description'),
          })),
    },
    {
      name: 'read_skill',
      description: 'Read one skill SOP by name in explicit chunks. Use nextOffset to continue a truncated skill.',
      toolClass: 'read',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Skill name from list_skills' },
          offset: { type: 'number', description: 'Character offset; use nextOffset from the prior read' },
          limit: { type: 'number', description: `Maximum characters to return (1-${SKILL_BODY_CAP})` },
        },
        required: ['name'],
        additionalProperties: false,
      },
      execute: ({ name, offset, limit }) => {
        const requestedName = String(name || '');
        const skillName = pack.skills.has(requestedName)
          ? requestedName
          : pack.skillAliases?.get(requestedName) || requestedName;
        if (selectedSkills && !selectedSkills.has(skillName)) {
          return { error: `skill not selected for this request: ${requestedName}` };
        }
        const skill = pack.skills.get(skillName);
        if (!skill) return { error: `unknown skill: ${name}` };

        const start = Math.max(0, Math.floor(Number(offset) || 0));
        const requestedLimit = Math.floor(Number(limit) || SKILL_BODY_CAP);
        const pageSize = Math.min(Math.max(1, requestedLimit), SKILL_BODY_CAP);
        const end = Math.min(start + pageSize, skill.body.length);
        const nextOffset = end < skill.body.length ? end : null;

        return {
          name: skill.name,
          capabilityType: skill.capabilityType,
          toolClass: skill.toolClass,
          owner: skill.owner,
          body: skill.body.slice(start, end),
          offset: start,
          limit: pageSize,
          totalChars: skill.body.length,
          truncated: nextOffset !== null,
          nextOffset,
        };
      },
    },
    {
      name: 'read_skill_file',
      description:
        'Read a file from inside a skill folder (reference/, scripts/, assets/). Path must be relative to the skill folder and may not contain .. or be absolute. Returns chunked content.',
      toolClass: 'read',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Skill name from list_skills' },
          path: { type: 'string', description: 'Relative path inside the skill folder, e.g. reference/CONTRACT.md' },
          offset: { type: 'number', description: 'Character offset; use nextOffset from the prior read' },
          limit: { type: 'number', description: `Maximum characters to return (1-${SKILL_FILE_CAP})` },
        },
        required: ['name', 'path'],
        additionalProperties: false,
      },
      execute: ({ name, path: relPath, offset, limit }) => {
        const requestedName = String(name || '');
        const skillName = pack.skills.has(requestedName)
          ? requestedName
          : pack.skillAliases?.get(requestedName) || requestedName;
        if (selectedSkills && !selectedSkills.has(skillName)) {
          return { error: `skill not selected for this request: ${requestedName}` };
        }
        const skill = pack.skills.get(skillName);
        if (!skill) return { error: `unknown skill: ${name}` };

        const rawRel = String(relPath || '');
        if (!rawRel) return { error: 'path is required' };
        if (isAbsolute(rawRel) || rawRel.startsWith('\\') || rawRel.split(/[\\/]/).includes('..')) {
          return { error: `path must be relative to the skill folder and may not contain ..: ${rawRel}` };
        }
        const candidate = join(dirname(skill.path), rawRel);
        if (!existsSync(candidate)) {
          return { error: `file not found: ${rawRel} in skill ${skillName}` };
        }
        // realpath so a symlink inside the skill folder cannot point outside it
        const skillDir = realpathSync(dirname(skill.path));
        const resolved = realpathSync(candidate);
        if (!resolved.startsWith(skillDir + sep)) {
          return { error: `path escapes skill folder: ${rawRel}` };
        }
        if (!statSync(resolved).isFile()) {
          return { error: `not a file: ${rawRel} in skill ${skillName}` };
        }
        try {
          const raw = readFileSync(resolved, 'utf8');
          const start = Math.max(0, Math.floor(Number(offset) || 0));
          const requestedLimit = Math.floor(Number(limit) || SKILL_FILE_CAP);
          const pageSize = Math.min(Math.max(1, requestedLimit), SKILL_FILE_CAP);
          const end = Math.min(start + pageSize, raw.length);
          const nextOffset = end < raw.length ? end : null;
          return {
            name: skill.name,
            path: rawRel,
            body: raw.slice(start, end),
            offset: start,
            limit: pageSize,
            totalChars: raw.length,
            truncated: nextOffset !== null,
            nextOffset,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          return { error: `failed to read ${rawRel}: ${msg}` };
        }
      },
    },
    {
      name: 'read_specialist',
      description: 'Read a specialist identity file from the agent pack.',
      toolClass: 'read',
      parameters: {
        type: 'object',
        properties: { name: { type: 'string' } },
        required: ['name'],
        additionalProperties: false,
      },
      execute: ({ name }) => {
        const specialistName = String(name || '');
        if (selectedSpecialists && !selectedSpecialists.has(specialistName)) {
          return { error: `specialist not selected for this request: ${specialistName}` };
        }
        const specialist = pack.identity.specialists.find((s) => s.name === specialistName);
        if (!specialist) return { error: `unknown specialist: ${name}` };
        return { name: specialist.name, body: specialist.body.slice(0, SKILL_BODY_CAP) };
      },
    },
  ];
}
