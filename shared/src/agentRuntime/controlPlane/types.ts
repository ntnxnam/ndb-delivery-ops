export type WorkIntent =
  | 'answer'
  | 'build'
  | 'fix'
  | 'cleanup'
  | 'release'
  | 'triage'
  | 'docs'
  | 'deploy'
  | 'unknown';

export type RiskLevel = 'low' | 'medium' | 'high';
export type ContextPack = 'loom' | 'lighthouse' | 'shared';
export type ArtifactKind = 'identity' | 'rule' | 'context' | 'skill' | 'workflow' | 'tool';

export interface ClarifyingQuestion {
  id: string;
  question: string;
  why: string;
  options?: string[];
}

export interface AcceptanceCriterion {
  id: string;
  description: string;
  evidence: string;
}

export interface GoalContract {
  goal: string;
  outcome: string;
  intent: WorkIntent;
  audience: string;
  productId?: string;
  scope: string[];
  nonGoals: string[];
  constraints: string[];
  acceptanceCriteria: AcceptanceCriterion[];
  risk: RiskLevel;
  mutating: boolean;
  testFirst: boolean;
}

export interface IntakeInput {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  audience?: string;
  productId?: string;
  /** Scope already resolved by the host/UI (release, ticket, page, team). */
  resolvedScope?: string[];
  /** Answers keyed by ClarifyingQuestion.id. */
  answers?: Record<string, string>;
}

export type ClarificationDraft = Partial<GoalContract> & {
  /** Original request without answer text; used for stable slot predicates. */
  sourceMessage: string;
};

export interface ClarificationRound {
  status: 'needs_clarification';
  questions: ClarifyingQuestion[];
  draft: ClarificationDraft;
  /** Every answer accepted so far, keyed by ClarifyingQuestion.id. */
  answers: Record<string, string>;
}

export type IntakeResult =
  | ClarificationRound
  | {
      status: 'ready';
      contract: GoalContract;
    };

export interface ContextArtifact {
  id: string;
  kind: ArtifactKind;
  pack: ContextPack;
  /** Intents for which this artifact is useful. Empty/omitted means no intent match. */
  intents?: WorkIntent[];
  /** Lowercase words or phrases matched against the contract goal and scope. */
  keywords?: string[];
  /** File globs matched against changed files and path-like scope entries. */
  fileGlobs?: string[];
  /** True only for a small, globally applicable invariant or orchestrator. */
  always?: boolean;
  /** Higher values survive token-budget pressure. */
  priority?: number;
  estimatedTokens?: number;
  body?: string;
  path?: string;
  /** Skill `contextPaths` loaded alongside this skill when the router selects it. */
  preload?: ContextArtifact[];
  /** Declared `contextPaths` that could not be read; reported as omissions on selection. */
  preloadMissing?: OmittedArtifact[];
}

export interface OmittedArtifact {
  id: string;
  reason: string;
}

export interface ContextSelection {
  primaryPack: 'loom' | 'lighthouse';
  artifacts: ContextArtifact[];
  omitted: OmittedArtifact[];
  estimatedTokens: number;
  reasons: Record<string, string>;
}

export interface RouteContextInput {
  contract: GoalContract;
  catalog: ContextArtifact[];
  changedFiles?: string[];
  tokenBudget?: number;
  /** Host policy: product web chat may allow only Lighthouse, builders both. */
  allowedPacks?: Array<'loom' | 'lighthouse'>;
}

export interface VerificationCommand {
  id: string;
  stage: 'pre-check-in' | 'pre-production';
  command: string;
  cwd: string;
  reason: string;
  required: boolean;
}

export interface VerificationPlan {
  /** Tests to create or update before implementation (red → green). */
  testFiles: string[];
  /** Fast, change-scoped smoke checks before every check-in. */
  preCheckIn: VerificationCommand[];
  /** Broader system/regression gates before production or merge. */
  preProduction: VerificationCommand[];
  /** True when code changed but no focused test target was supplied. */
  missingTestTarget: boolean;
  /** Whether an empty pre-check-in stage should fail closed. */
  requiresPreCheckIn: boolean;
  /** Whether an empty pre-production stage should fail closed. */
  requiresPreProduction: boolean;
}

export interface VerificationCommandResult {
  id: string;
  command: string;
  cwd: string;
  code: number;
  stdout: string;
  stderr: string;
}

export interface VerificationRunOptions {
  stage: 'pre-check-in' | 'pre-production';
  /** Repository root used to resolve command cwd values. Defaults to process.cwd(). */
  repoRoot?: string;
  /** Stop at the first failing command. Defaults to true. */
  stopOnFailure?: boolean;
  /** Injectable executor for tests; production uses child_process.exec. */
  execute?: (
    command: string,
    cwd: string
  ) => Promise<{ code: number; stdout: string; stderr: string }>;
}

export interface VerificationRunResult {
  ok: boolean;
  stage: 'pre-check-in' | 'pre-production';
  results: VerificationCommandResult[];
  blocked: string[];
}

export interface VerificationInput {
  contract: GoalContract;
  changedFiles?: string[];
  availableTests?: string[];
}

export interface PrepareExecutionInput extends IntakeInput {
  catalog: ContextArtifact[];
  changedFiles?: string[];
  availableTests?: string[];
  tokenBudget?: number;
  allowedPacks?: Array<'loom' | 'lighthouse'>;
}

export type ExecutionPreparation =
  | ClarificationRound
  | {
      status: 'ready';
      contract: GoalContract;
      context: ContextSelection;
      verification: VerificationPlan;
    };

export type ReadyExecution = Extract<ExecutionPreparation, { status: 'ready' }>;
