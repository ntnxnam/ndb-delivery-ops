import type { AgentPack } from '../../agentPack/types.js';
import { createContextCatalog } from './catalog.js';
import { createGoalContract } from './intake.js';
import { routeContext } from './contextRouter.js';
import { planVerification } from './verificationPlanner.js';
import type { ExecutionPreparation, PrepareExecutionInput } from './types.js';

export type PrepareExecutionFromPacksInput = Omit<PrepareExecutionInput, 'catalog'> & {
  packs: AgentPack[];
};

/** Build a union catalog from loaded packs, then route to the right tenancy. */
export function prepareExecutionFromPacks(
  input: PrepareExecutionFromPacksInput
): ExecutionPreparation {
  const { packs, ...rest } = input;
  return prepareExecution({
    ...rest,
    catalog: packs.flatMap((pack) => createContextCatalog(pack)),
  });
}

/**
 * Harness-independent control plane:
 * chat intake → Goal Contract → context selection → verification plan.
 *
 * Hosts ask returned questions, then call again with answers. Once ready, the
 * host executes with only the selected context and runs the selected gates.
 */
export function prepareExecution(input: PrepareExecutionInput): ExecutionPreparation {
  const intake = createGoalContract(input);
  if (intake.status === 'needs_clarification') {
    return {
      status: 'needs_clarification',
      questions: intake.questions,
      draft: intake.draft,
      answers: intake.answers,
    };
  }

  const context = routeContext({
    contract: intake.contract,
    catalog: input.catalog,
    changedFiles: input.changedFiles,
    tokenBudget: input.tokenBudget,
    allowedPacks: input.allowedPacks,
  });
  const verification = planVerification({
    contract: intake.contract,
    changedFiles: input.changedFiles,
    availableTests: input.availableTests,
  });

  return {
    status: 'ready',
    contract: intake.contract,
    context,
    verification,
  };
}

export { createGoalContract } from './intake.js';
export { createContextCatalog } from './catalog.js';
export { routeContext } from './contextRouter.js';
export { planVerification } from './verificationPlanner.js';
export { renderGoalKpiCard } from './goalCard.js';
export { runVerificationPlan } from './verificationRunner.js';
export type {
  AcceptanceCriterion,
  ArtifactKind,
  ClarificationDraft,
  ClarificationRound,
  ClarifyingQuestion,
  ContextArtifact,
  ContextPack,
  ContextSelection,
  ExecutionPreparation,
  GoalContract,
  IntakeInput,
  IntakeResult,
  OmittedArtifact,
  PrepareExecutionInput,
  ReadyExecution,
  RiskLevel,
  RouteContextInput,
  VerificationCommand,
  VerificationCommandResult,
  VerificationInput,
  VerificationPlan,
  VerificationRunOptions,
  VerificationRunResult,
  WorkIntent,
} from './types.js';
