import { frontmatterString, loadSkillContext } from '../../agentPack/loadAgentPack.js';
import type { AgentPack, ArtifactRouting } from '../../agentPack/types.js';
import type { ContextArtifact, ContextPack } from './types.js';
import { unique } from './match.js';

function packFor(pack: AgentPack): ContextPack {
  return pack.manifest.name === 'loom' ? 'loom' : 'lighthouse';
}

function tokensFor(body: string, routing?: ArtifactRouting): number {
  return routing?.estimatedTokens ?? Math.ceil(body.length / 4);
}

function artifact(
  pack: ContextPack,
  kind: ContextArtifact['kind'],
  id: string,
  body: string,
  path: string,
  routing: ArtifactRouting | undefined,
  defaults: Partial<ContextArtifact> = {}
): ContextArtifact {
  return {
    id,
    kind,
    pack,
    intents: routing?.intents,
    keywords: routing?.keywords,
    fileGlobs: routing?.fileGlobs,
    always: routing?.always ?? defaults.always ?? false,
    priority: routing?.priority ?? defaults.priority ?? 0,
    estimatedTokens: tokensFor(body, routing),
    body,
    path,
  };
}

function fallbackKeywords(name: string): string[] {
  return unique(name.split(/[-_]/).filter((part) => part.length > 2));
}

/**
 * Build the routable catalog from a loaded pack. Runtime routing is explicit:
 * Cursor's `alwaysApply` frontmatter does not silently become a runtime global.
 */
export function createContextCatalog(pack: AgentPack): ContextArtifact[] {
  const packName = packFor(pack);
  const routing = pack.manifest.routing || {};
  const catalog: ContextArtifact[] = [];

  for (const identity of [pack.identity.orchestrator, ...pack.identity.specialists]) {
    const route = routing.identities?.[identity.name];
    const isOrchestrator = identity.name === pack.identity.orchestrator.name;
    const fallback = route || isOrchestrator ? undefined : fallbackKeywords(identity.name);
    catalog.push(
      artifact(
        packName,
        'identity',
        identity.name,
        identity.body,
        identity.path,
        route || { keywords: fallback },
        {
          always: isOrchestrator,
          priority: isOrchestrator ? 100 : 40,
        }
      )
    );
  }

  for (const rule of pack.constitutionalRules) {
    const route = routing.rules?.[rule.name];
    const fallback = route ? undefined : fallbackKeywords(rule.name);
    catalog.push(
      artifact(packName, 'rule', rule.name, rule.body, rule.path, route || { keywords: fallback })
    );
  }

  const contextByPath = new Map<string, ContextArtifact>();
  for (const context of pack.context.values()) {
    const route = routing.context?.[context.name];
    const fallback = route ? undefined : fallbackKeywords(context.name);
    const item = artifact(packName, 'context', context.name, context.body, context.path, route || { keywords: fallback });
    contextByPath.set(context.path, item);
    catalog.push(item);
  }

  for (const skill of pack.skills.values()) {
    const route = routing.skills?.[skill.name];
    const fallback = route ? undefined : fallbackKeywords(skill.name);
    const hint = `Full SOP: read_skill("${skill.name}")`;
    const description = frontmatterString(skill.frontmatter, 'description') || skill.body.slice(0, 400);
    const maxDescription = Math.max(0, 980 - hint.length - skill.name.length);
    const summary = `Skill ${skill.name}: ${description.slice(0, maxDescription)}\n${hint}`;
    const item = artifact(
      packName,
      'skill',
      skill.name,
      summary,
      skill.path,
      route || { keywords: fallback },
      { priority: 30 }
    );
    if (skill.contextPaths?.length) {
      const { docs, missing } = loadSkillContext(pack, skill);
      item.preload = docs.map(
        (doc) =>
          contextByPath.get(doc.path) ||
          artifact(packName, 'context', doc.relativePath, doc.body, doc.path, undefined)
      );
      item.preloadMissing = missing.map(({ relativePath, reason }) => ({
        id: relativePath,
        reason: `metadata.context of skill ${skill.name}: ${reason}`,
      }));
    }
    catalog.push(item);
  }

  for (const workflow of pack.workflows.values()) {
    const route = routing.workflows?.[workflow.name];
    const fallback = route ? undefined : fallbackKeywords(workflow.name);
    catalog.push(
      artifact(
        packName,
        'workflow',
        workflow.name,
        workflow.body,
        workflow.path,
        route || { keywords: fallback },
        { priority: 20 }
      )
    );
  }

  return catalog;
}
