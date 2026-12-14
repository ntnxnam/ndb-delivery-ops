import test from 'node:test';
import assert from 'node:assert/strict';

const {
  prepareExecution,
  createGoalContract,
  routeContext,
  planVerification,
  renderGoalKpiCard,
  runVerificationPlan,
  buildBootstrapPrompt,
  runAgentTurn,
  createContextCatalog,
} = await import('../dist/agentRuntime/index.js');
const { loadAgentPack } = await import('../dist/agentPack/index.js');

const catalog = [
  {
    id: 'loom-orchestrator',
    kind: 'identity',
    pack: 'loom',
    always: true,
    priority: 100,
    estimatedTokens: 500,
    body: 'Loom builder identity',
  },
  {
    id: 'lighthouse-orchestrator',
    kind: 'identity',
    pack: 'lighthouse',
    always: true,
    priority: 100,
    estimatedTokens: 500,
    body: 'Lighthouse product identity',
  },
  {
    id: 'no-hardcoding',
    kind: 'rule',
    pack: 'shared',
    always: true,
    priority: 90,
    estimatedTokens: 300,
    body: 'No hardcoded environment or product values',
  },
  {
    id: 'react-effects',
    kind: 'rule',
    pack: 'loom',
    intents: ['build', 'fix'],
    keywords: ['react', 'useeffect', 'hook'],
    fileGlobs: ['apps/delivery-ops/client/**'],
    priority: 80,
    estimatedTokens: 400,
    body: 'React effects must use stable callback identities',
  },
  {
    id: 'weave',
    kind: 'workflow',
    pack: 'loom',
    intents: ['build', 'fix', 'cleanup'],
    keywords: ['feature', 'refactor', 'cleanup'],
    priority: 70,
    estimatedTokens: 700,
    body: 'Builder delivery pipeline',
  },
  {
    id: 'release-gates',
    kind: 'context',
    pack: 'lighthouse',
    intents: ['release', 'answer'],
    keywords: ['release', 'gate', 'health'],
    priority: 80,
    estimatedTokens: 800,
    body: 'Release gate semantics',
  },
  {
    id: 'program-management-pov',
    kind: 'context',
    pack: 'lighthouse',
    intents: ['release', 'answer'],
    keywords: ['portfolio', 'program', 'cross-team'],
    priority: 60,
    estimatedTokens: 650,
    body: 'Portfolio-level delivery patterns',
  },
  {
    id: 'tpm-report',
    kind: 'skill',
    pack: 'lighthouse',
    intents: ['release'],
    keywords: ['tpm', 'report'],
    priority: 50,
    estimatedTokens: 500,
    body: 'Compose a TPM report',
  },
];

test('intake asks for clarification instead of guessing a vague outcome', () => {
  const result = createGoalContract({ message: 'make it better' });

  assert.equal(result.status, 'needs_clarification');
  assert.ok(result.questions.length > 0);
  assert.ok(result.questions.length <= 3);
  assert.match(result.questions[0].question, /outcome|better|scope/i);
});

test('resolved product scope does not trigger redundant clarification', () => {
  for (const message of ['release status', 'NDB-2.12 status', 'P0 bugs', 'Show me blockers for NDB-2.12']) {
    const result = createGoalContract({ message, productId: 'ndb', resolvedScope: ['NDB-2.12'] });
    assert.equal(result.status, 'ready', message);
  }
});

test('a short build request without a target asks one scope question', () => {
  const result = createGoalContract({ message: 'add a filter' });

  assert.equal(result.status, 'needs_clarification');
  assert.equal(result.questions.length, 1);
  assert.equal(result.questions[0].id, 'outcome-scope');
});

test('work-type answers change the contract intent', () => {
  const first = createGoalContract({ message: 'do the needful' });
  assert.equal(first.status, 'needs_clarification');
  assert.equal(first.questions[0].id, 'work-type');

  const second = createGoalContract({
    message: 'do the needful',
    answers: { 'work-type': 'Question' },
  });

  assert.equal(second.status, 'ready');
  assert.equal(second.contract.intent, 'answer');
  assert.equal(second.contract.testFirst, false);
});

test('remember commands do not get blocked by clarification', () => {
  for (const message of ['remember: use plain English in handoffs', 'remember: this release is important']) {
    const result = createGoalContract({ message });

    assert.equal(result.status, 'ready');
    assert.equal(result.contract.intent, 'answer');
  }
});

test('intake asks only one material question per round', () => {
  const result = createGoalContract({ message: 'deploy' });

  assert.equal(result.status, 'needs_clarification');
  assert.equal(result.questions.length, 1);
});

test('deploy clarification collects target then artifact before ready', () => {
  const first = createGoalContract({ message: 'deploy' });
  assert.equal(first.status, 'needs_clarification');
  assert.equal(first.questions[0].id, 'deploy-target');

  const second = createGoalContract({
    message: 'deploy',
    answers: { 'deploy-target': 'Production' },
  });
  assert.equal(second.status, 'needs_clarification');
  assert.equal(second.questions[0].id, 'deploy-artifact');

  const third = createGoalContract({
    message: 'deploy',
    answers: { 'deploy-target': 'Production', 'deploy-artifact': 'NDB-2.12' },
  });
  assert.equal(third.status, 'ready');
  assert.equal(third.contract.intent, 'deploy');
  assert.ok(third.contract.scope.includes('Production'));
  assert.ok(third.contract.scope.includes('NDB-2.12'));
});

test('production work-type answers still require deploy slots', () => {
  const first = createGoalContract({ message: 'do the needful' });
  assert.equal(first.questions[0].id, 'work-type');

  const second = createGoalContract({
    message: 'do the needful',
    answers: { 'work-type': 'Production operation' },
  });
  assert.equal(second.status, 'needs_clarification');
  assert.equal(second.questions[0].id, 'deploy-target');

  const third = createGoalContract({
    message: 'do the needful',
    answers: { 'work-type': 'Production operation', 'deploy-target': 'Production' },
  });
  assert.equal(third.status, 'needs_clarification');
  assert.equal(third.questions[0].id, 'deploy-artifact');

  const fourth = createGoalContract({
    message: 'do the needful',
    answers: {
      'work-type': 'Production operation',
      'deploy-target': 'Production',
      'deploy-artifact': 'NDB-2.12',
    },
  });
  assert.equal(fourth.status, 'ready');
});

test('clarification rounds preserve the raw request and cumulative answers', () => {
  const first = createGoalContract({ message: 'do the needful' });
  assert.equal(first.status, 'needs_clarification');
  assert.equal(first.questions[0].id, 'work-type');
  assert.equal(first.draft.sourceMessage, 'do the needful');
  assert.deepEqual(first.answers, {});

  const answer = (round, id, value) =>
    createGoalContract({
      message: round.draft.sourceMessage,
      answers: { ...round.answers, [id]: value },
    });

  const second = answer(first, 'work-type', 'Production operation');
  assert.equal(second.status, 'needs_clarification');
  assert.equal(second.questions[0].id, 'deploy-target');
  assert.equal(second.draft.sourceMessage, 'do the needful');
  assert.deepEqual(second.answers, { 'work-type': 'Production operation' });

  const third = answer(second, 'deploy-target', 'Production');
  assert.equal(third.status, 'needs_clarification');
  assert.equal(third.questions[0].id, 'deploy-artifact');
  assert.deepEqual(third.answers, {
    'work-type': 'Production operation',
    'deploy-target': 'Production',
  });

  const fourth = answer(third, 'deploy-artifact', 'NDB-2.12');
  assert.equal(fourth.status, 'ready');
  assert.equal(fourth.contract.intent, 'deploy');
  assert.deepEqual(fourth.contract.scope, ['Production', 'NDB-2.12']);
});

test('invalid work-type answers are asked again instead of bypassing intake', () => {
  for (const message of ['do the needful', 'fix it']) {
    const result = createGoalContract({
      message,
      answers: { 'work-type': 'NDB-2.12' },
    });

    assert.equal(result.status, 'needs_clarification');
    assert.equal(result.questions[0].id, 'work-type');
  }
});

test('deploy artifact detection rejects punctuation and accepts branch paths', () => {
  const punctuation = createGoalContract({ message: 'deploy to production -' });
  assert.equal(punctuation.status, 'needs_clarification');
  assert.equal(punctuation.questions[0].id, 'deploy-artifact');

  const branch = createGoalContract({ message: 'deploy feature/clarification to production' });
  assert.equal(branch.status, 'ready');
});

test('documentation work-type overrides fix wording in the original request', () => {
  const result = createGoalContract({
    message: 'fix the docs',
    answers: { 'work-type': 'Documentation change' },
  });

  assert.equal(result.status, 'ready');
  assert.equal(result.contract.intent, 'docs');
});

test('code and documentation work-type answers map to different intents', () => {
  const code = createGoalContract({
    message: 'do the needful',
    resolvedScope: ['Admin page'],
    answers: { 'work-type': 'Code change' },
  });
  const docs = createGoalContract({
    message: 'do the needful',
    resolvedScope: ['Admin page'],
    answers: { 'work-type': 'Documentation change' },
  });

  assert.equal(code.status, 'ready');
  assert.equal(code.contract.intent, 'build');
  assert.equal(docs.status, 'ready');
  assert.equal(docs.contract.intent, 'docs');
});

test('intake produces a test-first contract with constraints and non-goals', () => {
  const result = createGoalContract({
    message: 'Clean up agent rules by intent without changing product behavior',
    audience: 'portfolio_mgr',
    productId: 'ndb',
  });

  assert.equal(result.status, 'ready');
  const { contract } = result;
  assert.equal(contract.intent, 'cleanup');
  assert.equal(contract.testFirst, true);
  assert.equal(contract.audience, 'portfolio_mgr');
  assert.ok(contract.constraints.some((item) => /product behavior/i.test(item)));
  assert.ok(contract.nonGoals.length > 0);
  assert.ok(contract.acceptanceCriteria.some((item) => /test/i.test(item.description)));
  assert.ok(contract.acceptanceCriteria.every((item) => item.evidence.length > 0));
});

test('read-only release questions do not require code tests', () => {
  const result = createGoalContract({
    message: 'Assess NDB-2.12 release gate health',
    productId: 'ndb',
    resolvedScope: ['NDB-2.12'],
  });

  assert.equal(result.status, 'ready');
  assert.equal(result.contract.testFirst, false);
  assert.ok(!result.contract.acceptanceCriteria.some((criterion) => criterion.id === 'ac-test-first'));
});

test('intake marks production mutations high risk and requires post-deploy proof', () => {
  const result = createGoalContract({
    message: 'Deploy NDB-2.12 to production',
    productId: 'ndb',
  });

  assert.equal(result.status, 'ready');
  assert.equal(result.contract.intent, 'deploy');
  assert.equal(result.contract.risk, 'high');
  assert.equal(result.contract.mutating, true);
  assert.ok(result.contract.acceptanceCriteria.some((item) => /health|rollback|production/i.test(item.description)));
});

test('context router loads builder context for a React fix, not product release context', () => {
  const intake = createGoalContract({
    message: 'Fix React useEffect loop in apps/delivery-ops/client/src/hooks/useRelease.js',
    productId: 'ndb',
  });
  assert.equal(intake.status, 'ready');

  const selection = routeContext({
    contract: intake.contract,
    catalog,
    changedFiles: ['apps/delivery-ops/client/src/hooks/useRelease.js'],
  });

  const ids = selection.artifacts.map((artifact) => artifact.id);
  assert.equal(selection.primaryPack, 'loom');
  assert.ok(ids.includes('loom-orchestrator'));
  assert.ok(ids.includes('no-hardcoding'));
  assert.ok(ids.includes('react-effects'));
  assert.ok(!ids.includes('release-gates'));
  assert.ok(!ids.includes('program-management-pov'));
  assert.ok(selection.reasons['react-effects'].length > 0);
});

test('context router loads Lighthouse product context for release-health questions', () => {
  const intake = createGoalContract({
    message: 'Assess NDB-2.12 release gate health',
    productId: 'ndb',
  });
  assert.equal(intake.status, 'ready');

  const selection = routeContext({ contract: intake.contract, catalog });
  const ids = selection.artifacts.map((artifact) => artifact.id);

  assert.equal(selection.primaryPack, 'lighthouse');
  assert.ok(ids.includes('lighthouse-orchestrator'));
  assert.ok(ids.includes('release-gates'));
  assert.ok(!ids.includes('react-effects'));
  assert.ok(!ids.includes('weave'));
});

test('context router respects token budget and explains omissions', () => {
  const intake = createGoalContract({ message: 'Fix React hook behavior' });
  assert.equal(intake.status, 'ready');

  const selection = routeContext({
    contract: intake.contract,
    catalog: [
      { id: 'identity', kind: 'identity', pack: 'loom', always: true, priority: 100, estimatedTokens: 500 },
      { id: 'critical-rule', kind: 'rule', pack: 'shared', always: true, priority: 90, estimatedTokens: 300 },
      {
        id: 'optional-react',
        kind: 'rule',
        pack: 'loom',
        intents: ['fix'],
        keywords: ['react'],
        priority: 10,
        estimatedTokens: 400,
      },
    ],
    tokenBudget: 800,
  });

  const ids = selection.artifacts.map((artifact) => artifact.id);
  assert.deepEqual(ids, ['identity', 'critical-rule']);
  assert.equal(selection.estimatedTokens, 800);
  assert.match(selection.omitted.find((item) => item.id === 'optional-react').reason, /budget/i);
});

test('verification planner chooses focused pre-check-in smoke and broader pre-production regression', () => {
  const intake = createGoalContract({
    message: 'Fix context router behavior in shared/src/agentRuntime/contextRouter.ts',
  });
  assert.equal(intake.status, 'ready');

  const plan = planVerification({
    contract: intake.contract,
    changedFiles: ['shared/src/agentRuntime/contextRouter.ts'],
    availableTests: ['shared/tests/agentControlPlane.test.mjs'],
  });

  assert.ok(plan.testFiles.includes('shared/tests/agentControlPlane.test.mjs'));
  assert.ok(plan.preCheckIn.some((item) => /agentControlPlane\.test/.test(item.command)));
  assert.ok(plan.preCheckIn.some((item) => /typecheck/.test(item.command)));
  assert.ok(plan.preProduction.some((item) => /smoke-agent-runtime|smoke:agent-runtime/.test(item.command)));
  assert.ok(plan.preProduction.some((item) => /skill-contract/.test(item.command)));
  assert.ok([...plan.preCheckIn, ...plan.preProduction].every((item) => item.reason.length > 0));
});

test('verification planner selects client tests and build only for a client change', () => {
  const intake = createGoalContract({ message: 'Fix the useRelease hook in the React client' });
  assert.equal(intake.status, 'ready');

  const plan = planVerification({
    contract: intake.contract,
    changedFiles: ['apps/delivery-ops/client/src/hooks/useRelease.js'],
    availableTests: ['apps/delivery-ops/client/src/hooks/useRelease.test.js'],
  });

  assert.ok(plan.preCheckIn.some((item) => /useRelease\.test/.test(item.command)));
  assert.ok(plan.preProduction.some((item) => /npm run build/.test(item.command) && /client/.test(item.cwd)));
  assert.ok(!plan.preProduction.some((item) => /server/.test(item.command) && /jest/.test(item.command)));
});

test('verification gate blocks a code change with no focused test target', async () => {
  const intake = createGoalContract({ message: 'Fix intake behavior in shared/src/agentRuntime/controlPlane/intake.ts' });
  assert.equal(intake.status, 'ready');

  const plan = planVerification({
    contract: intake.contract,
    changedFiles: ['shared/src/agentRuntime/controlPlane/intake.ts'],
    availableTests: [],
  });
  assert.equal(plan.missingTestTarget, true);

  let calls = 0;
  const result = await runVerificationPlan(plan, {
    stage: 'pre-check-in',
    execute: async () => {
      calls += 1;
      return { code: 0, stdout: '', stderr: '' };
    },
  });

  assert.equal(result.ok, false);
  assert.match(result.blocked[0], /test target/i);
  assert.equal(calls, 0);
});

test('unmapped test targets cannot pass with zero executed commands', async () => {
  const intake = createGoalContract({ message: 'Fix foo behavior in foo.ts' });
  assert.equal(intake.status, 'ready');

  const plan = planVerification({
    contract: intake.contract,
    changedFiles: ['foo.ts'],
    availableTests: ['tests/foo.test.mjs'],
  });
  assert.equal(plan.testFiles.length, 1);
  assert.equal(plan.missingTestTarget, true);

  let calls = 0;
  const result = await runVerificationPlan(plan, {
    stage: 'pre-check-in',
    execute: async () => {
      calls += 1;
      return { code: 0, stdout: '', stderr: '' };
    },
  });

  assert.equal(result.ok, false);
  assert.equal(calls, 0);
});

test('unsafe changed paths never enter verification commands', () => {
  const intake = createGoalContract({ message: 'Fix server behavior in server file' });
  assert.equal(intake.status, 'ready');

  const plan = planVerification({
    contract: intake.contract,
    changedFiles: ['apps/delivery-ops/server/foo.js;touch PWNED.js'],
    availableTests: [],
  });

  const commands = [...plan.preCheckIn, ...plan.preProduction].map((item) => item.command);
  assert.ok(commands.every((command) => !command.includes(';')));
  assert.equal(plan.missingTestTarget, true);
});

test('verification runner executes selected commands and stops on failure', async () => {
  const intake = createGoalContract({ message: 'Fix context router behavior' });
  assert.equal(intake.status, 'ready');
  const plan = planVerification({
    contract: intake.contract,
    changedFiles: ['shared/src/agentRuntime/controlPlane/contextRouter.ts'],
    availableTests: ['shared/tests/agentControlPlane.test.mjs'],
  });

  const calls = [];
  const result = await runVerificationPlan(plan, {
    stage: 'pre-check-in',
    execute: async (command) => {
      calls.push(command);
      return { code: 1, stdout: '', stderr: 'boom' };
    },
  });

  assert.equal(result.ok, false);
  assert.equal(calls.length, 1);
  assert.equal(result.results[0].code, 1);
});

test('MCP and scripts changes receive pre-production commands', () => {
  const mcpIntake = createGoalContract({
    message: 'Fix MCP release tool in mcp/lighthouse/src/tools/releaseTools.ts',
  });
  assert.equal(mcpIntake.status, 'ready');
  const mcpPlan = planVerification({
    contract: mcpIntake.contract,
    changedFiles: ['mcp/lighthouse/src/tools/releaseTools.ts'],
    availableTests: ['shared/tests/releaseTools.test.mjs'],
  });
  assert.equal(mcpPlan.missingTestTarget, false);
  assert.ok(mcpPlan.preProduction.some((item) => item.cwd === 'mcp/lighthouse'));

  const scriptIntake = createGoalContract({ message: 'Fix script behavior in scripts/foo.js' });
  assert.equal(scriptIntake.status, 'ready');
  const scriptPlan = planVerification({
    contract: scriptIntake.contract,
    changedFiles: ['scripts/foo.js'],
    availableTests: ['shared/tests/foo.test.mjs'],
  });
  assert.ok(scriptPlan.preProduction.length > 0);
});

test('empty pre-production stage fails closed for a code change', async () => {
  const plan = {
    testFiles: ['shared/tests/foo.test.mjs'],
    preCheckIn: [
      {
        id: 'test:foo',
        stage: 'pre-check-in',
        command: 'npm run test:foo',
        cwd: 'shared',
        reason: 'Focused test',
        required: true,
      },
    ],
    preProduction: [],
    missingTestTarget: false,
    requiresPreCheckIn: true,
    requiresPreProduction: true,
  };

  let calls = 0;
  const result = await runVerificationPlan(plan, {
    stage: 'pre-production',
    execute: async () => {
      calls += 1;
      return { code: 0, stdout: '', stderr: '' };
    },
  });

  assert.equal(result.ok, false);
  assert.match(result.blocked[0], /pre-production/i);
  assert.equal(calls, 0);
});

test('high-risk production work requires system and regression gates', () => {
  const intake = createGoalContract({ message: 'Deploy NDB-2.12 to production' });
  assert.equal(intake.status, 'ready');

  const plan = planVerification({
    contract: intake.contract,
    changedFiles: ['apps/delivery-ops/server/routes/releases.js'],
  });

  assert.ok(plan.preProduction.some((item) => /npm run check($|\s)/.test(item.command)));
  assert.ok(plan.preProduction.some((item) => /smoke-harness/.test(item.command)));
});

test('prepareExecution combines intake, context routing, and verification', () => {
  const result = prepareExecution({
    message: 'Fix React hook behavior in apps/delivery-ops/client/src/hooks/useRelease.js',
    catalog,
    changedFiles: ['apps/delivery-ops/client/src/hooks/useRelease.js'],
    availableTests: ['apps/delivery-ops/client/src/hooks/useRelease.test.js'],
  });

  assert.equal(result.status, 'ready');
  assert.equal(result.context.primaryPack, 'loom');
  assert.ok(result.verification.preCheckIn.length > 0);
});

test('runAgentTurn executes with the prepared context instead of the full pack', async () => {
  const pack = {
    manifest: { name: 'loom', version: '1.0.0' },
    identity: { orchestrator: { body: 'Orchestrator' }, specialists: [] },
    skills: new Map([
      ['review', { name: 'review', capabilityType: 'agentic', toolClass: 'read', owner: 'loom', body: '', frontmatter: {} }],
      ['deploy', { name: 'deploy', capabilityType: 'deterministic', toolClass: 'mutate', owner: 'loom', body: '', frontmatter: {} }],
    ]),
    constitutionalRules: [],
    context: new Map(),
  };
  const execution = prepareExecution({
    message: 'Fix React hook behavior in apps/delivery-ops/client/src/hooks/useRelease.js',
    catalog,
    changedFiles: ['apps/delivery-ops/client/src/hooks/useRelease.js'],
  });
  assert.equal(execution.status, 'ready');

  let systemPrompt = '';
  const result = await runAgentTurn(
    {
      message: 'Fix React hook behavior in apps/delivery-ops/client/src/hooks/useRelease.js',
      session: { productId: 'ndb' },
      execution,
      completeChat: async (messages) => {
        systemPrompt = messages[0].content;
        return { content: 'Done', toolCalls: [], finishReason: 'stop' };
      },
    },
    pack
  );

  assert.equal(result.reply, 'Done');
  assert.match(systemPrompt, /React effects must use stable callback identities/);
  assert.match(systemPrompt, /GOAL CONTRACT/);
  assert.match(systemPrompt, /Fix React hook behavior/);
  assert.doesNotMatch(systemPrompt, /deploy \(deterministic\/mutate\)/);
});

test('real Lighthouse pack routes release context without builder-only rules', () => {
  const pack = loadAgentPack('../agent-pack/lighthouse');
  const realCatalog = createContextCatalog(pack);
  const result = prepareExecution({
    message: 'Assess NDB-2.12 release gate health',
    productId: 'ndb',
    catalog: realCatalog,
  });

  assert.equal(result.status, 'ready');
  const ids = result.context.artifacts.map((artifact) => artifact.id);
  assert.ok(ids.includes('release-gate-aware-reasoning'));
  assert.ok(ids.includes('program-management-pov'));
  assert.ok(ids.includes('citation-first-output'));
  assert.ok(ids.includes('persona-aware-output'));
  assert.ok(ids.includes('rm-specialist') || ids.includes('tpm-specialist'));
  assert.ok(!ids.includes('react-useeffect-infinite-loop-prevention'));
});

test('renderGoalKpiCard turns the runtime contract into the Loom card shape', () => {
  const result = prepareExecution({
    message: 'Fix React hook behavior in apps/delivery-ops/client/src/hooks/useRelease.js',
    catalog,
    changedFiles: ['apps/delivery-ops/client/src/hooks/useRelease.js'],
    availableTests: ['apps/delivery-ops/client/src/hooks/useRelease.test.js'],
  });
  assert.equal(result.status, 'ready');

  const card = renderGoalKpiCard(result);

  assert.match(card, /GOAL:/);
  assert.match(card, /NON-GOALS:/);
  assert.match(card, /GUARDRAILS:/);
  assert.match(card, /DONE WHEN/);
  assert.match(card, /→ KPI: qa\.ac-/);
  assert.match(card, /AGENT KPIs:/);
  assert.match(card, /useRelease\.test/);
  assert.match(card, /pre-check-in/i);
});

test('selected context has a hard prompt-size cap', () => {
  const pack = {
    manifest: { name: 'loom', version: '1.0.0' },
    identity: { orchestrator: { body: 'Orchestrator' }, specialists: [] },
    skills: new Map(),
    constitutionalRules: [],
    context: new Map(),
  };
  const selection = {
    primaryPack: 'loom',
    artifacts: [
      { id: 'a', kind: 'rule', pack: 'loom', body: 'A'.repeat(30000), estimatedTokens: 10 },
      { id: 'b', kind: 'rule', pack: 'loom', body: 'B'.repeat(30000), estimatedTokens: 10 },
    ],
    omitted: [],
    estimatedTokens: 20,
    reasons: {},
  };

  const prompt = buildBootstrapPrompt(pack, { productId: 'ndb' }, undefined, [], selection);

  assert.ok(prompt.length < 45000, `prompt was ${prompt.length} chars`);
  assert.match(prompt, /…\[truncated\]/);
});

test('routed bootstrap prompt includes selected context and excludes omitted context', () => {
  const pack = {
    manifest: { name: 'loom', version: '1.0.0' },
    identity: { orchestrator: { body: 'Orchestrator' }, specialists: [] },
    skills: new Map([
      ['review', { name: 'review', capabilityType: 'agentic', toolClass: 'read', owner: 'loom', body: '', frontmatter: {} }],
      ['deploy', { name: 'deploy', capabilityType: 'deterministic', toolClass: 'mutate', owner: 'loom', body: '', frontmatter: {} }],
    ]),
    constitutionalRules: [],
    context: new Map(),
  };
  const selection = {
    primaryPack: 'loom',
    artifacts: [
      { id: 'react-effects', kind: 'rule', pack: 'loom', body: 'SELECTED_REACT_RULE', estimatedTokens: 10 },
    ],
    omitted: [{ id: 'release-gates', reason: 'not relevant' }],
    estimatedTokens: 10,
    reasons: { 'react-effects': 'matched React fix' },
  };

  const prompt = buildBootstrapPrompt(pack, { productId: 'ndb' }, undefined, [], selection);

  assert.match(prompt, /SELECTED_REACT_RULE/);
  assert.doesNotMatch(prompt, /Release gate semantics/);
});
