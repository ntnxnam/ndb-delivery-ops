import type {
  AcceptanceCriterion,
  ClarifyingQuestion,
  GoalContract,
  IntakeInput,
  IntakeResult,
  RiskLevel,
  WorkIntent,
} from './types.js';
import { looksLikePath, unique } from './match.js';

function detectIntent(message: string): WorkIntent {
  const text = message.toLowerCase();
  if (/^remember\b/.test(text)) return 'answer';
  if (/\b(deploy|release to production|ship to prod|production deploy|promote to prod)\b/.test(text)) return 'deploy';
  if (/\b(clean\s*up|cleanup|refactor|reorgani[sz]e|reduce bloat|optimi[sz]e)\b/.test(text)) return 'cleanup';
  if (/\b(fix|bug|broken|crash|error|not working|incorrect|wrong|regression)\b/.test(text)) return 'fix';
  if (/\b(add|build|create|implement|feature|support|make|improve)\b/.test(text)) return 'build';
  if (/\b(docs?|documentation|guide|readme)\b/.test(text)) return 'docs';
  if (/\b(triage|stale tickets?|backlog|blockers?|p0|p1|bugs?)\b/.test(text)) return 'triage';
  if (/\b(release|gate|sprint|portfolio|tpm|health|status|mttr|oncall|kpi|cfdcfi|cfd|cfi|boomerang|throughput|component|leader|pulse)\b/.test(text)) return 'release';
  if (text.includes('?') || /^(what|why|how|who|when|explain|show|list|summari[sz]e|give)\b/.test(text)) return 'answer';
  return 'unknown';
}

function detectRisk(intent: WorkIntent, message: string): RiskLevel {
  if (
    intent === 'deploy' ||
    /\b(production|prod|send email|write to jira|delete|remove|merge to main|move .*date|publish)\b/i.test(message)
  ) {
    return 'high';
  }
  if (intent === 'build' || intent === 'fix' || intent === 'cleanup' || intent === 'triage') return 'medium';
  return 'low';
}

function isMutating(intent: WorkIntent, message: string): boolean {
  if (intent === 'deploy') return true;
  return /\b(send email|write to jira|update jira|delete|publish|merge to main|move .*date|create confluence)\b/i.test(message);
}

function defaultOutcome(intent: WorkIntent): string {
  switch (intent) {
    case 'fix':
      return 'The reported problem no longer reproduces, and a regression test protects the fix.';
    case 'cleanup':
      return 'The requested cleanup is complete, with intent and existing behavior preserved.';
    case 'build':
      return 'The requested capability works end to end for the agreed scope.';
    case 'deploy':
      return 'The named artifact runs in the target environment and health checks pass.';
    case 'docs':
      return 'The documentation matches current behavior and has no broken references.';
    case 'release':
      return 'The release question is answered from current, cited data.';
    case 'triage':
      return 'The requested triage produces cited, reviewable actions without silent writes.';
    case 'answer':
      return 'The question is answered with cited sources and explicit uncertainty where needed.';
    default:
      return 'The requested outcome is observable and verified.';
  }
}

function extractScope(message: string): string[] {
  const inlineCode = [...message.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
  const paths = message
    .split(/\s+/)
    .map((token) => token.replace(/^[("']+|[)"',.;:]+$/g, ''))
    .filter(looksLikePath);
  return unique([...inlineCode, ...paths]);
}

function extractConstraints(message: string): string[] {
  const constraints: string[] = [];
  const without = message.match(/\bwithout\s+([^.?!]+)/i);
  if (without) {
    const clause = without[1].trim();
    constraints.push(`Do not ${clause.replace(/^changing\b/i, 'change').replace(/^breaking\b/i, 'break')}`);
  }
  for (const match of message.matchAll(/\b(?:must|only)\s+([^.?!]+)/gi)) {
    constraints.push(match[0].trim());
  }
  constraints.push(
    'Preserve unrelated behavior and existing public contracts.',
    'Use canonical services and connectors; do not duplicate implementations.',
    'Do not expose secrets or mutate external systems without explicit approval.'
  );
  return unique(constraints);
}

function acceptanceFor(intent: WorkIntent, outcome: string, mutating: boolean): AcceptanceCriterion[] {
  const criteria: AcceptanceCriterion[] = [
    {
      id: 'ac-outcome',
      description: outcome,
      evidence: intent === 'answer' || intent === 'release' ? 'Cited answer with source timestamps' : 'Observed behavior in the agreed scope',
    },
  ];

  const testFirst = !['answer', 'release', 'triage'].includes(intent);
  if (testFirst) {
    criteria.push({
      id: 'ac-test-first',
      description: 'Relevant tests are created or updated before implementation and demonstrate red → green.',
      evidence: 'Test diff plus failing-then-passing test output',
    });
    criteria.push({
      id: 'ac-regression',
      description: 'Affected behavior has no regressions.',
      evidence: 'Focused pre-check-in smoke and pre-production verification output',
    });
  }

  if (mutating) {
    criteria.push({
      id: 'ac-mutation-safety',
      description: 'Explicit approval is recorded before mutation; post-change health and rollback path are verified.',
      evidence: 'Approval record, health check output, and rollback note',
    });
  }

  if (intent === 'deploy') {
    criteria.push({
      id: 'ac-production-health',
      description: 'The target production environment is healthy after deployment.',
      evidence: 'Deployed version plus production health/system-test output',
    });
  }

  return criteria;
}

const WORK_TYPE_OPTIONS = [
  'Question',
  'Code change',
  'Documentation change',
  'Production operation',
] as const;

const WORK_TYPE_INTENTS = new Map<string, WorkIntent>([
  ['question', 'answer'],
  ['code change', 'build'],
  ['documentation change', 'docs'],
  ['production operation', 'deploy'],
]);

const DEPLOY_WORDS = new Set([
  'deploy',
  'release',
  'ship',
  'promote',
  'to',
  'production',
  'prod',
  'staging',
  'stage',
  'server',
  'environment',
  'please',
  'the',
  'artifact',
  'it',
  'this',
  'that',
  'now',
]);

function resolveWorkTypeIntent(value: unknown): WorkIntent | null {
  const normalized = String(value || '').trim().toLowerCase();
  return WORK_TYPE_INTENTS.get(normalized) || null;
}

function workTypeQuestion(): ClarifyingQuestion {
  return {
    id: 'work-type',
    question: 'Is this a question, a code/documentation change, or a production operation?',
    why: 'The work type determines which agent, context, permissions, and tests are needed.',
    options: [...WORK_TYPE_OPTIONS],
  };
}

function sanitizeAnswers(answers: IntakeInput['answers']): Record<string, string> {
  return Object.fromEntries(
    Object.entries(answers || {})
      .map(([id, value]) => [id, String(value || '').trim()])
      .filter(([, value]) => value)
  );
}

function hasDeployArtifact(rawMessage: string): boolean {
  return rawMessage
    .split(/\s+/)
    .map((token) =>
      token
        .replace(/^[("'`[\]{]+/, '')
        .replace(/[)"'`\],.;:!?]+$/, '')
    )
    .filter((token) => token && !DEPLOY_WORDS.has(token.toLowerCase()))
    .some((token) => {
      if (!/[a-z0-9]/i.test(token)) return false;
      if (/^(main|master|develop|trunk)$/i.test(token)) return true;
      if (/^[^\s/]+\/[^\s/]+$/.test(token)) return true;
      if (/\d/.test(token)) return true;
      return /^[a-z0-9]+(?:[._-][a-z0-9]+)+$/i.test(token);
    });
}

function clarificationQuestions(input: IntakeInput, intent: WorkIntent): ClarifyingQuestion[] {
  const questions: ClarifyingQuestion[] = [];
  // Slot checks use the original request + structured answers. Enriched text is
  // for the resulting contract, not for deciding which slots remain missing.
  const message = input.message.trim();
  const words = message.split(/\s+/).filter(Boolean);
  const hasHistory = Boolean(input.history?.length);
  const answered = input.answers || {};
  const hasResolvedScope = Boolean(input.resolvedScope?.length);
  const hasClarifiedScope = Boolean(
    hasResolvedScope ||
      answered['outcome-scope'] ||
      answered.referent ||
      answered['product-release'] ||
      answered['expected-actual'] ||
      answered['deploy-target'] ||
      answered['deploy-artifact']
  );

  const ask = (question: ClarifyingQuestion) => {
    const answer = String(answered[question.id] || '').trim();
    if (!answer) {
      questions.push(question);
      return;
    }
    if (question.id === 'work-type' && !resolveWorkTypeIntent(answer)) {
      questions.push(question);
    }
  };

  if (/^remember\b/i.test(message)) return [];
  if (answered['work-type'] && !resolveWorkTypeIntent(answered['work-type'])) {
    return [workTypeQuestion()];
  }

  const genericVague =
    /^(make|improve|fix|clean|update|change)(\s+(it|this|that))?[.!?]*$/i.test(message) ||
    /^(make|improve)\s+(it|this|that)\s+better[.!?]*$/i.test(message);
  const shortUnknown = words.length <= 2 && intent === 'unknown';
  const buildNeedsScope =
    (intent === 'build' || intent === 'cleanup') &&
    words.length <= 4 &&
    !extractScope(message).length &&
    !hasClarifiedScope;

  if (genericVague || shortUnknown || buildNeedsScope) {
    ask({
      id: 'outcome-scope',
      question: 'What outcome would make this better, and which page, workflow, or system is in scope?',
      why: 'The request does not yet define an observable result or a bounded scope.',
    });
  }

  if (intent === 'unknown') {
    ask(workTypeQuestion());
  }

  if (/\b(it|this|that)\b/i.test(message) && !hasHistory && !hasClarifiedScope && !extractScope(message).length) {
    ask({
      id: 'referent',
      question: 'Which page, release, file, ticket, or system does that refer to?',
      why: 'A pronoun without a named target cannot be routed safely.',
    });
  }

  if (intent === 'deploy') {
    if (!/\b(production|prod|staging|stage|server|environment)\b/i.test(message)) {
      ask({
        id: 'deploy-target',
        question: 'Which environment or server is the deployment target?',
        why: 'Deployment verification and approval depend on the target environment.',
        options: ['Production', 'Staging', 'Other'],
      });
    }
    if (!hasDeployArtifact(message)) {
      ask({
        id: 'deploy-artifact',
        question: 'Which release, branch, or artifact should be deployed?',
        why: 'The deployment target alone does not identify what will ship.',
      });
    }
  }

  if (
    (intent === 'release' || intent === 'triage') &&
    !input.productId &&
    !hasResolvedScope &&
    !/\b[A-Z][A-Z0-9]+-\d+\b/.test(message)
  ) {
    ask({
      id: 'product-release',
      question: 'Which product and release should this cover?',
      why: 'Release and triage answers must be scoped before JIRA context is loaded.',
    });
  }

  if (intent === 'fix' && words.length < 4 && !/\b(should|instead|expected|actual)\b/i.test(message)) {
    ask({
      id: 'expected-actual',
      question: 'What should happen, and what happens instead?',
      why: 'A reproducible expected/actual pair is needed for a test-first fix.',
    });
  }

  return questions.slice(0, 1);
}

export function createGoalContract(input: IntakeInput): IntakeResult {
  const rawMessage = String(input.message || '').trim();
  const answers = sanitizeAnswers(input.answers);
  const answerText = Object.values(answers).join(' — ');
  const message = answerText ? `${rawMessage} — ${answerText}` : rawMessage;
  const workTypeAnswer = answers['work-type'];
  const workTypeIntent = resolveWorkTypeIntent(workTypeAnswer);
  let intent = detectIntent(message);
  if (workTypeAnswer) intent = workTypeIntent || 'unknown';
  const risk = detectRisk(intent, message);
  const mutating = isMutating(intent, message);
  const clarifiedOutcome = answers['outcome-scope'] || answers.referent;
  const outcome = clarifiedOutcome
    ? `The clarified outcome is met: ${clarifiedOutcome}`
    : defaultOutcome(intent);
  const questions = clarificationQuestions({ ...input, answers }, intent);

  if (questions.length) {
    return {
      status: 'needs_clarification',
      questions,
      draft: {
        sourceMessage: rawMessage,
        goal: message,
        outcome,
        intent,
        audience: input.audience || 'portfolio_mgr',
        productId: input.productId,
        scope: extractScope(message),
        risk,
        mutating,
      },
      answers,
    };
  }

  const scopeAnswers = [
    answers['outcome-scope'],
    answers.referent,
    answers['product-release'],
    answers['expected-actual'],
    answers['deploy-target'],
    answers['deploy-artifact'],
  ].filter(Boolean);
  const scope = unique([
    ...(input.resolvedScope || []),
    ...extractScope(message),
    ...scopeAnswers,
  ]);
  const constraints = extractConstraints(message);
  if (answers['expected-actual']) {
    constraints.push(`Expected vs actual: ${answers['expected-actual']}`);
  }
  if (answers['deploy-target']) {
    constraints.push(`Deployment target: ${answers['deploy-target']}`);
  }
  if (answers['deploy-artifact']) {
    constraints.push(`Deployment artifact: ${answers['deploy-artifact']}`);
  }

  const acceptanceCriteria = acceptanceFor(intent, outcome, mutating);
  if (answerText) {
    acceptanceCriteria.unshift({
      id: 'ac-clarified',
      description: `The clarified outcome is met: ${answerText}`,
      evidence: 'Observed behavior matches the clarification',
    });
  }

  const contract: GoalContract = {
    goal: message,
    outcome,
    intent,
    audience: input.audience || 'portfolio_mgr',
    productId: input.productId,
    scope,
    nonGoals: [
      'Unrelated refactors, formatting, or feature additions.',
      'Changes outside the agreed scope.',
    ],
    constraints: unique(constraints),
    acceptanceCriteria,
    risk,
    mutating,
    testFirst: !['answer', 'release', 'triage'].includes(intent),
  };

  return { status: 'ready', contract };
}
