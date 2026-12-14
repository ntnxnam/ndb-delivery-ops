import type { AgentPack } from '../agentPack/types.js';
import type { ContextSelection } from './controlPlane/types.js';
import type { AgentTool } from './types.js';

const SKILL_BODY_CAP = 12000;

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
            description: s.frontmatter.description || '',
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
