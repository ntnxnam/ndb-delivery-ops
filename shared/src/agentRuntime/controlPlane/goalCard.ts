import type { ReadyExecution } from './types.js';

function bulletList(items: string[]): string {
  return items.length ? items.map((item) => `  - ${item}`).join('\n') : '  - (none)';
}

function commandList(commands: ReadyExecution['verification']['preCheckIn']): string {
  if (!commands.length) return '  - (none selected)';
  return commands
    .map((command) => `  - [${command.id}] (cwd: ${command.cwd}) \`${command.command}\` — ${command.reason}`)
    .join('\n');
}

/** Render the runtime contract in the Loom Goal KPI Card shape. */
export function renderGoalKpiCard(execution: ReadyExecution): string {
  const { contract, context, verification } = execution;
  const files = contract.scope.filter((item) => /\//.test(item));
  const doneWhen = contract.acceptanceCriteria.map(
    (criterion, index) =>
      `[ ] ${criterion.description} → KPI: qa.ac-${index + 1} / evidence: ${criterion.evidence}`
  );
  const compileCommand = verification.preCheckIn.find((command) => /typecheck|compile/.test(command.command));
  const apiCommand = verification.preProduction.find((command) => /api-data/.test(command.command));

  return `# Goal KPI Card

GOAL: ${contract.goal}
OUTCOME: ${contract.outcome}
SCOPE: <base> → Loom-assigned worktree | files: ${files.length ? files.join(', ') : 'to be discovered'}
AUDIENCE: ${contract.audience}
PRODUCT: ${contract.productId || '(from session)'}
RISK: ${contract.risk}

NON-GOALS:
${bulletList(contract.nonGoals)}

GUARDRAILS:
${bulletList(contract.constraints)}

DONE WHEN:
${bulletList(doneWhen)}

CONTEXT (${context.primaryPack}, ~${context.estimatedTokens} tokens):
${bulletList(context.artifacts.map((artifact) => `${artifact.kind}:${artifact.id}`))}

AGENT KPIs:
  Developer: [impl.kpi — focused test + implementation evidence]
  Review: [review.kpi — no unresolved Blocking/High findings]
  QA: [qa.kpi — runVerificationPlan ok + acceptance evidence]
  PM: [pm.kpi — goal fit and scope discipline]
  Exec: [exec.kpi — plain-English outcome for the sponsor]
  Compile Gate: [${compileCommand ? 'compile-gate — check:compile PASS' : 'N/A — no code change'}]
  API Data Gate: [${apiCommand ? 'api-data-gate — touched APIs return non-empty data' : 'N/A — no API touched'}]
  Merge: [merge.kpi — user approval + all gates green]

VERIFICATION:
  pre-check-in:
${commandList(verification.preCheckIn)}
  pre-production:
${commandList(verification.preProduction)}
  missingTestTarget: ${verification.missingTestTarget}
  runner: runVerificationPlan(plan, { stage }) → ok must be true

HELPER PROMPTS:
  - Intake/Scout: confirm scope, consumers, and test targets before edits.
    Do: read files and tests; return intent/consumer/destination evidence.
    Don't: edit files or invent scope.
    Accept when: every changed area has an owner and a test target.
  - Developer: implement the focused test first, then the smallest change.
    Do: preserve unrelated behavior and cite changed files.
    Don't: refactor outside scope, skip the red test, or self-approve.
    Accept when: focused test passes and the implementation matches the contract.
  - Reviewer/QA: independently review the diff and run the verification plan.
    Do: report Blocking/High findings and exact gate output.
    Don't: rubber-stamp, skip missing test targets, or merge.
    Accept when: no Blocking/High remains and verification.ok is true.
  - Exec: review the outcome as a non-developer sponsor.
    Do: require a plain-English result and explicit remaining risk.
    Don't: ask the sponsor to make code-level decisions.
    Accept when: the outcome and evidence are understandable without the diff.

HANDOFF:
  Plain-English outcome, evidence, remaining risk, and next action.
  Do not check in or merge while verification.ok is false.
`;
}
