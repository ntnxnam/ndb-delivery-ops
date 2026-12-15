export type CapabilityType =
  | 'deterministic'
  | 'generative'
  | 'agent'
  | 'agentic';

export type ToolClass = 'read' | 'draft' | 'mutate';

export type RoutingIntent =
  | 'answer'
  | 'build'
  | 'fix'
  | 'cleanup'
  | 'release'
  | 'triage'
  | 'docs'
  | 'deploy'
  | 'unknown';

/** Routing metadata is separate from Cursor's alwaysApply flag. */
export interface ArtifactRouting {
  intents?: RoutingIntent[];
  keywords?: string[];
  fileGlobs?: string[];
  always?: boolean;
  priority?: number;
  estimatedTokens?: number;
}

export interface PackRouting {
  identities?: Record<string, ArtifactRouting>;
  rules?: Record<string, ArtifactRouting>;
  context?: Record<string, ArtifactRouting>;
  skills?: Record<string, ArtifactRouting>;
  workflows?: Record<string, ArtifactRouting>;
}

export type IdentityRole = 'orchestrator' | 'specialist';

export interface ManifestContextDoc {
  name: string;
  path: string;
  kind: 'domain' | 'page' | 'index';
}

export interface ManifestPrompt {
  name: string;
  path: string;
  status: 'production' | 'draft';
  area: string;
}

export interface AgentPackManifest {
  name: string;
  version: string;
  /** Optional compatibility redirect to another manifest (legacy umbrella). */
  extends?: string;
  decision: string;
  description: string;
  orchestrator: string;
  identity: {
    orchestrator: string;
    specialistsDir: string;
  };
  constitutionalRules: string[];
  /** Optional registry describing where rules/context live in the pack. */
  rules?: {
    root: string;
    scopes: string[];
    contextRoot: string;
  };
  memorySchema: string;
  identities: ManifestIdentity[];
  skills: ManifestSkill[];
  workflows: ManifestWorkflow[];
  /** Portable domain/page briefs — host-agnostic. */
  context?: ManifestContextDoc[];
  /** Canonical LLM system prompts (production + draft). */
  prompts?: ManifestPrompt[];
  /** Intent-based runtime routing. Cursor alwaysApply remains a host concern. */
  routing?: PackRouting;
}

export interface ManifestIdentity {
  name: string;
  role: IdentityRole;
  path: string;
}

export interface ManifestSkill {
  name: string;
  capabilityType: CapabilityType;
  toolClass: ToolClass;
  owner: string;
  path: string;
  /** Backward-compatible names resolved by the runtime, not separate skills. */
  aliases?: string[];
  /** Skill-local pack context paths the orchestrator pre-loads before delegating (Phase 3). */
  context?: string[];
}

export interface SkillMetadata {
  pack?: 'shared' | 'lighthouse' | 'loom';
  freedom?: 'low' | 'medium' | 'high';
  owner?: string;
  version?: string;
  status?: 'draft' | 'active' | 'deprecated';
  audience?: string[] | string;
  decisions?: string[] | string;
  context?: string[];
}

export interface ManifestWorkflow {
  name: string;
  capabilityType: CapabilityType;
  toolClass: ToolClass;
  path: string;
}

export interface MarkdownDocument {
  path: string;
  body: string;
  frontmatter: Record<string, unknown>;
}

/**
 * Coerce a frontmatter value to string. Handles yaml parsing returning
 * string, string[], or other types (Phase 0: yaml `merge:false` compat).
 */
export function frontmatterString(fm: Record<string, unknown>, key: string): string {
  const v = fm[key];
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export interface LoadedIdentity extends MarkdownDocument {
  name: string;
  role: IdentityRole;
}

export interface LoadedSkill extends MarkdownDocument {
  name: string;
  capabilityType: CapabilityType;
  toolClass: ToolClass;
  owner: string;
  aliases?: string[];
  /** Resolved from frontmatter `metadata.context` or manifest `context` — Phase 3 pre-load. */
  contextPaths?: string[];
}

export interface LoadedWorkflow extends MarkdownDocument {
  name: string;
  capabilityType: CapabilityType;
  toolClass: ToolClass;
}

export interface LoadedRule extends MarkdownDocument {
  name: string;
}

export interface LoadedContextDoc extends MarkdownDocument {
  name: string;
  kind: 'domain' | 'page' | 'index';
}

export interface LoadedPrompt extends MarkdownDocument {
  name: string;
  status: 'production' | 'draft';
  area: string;
}

export interface AgentPack {
  root: string;
  manifest: AgentPackManifest;
  identity: {
    orchestrator: LoadedIdentity;
    specialists: LoadedIdentity[];
  };
  skills: Map<string, LoadedSkill>;
  /** Alias → canonical skill name. Aliases are not separate catalog entries. */
  skillAliases: Map<string, string>;
  workflows: Map<string, LoadedWorkflow>;
  constitutionalRules: LoadedRule[];
  /** Domain + page context docs (empty Map if manifest omits context). */
  context: Map<string, LoadedContextDoc>;
  /** Prompt docs keyed by name (empty Map if manifest omits prompts). */
  prompts: Map<string, LoadedPrompt>;
  memorySchema: unknown;
}
