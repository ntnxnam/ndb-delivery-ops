import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as yaml from 'yaml';
import type {
  AgentPack,
  AgentPackManifest,
  LoadedContextDoc,
  LoadedIdentity,
  LoadedPrompt,
  LoadedRule,
  LoadedSkill,
  LoadedWorkflow,
  MarkdownDocument,
} from './types.js';

const PACK_DIRNAME = 'agent-pack';
const MANIFEST_NAME = 'manifest.json';

export function parseFrontmatter(raw: string): { frontmatter: Record<string, unknown>; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: {}, body: raw };
  }
  try {
    const parsed = yaml.parse(match[1], { merge: false }) as Record<string, unknown> | null;
    const frontmatter = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    return { frontmatter, body: match[2] };
  } catch {
    // Fallback: treat as no frontmatter if yaml parse fails (malformed block)
    return { frontmatter: {}, body: raw };
  }
}

/**
 * Coerce a frontmatter value to string for display/catalog use.
 * Handles yaml returning string | string[] | object for fields like description.
 */
export function frontmatterString(fm: Record<string, unknown>, key: string): string {
  const v = fm[key];
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function resolvePackPath(root: string, relativePath: string): string {
  const direct = join(root, relativePath);
  if (existsSync(direct)) return direct;
  // Shared skills: manifest may reference ../shared/skills/<name>/SKILL.md
  // join() normalizes .. so direct already points to agent-pack/shared/skills/...
  // Also handle bare shared/skills/ prefix (relative to agent-pack root)
  if (relativePath.startsWith('shared/')) {
    const agentPackRoot = resolve(join(root, '..'));
    const alt = join(agentPackRoot, relativePath);
    if (existsSync(alt)) return alt;
  }
  // Backward compat: shim used product/lighthouse/, canonical is now lighthouse/
  if (relativePath.startsWith('product/lighthouse/')) {
    const alt = join(root, relativePath.replace(/^product\/lighthouse\//, 'lighthouse/'));
    if (existsSync(alt)) return alt;
  }
  if (relativePath.startsWith('lighthouse/')) {
    const alt = join(root, relativePath.replace(/^lighthouse\//, 'product/lighthouse/'));
    if (existsSync(alt)) return alt;
  }
  return direct;
}

function readMarkdown(root: string, relativePath: string): MarkdownDocument {
  const path = resolvePackPath(root, relativePath);
  const raw = readFileSync(path, 'utf8');
  const { frontmatter, body } = parseFrontmatter(raw);
  return { path, body, frontmatter };
}

const TENANCY_DIRS: Record<string, string> = {
  lighthouse: 'lighthouse',
  product: 'lighthouse',
  loom: 'loom',
  builder: 'loom',
};

function findRepoRootFrom(startDir: string): string | null {
  let current = resolve(startDir);
  for (let i = 0; i < 8; i += 1) {
    if (
      existsSync(join(current, PACK_DIRNAME, 'lighthouse', MANIFEST_NAME)) ||
      existsSync(join(current, PACK_DIRNAME, 'loom', MANIFEST_NAME)) ||
      existsSync(join(current, PACK_DIRNAME, MANIFEST_NAME))
    ) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

function defaultPackRoot(repoRoot: string): string {
  const lighthouse = join(repoRoot, PACK_DIRNAME, 'lighthouse');
  if (existsSync(join(lighthouse, MANIFEST_NAME))) return lighthouse;
  return join(repoRoot, PACK_DIRNAME);
}

function resolveExplicitRoot(explicitRoot: string, repoRoot: string | null): string {
  const alias = TENANCY_DIRS[explicitRoot.trim().toLowerCase()];
  if (alias && repoRoot) return join(repoRoot, PACK_DIRNAME, alias);

  const direct = isAbsolute(explicitRoot) ? explicitRoot : resolve(explicitRoot);
  if (existsSync(join(direct, MANIFEST_NAME))) return direct;

  if (repoRoot) {
    const fromRepo = join(repoRoot, explicitRoot);
    if (existsSync(join(fromRepo, MANIFEST_NAME))) return fromRepo;
  }
  return direct;
}

/**
 * Resolve the portable pack. Order:
 * 1. explicit tenancy name (`lighthouse`/`loom`) or path
 * 2. AGENT_PACK_ROOT (tenancy name or path)
 * 3. canonical Lighthouse pack discovered from cwd
 * 4. canonical Lighthouse pack discovered from this module
 *
 * The deprecated umbrella agent-pack/manifest.json is never the default when a
 * canonical Lighthouse manifest exists.
 */
export function resolveAgentPackRoot(explicitRoot?: string): string {
  const repoRoot =
    findRepoRootFrom(process.cwd()) ||
    findRepoRootFrom(dirname(fileURLToPath(import.meta.url)));

  if (explicitRoot) {
    const root = resolveExplicitRoot(explicitRoot, repoRoot);
    if (!existsSync(join(root, MANIFEST_NAME))) {
      throw new Error(`Agent pack manifest not found at ${join(root, MANIFEST_NAME)}`);
    }
    return root;
  }

  const fromEnv = process.env.AGENT_PACK_ROOT?.trim();
  if (fromEnv) return resolveAgentPackRoot(fromEnv);

  if (repoRoot) return defaultPackRoot(repoRoot);

  throw new Error(
    'Agent pack not found. Set AGENT_PACK_ROOT or run from the repo that contains agent-pack/.'
  );
}

export function loadAgentPack(explicitRoot?: string): AgentPack {
  let root = resolveAgentPackRoot(explicitRoot);
  let manifest = JSON.parse(
    readFileSync(join(root, MANIFEST_NAME), 'utf8')
  ) as AgentPackManifest;

  if (manifest.extends) {
    const target = resolve(root, manifest.extends);
    const targetFile = target.endsWith('.json') ? target : join(target, MANIFEST_NAME);
    root = dirname(targetFile);
    manifest = JSON.parse(readFileSync(targetFile, 'utf8')) as AgentPackManifest;
  }

  const identities = manifest.identities.map((entry) => {
    const doc = readMarkdown(root, entry.path);
    const loaded: LoadedIdentity = {
      ...doc,
      name: entry.name,
      role: entry.role,
    };
    return loaded;
  });

  const orchestrator = identities.find((id) => id.name === manifest.orchestrator);
  if (!orchestrator) {
    throw new Error(`Orchestrator "${manifest.orchestrator}" missing from pack identities`);
  }

  const skills = new Map<string, LoadedSkill>();
  const skillAliases = new Map<string, string>();
  for (const entry of manifest.skills) {
    const doc = readMarkdown(root, entry.path);
    // Resolve metadata.context from frontmatter (preferred) or manifest entry
    const fmMeta = (doc.frontmatter.metadata ?? {}) as Record<string, unknown>;
    const fmContext = Array.isArray(fmMeta.context)
      ? (fmMeta.context as string[])
      : typeof fmMeta.context === 'string'
        ? [fmMeta.context as string]
        : undefined;
    const entryContext = Array.isArray((entry as unknown as Record<string, unknown>).context)
      ? ((entry as unknown as Record<string, unknown>).context as string[])
      : undefined;
    const contextPaths = fmContext ?? entryContext;
    skills.set(entry.name, {
      ...doc,
      name: entry.name,
      capabilityType: entry.capabilityType,
      toolClass: entry.toolClass,
      owner: entry.owner,
      aliases: entry.aliases || [],
      ...(contextPaths ? { contextPaths } : {}),
    });
    for (const alias of entry.aliases || []) {
      if (!skillAliases.has(alias)) skillAliases.set(alias, entry.name);
    }
  }

  const workflows = new Map<string, LoadedWorkflow>();
  for (const entry of manifest.workflows) {
    const doc = readMarkdown(root, entry.path);
    workflows.set(entry.name, {
      ...doc,
      name: entry.name,
      capabilityType: entry.capabilityType,
      toolClass: entry.toolClass,
    });
  }

  const constitutionalRules: LoadedRule[] = manifest.constitutionalRules.map((relativePath) => {
    const doc = readMarkdown(root, relativePath);
    const name =
      relativePath.split('/').pop()?.replace(/\.(mdc|md)$/, '') || relativePath;
    return { ...doc, name };
  });

  const memorySchema = JSON.parse(
    readFileSync(resolvePackPath(root, manifest.memorySchema), 'utf8')
  );

  const context = new Map<string, LoadedContextDoc>();
  for (const entry of manifest.context || []) {
    const doc = readMarkdown(root, entry.path);
    context.set(entry.name, {
      ...doc,
      name: entry.name,
      kind: entry.kind,
    });
  }

  const prompts = new Map<string, LoadedPrompt>();
  for (const entry of manifest.prompts || []) {
    const doc = readMarkdown(root, entry.path);
    prompts.set(entry.name, {
      ...doc,
      name: entry.name,
      status: entry.status,
      area: entry.area,
    });
  }

  return {
    root,
    manifest,
    identity: {
      orchestrator,
      specialists: identities.filter((id) => id.role === 'specialist'),
    },
    skills,
    skillAliases,
    workflows,
    constitutionalRules,
    context,
    prompts,
    memorySchema,
  };
}

export interface SkillContextLoad {
  docs: Array<MarkdownDocument & { relativePath: string }>;
  missing: Array<{ relativePath: string; reason: string }>;
}

/**
 * Read a skill's `contextPaths` relative to the pack root (same base as manifest
 * paths). Runs per turn, so unreadable paths are reported instead of thrown.
 */
export function loadSkillContext(pack: Pick<AgentPack, 'root'>, skill: LoadedSkill): SkillContextLoad {
  const result: SkillContextLoad = { docs: [], missing: [] };
  for (const relativePath of skill.contextPaths || []) {
    const path = resolvePackPath(pack.root, relativePath);
    if (!existsSync(path) || !statSync(path).isFile()) {
      result.missing.push({ relativePath, reason: 'file not found' });
      continue;
    }
    try {
      result.docs.push({ ...readMarkdown(pack.root, relativePath), relativePath });
    } catch (err) {
      result.missing.push({ relativePath, reason: err instanceof Error ? err.message : String(err) });
    }
  }
  return result;
}

/** Extract the fenced System Prompt body from a pack prompt markdown file. */
export function extractSystemPromptBody(prompt: LoadedPrompt): string | null {
  const match = prompt.body.match(/## System Prompt\s*```\r?\n([\s\S]*?)```/);
  return match ? match[1].trimEnd() : null;
}

export function listSkillsByType(pack: AgentPack, type: LoadedSkill['capabilityType']): LoadedSkill[] {
  return [...pack.skills.values()].filter((skill) => skill.capabilityType === type);
}

export function listSkillsByToolClass(pack: AgentPack, toolClass: LoadedSkill['toolClass']): LoadedSkill[] {
  return [...pack.skills.values()].filter((skill) => skill.toolClass === toolClass);
}
