import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { loadAgentPack } = await import('../dist/agentPack/index.js');
const {
  createPackTools,
  createContextCatalog,
  createGoalContract,
  prepareExecution,
  prepareExecutionFromPacks,
  buildBootstrapPrompt,
  runAgentTurn,
} = await import('../dist/agentRuntime/index.js');

test('default pack load uses canonical Lighthouse, not the deprecated umbrella', () => {
  const pack = loadAgentPack();

  assert.equal(pack.manifest.name, 'lighthouse');
  assert.ok(pack.skills.has('tpm-report'));
  assert.ok(pack.skills.has('tpm-schedule'));
  assert.ok(pack.constitutionalRules.some((rule) => rule.name === 'release-gate-aware-reasoning'));
});

test('weave stays a focused executable pipeline contract', () => {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const file = join(repoRoot, 'agent-pack', 'loom', 'rules', 'weave.mdc');
  const raw = readFileSync(file, 'utf8');

  assert.ok(Buffer.byteLength(raw) <= 20000, `weave.mdc is ${Buffer.byteLength(raw)} bytes`);
  assert.doesNotMatch(raw, /^## Learnings/m);
  for (const required of [
    'Stage 0',
    'Goal KPI',
    'Impact Scout',
    'Compile Gate',
    'Code Review',
    'Final Acceptance',
    'API Data Gate',
    'Merge',
    'prepareExecution',
    'goal-kpi-card.md',
    'worktree-lifecycle.mdc',
  ]) {
    assert.ok(raw.includes(required), `weave.mdc must retain ${required}`);
  }
});

test('shared invariants have one canonical source across packs', () => {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const sharedRules = join(repoRoot, 'agent-pack', 'shared', 'rules');

  for (const name of [
    'no-hardcoding',
    'no-localhost',
    'no-defensive-statements',
    'confluence-cleanup-clarification',
  ]) {
    const lighthouse = realpathSync(join(repoRoot, 'agent-pack', 'lighthouse', 'rules', `${name}.mdc`));
    const loom = realpathSync(join(repoRoot, 'agent-pack', 'loom', 'rules', `${name}.mdc`));
    assert.equal(lighthouse, loom, `${name} must resolve to one file`);
    assert.equal(lighthouse, join(sharedRules, `${name}.mdc`));
  }

  const reactRule = realpathSync(
    join(repoRoot, 'agent-pack', 'loom', 'rules', 'react-useeffect-infinite-loop-prevention.mdc')
  );
  assert.equal(reactRule, join(sharedRules, 'react-useeffect-infinite-loop-prevention.mdc'));
  assert.equal(
    existsSync(join(repoRoot, 'agent-pack', 'lighthouse', 'rules', 'react-useeffect-infinite-loop-prevention.mdc')),
    false
  );
});

test('Lighthouse always-on rules stay within the 20 KB global budget', () => {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const rulesDir = join(repoRoot, 'agent-pack', 'lighthouse', 'rules');
  let bytes = 0;

  for (const file of readdirSync(rulesDir).filter((name) => name.endsWith('.mdc'))) {
    const raw = readFileSync(join(rulesDir, file), 'utf8');
    if (/^alwaysApply:\s*true/m.test(raw)) bytes += Buffer.byteLength(raw);
  }

  assert.ok(bytes <= 20000, `always-on Lighthouse rules are ${bytes} bytes`);
});

test('program-management-pov is routed product context, not a constitutional rule', () => {
  const pack = loadAgentPack('lighthouse');

  assert.equal(
    pack.constitutionalRules.some((rule) => rule.name === 'program-management-pov'),
    false
  );
  assert.ok(pack.context.has('program-management-pov'));

  const catalog = createContextCatalog(pack);
  const artifact = catalog.find((item) => item.id === 'program-management-pov');
  assert.equal(artifact.kind, 'context');
  assert.deepEqual(artifact.intents, ['release', 'answer']);
});

test('legacy umbrella path redirects to canonical Lighthouse without a duplicate registry', () => {
  const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  const umbrella = JSON.parse(readFileSync(join(repoRoot, 'agent-pack', 'manifest.json'), 'utf8'));
  const pack = loadAgentPack('agent-pack');

  assert.equal(umbrella.extends, 'lighthouse/manifest.json');
  assert.equal(umbrella.skills, undefined);
  assert.equal(pack.manifest.name, 'lighthouse');
  assert.ok(pack.skills.has('tpm-report'));
  assert.ok(pack.skills.has('csv-to-binpacking'));
});

test('named tenancy roots resolve without requiring a filesystem path', () => {
  const lighthouse = loadAgentPack('lighthouse');
  const loom = loadAgentPack('loom');

  assert.equal(lighthouse.manifest.name, 'lighthouse');
  assert.equal(loom.manifest.name, 'loom');
  assert.ok(loom.skills.has('review'));
  assert.ok(loom.skills.has('exec'));
});

test('multiline skill descriptions are parsed for routing summaries', () => {
  const loom = loadAgentPack('loom');
  const review = loom.skills.get('review');

  assert.match(review.frontmatter.description, /adversarial multi-model/i);
  assert.doesNotMatch(review.frontmatter.description, /^>-$/);

  const catalog = createContextCatalog(loom);
  const artifact = catalog.find((item) => item.id === 'review');
  assert.match(artifact.body, /adversarial multi-model/i);
});

test('skill aliases resolve through the runtime without duplicating the catalog', () => {
  const loom = loadAgentPack('loom');

  assert.equal(loom.skillAliases.get('multi-model-review'), 'review');
  assert.equal(loom.skillAliases.get('exec-perspective'), 'exec');
  assert.equal(loom.skills.has('multi-model-review'), false);

  const tools = createPackTools(loom);
  const readSkill = tools.find((tool) => tool.name === 'read_skill');
  const result = readSkill.execute({ name: 'multi-model-review' });

  assert.equal(result.name, 'review');
  assert.match(result.body, /Multi-Model Review/i);
});

test('long skills are readable in explicit chunks instead of silently truncating', () => {
  const pack = loadAgentPack('lighthouse');
  const tools = createPackTools(pack);
  const readSkill = tools.find((tool) => tool.name === 'read_skill');

  const first = readSkill.execute({ name: 'past-releases-report', offset: 0, limit: 12000 });
  assert.equal(first.truncated, true);
  assert.equal(first.nextOffset, 12000);
  assert.ok(first.totalChars > 12000);
  assert.equal(first.body.length, 12000);

  const second = readSkill.execute({ name: 'past-releases-report', offset: first.nextOffset, limit: 12000 });
  assert.equal(second.truncated, false);
  assert.equal(second.nextOffset, null);
  assert.ok(second.body.length > 0);
  assert.equal(first.body + second.body, pack.skills.get('past-releases-report').body);
});

test('real Loom pack routes a React fix with builder rules and skills', () => {
  const pack = loadAgentPack('loom');
  const catalog = createContextCatalog(pack);
  const result = prepareExecution({
    message: 'Fix React hook in apps/delivery-ops/client/src/hooks/useRelease.js',
    catalog,
    changedFiles: ['apps/delivery-ops/client/src/hooks/useRelease.js'],
    tokenBudget: 30000,
  });

  assert.equal(result.status, 'ready');
  const ids = result.context.artifacts.map((artifact) => artifact.id);
  assert.equal(result.context.primaryPack, 'loom');
  assert.ok(ids.includes('loom'));
  assert.ok(ids.includes('minimal-architecture'));
  assert.ok(ids.includes('react-useeffect-infinite-loop-prevention'));
  assert.ok(ids.includes('plan'));
  assert.ok(ids.includes('frontend-dev'));
  assert.ok(!ids.includes('backend-dev'));
});

test('page context is discoverable by its name without manual routing metadata', () => {
  const pack = loadAgentPack('lighthouse');
  const result = prepareExecution({
    message: 'How do I use the admin page?',
    catalog: createContextCatalog(pack),
    allowedPacks: ['lighthouse'],
    tokenBudget: 40000,
  });

  assert.equal(result.status, 'ready');
  assert.ok(result.context.artifacts.some((artifact) => artifact.id === 'admin'));
});

test('clarification answers enrich the contract and only one question is asked per round', () => {
  const first = createGoalContract({ message: 'make it better' });
  assert.equal(first.status, 'needs_clarification');
  assert.equal(first.questions.length, 1);

  const answer = 'On the Admin page, make saved filters persist after refresh';
  const second = createGoalContract({
    message: 'make it better',
    answers: { [first.questions[0].id]: answer },
  });

  assert.equal(second.status, 'ready');
  assert.match(second.contract.goal, /Admin page/);
  assert.match(second.contract.outcome, /Admin page/);
  assert.ok(second.contract.scope.some((item) => /Admin page/.test(item)));
  assert.ok(
    second.contract.acceptanceCriteria.some((criterion) => /Admin page/.test(criterion.description))
  );
});

test('Loom bootstrap uses builder constitution instead of product release rules', () => {
  const pack = loadAgentPack('loom');
  const preparation = prepareExecutionFromPacks({
    message: 'Fix React hook in apps/delivery-ops/client/src/hooks/useRelease.js',
    packs: [pack],
    changedFiles: ['apps/delivery-ops/client/src/hooks/useRelease.js'],
  });
  assert.equal(preparation.status, 'ready');

  const prompt = buildBootstrapPrompt(pack, { productId: 'ndb' }, undefined, [], preparation.context);

  assert.match(prompt, /builder/i);
  assert.doesNotMatch(prompt, /Release health RAG is computed/);
});

test('TPM phase skills share one SOP while public IDs remain aliases', () => {
  const pack = loadAgentPack('lighthouse');
  const tools = createPackTools(pack);
  const readSkill = tools.find((tool) => tool.name === 'read_skill');

  assert.ok(pack.skills.has('tpm-phase-fetch'));
  for (const alias of ['tpm-execution', 'tpm-at-release', 'tpm-post-release', 'tpm-overall']) {
    assert.equal(pack.skills.has(alias), false);
    assert.equal(pack.skillAliases.get(alias), 'tpm-phase-fetch');
    const result = readSkill.execute({ name: alias });
    assert.equal(result.name, 'tpm-phase-fetch');
    assert.match(result.body, /lifecyclePhase/);
  }
});

test('multi-pack preparation routes a builder request to Loom', () => {
  const result = prepareExecutionFromPacks({
    message: 'Fix React hook in apps/delivery-ops/client/src/hooks/useRelease.js',
    packs: [loadAgentPack('lighthouse'), loadAgentPack('loom')],
    changedFiles: ['apps/delivery-ops/client/src/hooks/useRelease.js'],
    availableTests: ['apps/delivery-ops/client/src/hooks/useRelease.test.js'],
    tokenBudget: 30000,
  });

  assert.equal(result.status, 'ready');
  assert.equal(result.context.primaryPack, 'loom');
  const ids = result.context.artifacts.map((artifact) => artifact.id);
  assert.ok(ids.includes('frontend-dev'));
  assert.ok(ids.includes('react-useeffect-infinite-loop-prevention'));
  assert.ok(!ids.includes('team-exec-specialist'));
  assert.ok(result.verification.preCheckIn.length > 0);
});

test('runAgentTurn loads the prepared primary pack when no pack is passed', async () => {
  const execution = prepareExecutionFromPacks({
    message: 'Fix React hook in apps/delivery-ops/client/src/hooks/useRelease.js',
    packs: [loadAgentPack('lighthouse'), loadAgentPack('loom')],
    changedFiles: ['apps/delivery-ops/client/src/hooks/useRelease.js'],
  });
  assert.equal(execution.status, 'ready');
  assert.equal(execution.context.primaryPack, 'loom');

  let systemPrompt = '';
  const result = await runAgentTurn({
    message: 'Fix React hook in apps/delivery-ops/client/src/hooks/useRelease.js',
    session: { productId: 'ndb' },
    execution,
    completeChat: async (messages) => {
      systemPrompt = messages[0].content;
      return { content: 'Done', toolCalls: [], finishReason: 'stop' };
    },
  });

  assert.equal(result.reply, 'Done');
  assert.match(systemPrompt, /pack: loom/);
  assert.match(systemPrompt, /builder/i);
  assert.match(systemPrompt, /GOAL CONTRACT/);
  assert.match(systemPrompt, /react-useeffect-infinite-loop-prevention/);
});

test('AGENT_PACK_ROOT overrides the prepared primary pack', async () => {
  const execution = prepareExecutionFromPacks({
    message: 'Assess NDB-2.12 release gate health',
    productId: 'ndb',
    packs: [loadAgentPack('lighthouse'), loadAgentPack('loom')],
  });
  assert.equal(execution.status, 'ready');
  assert.equal(execution.context.primaryPack, 'lighthouse');

  const previous = process.env.AGENT_PACK_ROOT;
  process.env.AGENT_PACK_ROOT = 'loom';
  try {
    let systemPrompt = '';
    await runAgentTurn({
      message: 'Assess NDB-2.12 release gate health',
      session: { productId: 'ndb' },
      execution,
      completeChat: async (messages) => {
        systemPrompt = messages[0].content;
        return { content: 'Done', toolCalls: [], finishReason: 'stop' };
      },
    });
    assert.match(systemPrompt, /pack: loom/);
  } finally {
    if (previous === undefined) delete process.env.AGENT_PACK_ROOT;
    else process.env.AGENT_PACK_ROOT = previous;
  }
});

test('single-pack catalog falls back to its available tenancy', () => {
  const pack = loadAgentPack('loom');
  const result = prepareExecution({
    message: 'Assess NDB-2.12 release gate health',
    productId: 'ndb',
    catalog: createContextCatalog(pack),
  });

  assert.equal(result.status, 'ready');
  assert.equal(result.context.primaryPack, 'loom');
  assert.ok(result.context.artifacts.length > 0);
});

test('catalog uses a routing summary for large skill bodies', () => {
  const pack = loadAgentPack('lighthouse');
  const artifact = createContextCatalog(pack).find((item) => item.id === 'csv-to-binpacking');

  assert.ok(artifact);
  assert.ok(artifact.body.length <= 1000, `skill routing body is ${artifact.body.length} chars`);
  assert.match(artifact.body, /read_skill/);
});

test('csv-to-binpacking is registered and can be read without silent loss', () => {
  const pack = loadAgentPack('lighthouse');
  assert.ok(pack.skills.has('csv-to-binpacking'));

  const tools = createPackTools(pack);
  const readSkill = tools.find((tool) => tool.name === 'read_skill');
  const first = readSkill.execute({ name: 'csv-to-binpacking' });

  assert.equal(first.name, 'csv-to-binpacking');
  assert.equal(first.truncated, true);
  assert.ok(first.totalChars > 20000);
  assert.ok(first.nextOffset > 0);
});

test('catalog includes only canonical skill IDs while retaining aliases separately', () => {
  const loom = loadAgentPack('loom');
  const catalog = createContextCatalog(loom);
  const ids = catalog.map((artifact) => artifact.id);

  assert.ok(ids.includes('review'));
  assert.ok(!ids.includes('multi-model-review'));
});

test('weave chat-blind-routing: oncall,kpi,cfdcfi,boomerang,component keywords route to correct agent/skill', async () => {
  const pack = loadAgentPack('lighthouse');
  const catalog = createContextCatalog(pack);
  // Spec: loadAgentPack('lighthouse') + prepareExecution({query:"MTTR for 2Q"}) → routing.identities['tpm-specialist']
  const manifest = pack.manifest;
  assert.ok(manifest.routing.identities['tpm-specialist'], 'manifest should have tpm-specialist routing');
  for (const kw of ['oncall', 'kpi', 'cfdcfi', 'boomerang', 'component']) {
    const tpmKeywords = manifest.routing.identities['tpm-specialist'].keywords || [];
    const aiKeywords = manifest.routing.identities['ai-summary-specialist'].keywords || [];
    const skillKeywords = manifest.routing.skills['kpi-pulse-analytics'].keywords || [];
    const inIdentity = tpmKeywords.includes(kw) || aiKeywords.includes(kw);
    const inSkill = skillKeywords.includes(kw);
    assert.ok(inIdentity || inSkill, `keyword ${kw} should be in tpm/ai-summary identity or kpi-pulse-analytics skill routing`);
  }
  // Live routing: MTTR for 2Q with productId should select tpm-specialist or kpi-pulse-analytics
  const result = prepareExecution({
    message: 'MTTR for 2Q',
    catalog,
    productId: 'ndb',
    tokenBudget: 30000,
  });
  assert.equal(result.status, 'ready', `MTTR for 2Q should be ready, got ${JSON.stringify(result)}`);
  const ids = result.context.artifacts.map(a => a.id);
  assert.ok(ids.includes('tpm-specialist') || ids.includes('kpi-pulse-analytics'),
    `MTTR for 2Q should route to tpm-specialist or kpi-pulse-analytics, got ${ids.slice(0, 10).join(', ')}`);
  // Verify each keyword variant routes
  for (const q of ['show oncall MTTR for 2Q', 'kpi throughput for 2Q', 'cfdcfi boomerang rate', 'component health breakdown']) {
    const r = prepareExecution({ message: q, catalog, productId: 'ndb', tokenBudget: 30000 });
    assert.equal(r.status, 'ready', `${q} should be ready`);
    const qIds = r.context.artifacts.map(a => a.id);
    assert.ok(qIds.includes('kpi-pulse-analytics') || qIds.includes('tpm-specialist'),
      `${q} should route to kpi-pulse-analytics/tpm-specialist`);
  }
});

// ---------------------------------------------------------------------------
// Phase 0: yaml frontmatter parser + Record<string, unknown> + shared/skills
// ---------------------------------------------------------------------------
test('parseFrontmatter handles nested metadata: block', async () => {
  const { parseFrontmatter } = await import('../dist/agentPack/index.js');
  const raw = `---
name: test-skill
description: Test desc
metadata:
  pack: lighthouse
  freedom: low
  context:
    - context/domain/release-gates.md
    - context/domain/jira-workflows-and-resolutions.md
audience: tpm
---

Body
`;
  const { frontmatter, body } = parseFrontmatter(raw);
  assert.equal(frontmatter.name, 'test-skill');
  assert.equal(frontmatter.description, 'Test desc');
  const meta = frontmatter.metadata;
  assert.ok(meta && typeof meta === 'object', 'metadata should be object');
  assert.equal(meta.pack, 'lighthouse');
  assert.equal(meta.freedom, 'low');
  assert.deepEqual(meta.context, ['context/domain/release-gates.md', 'context/domain/jira-workflows-and-resolutions.md']);
  assert.equal(body.trim(), 'Body');
});

test('parseFrontmatter handles audience as CSV string and YAML array', async () => {
  const { parseFrontmatter } = await import('../dist/agentPack/index.js');
  const csvRaw = `---
name: s1
description: Desc
audience: tpm, portfolio_mgr, rm
---

Body
`;
  const arrRaw = `---
name: s1
description: Desc
audience: [tpm, portfolio_mgr, rm]
---

Body
`;
  const { frontmatter: fmCsv } = parseFrontmatter(csvRaw);
  assert.equal(fmCsv.audience, 'tpm, portfolio_mgr, rm');
  const { frontmatter: fmArr } = parseFrontmatter(arrRaw);
  assert.deepEqual(fmArr.audience, ['tpm', 'portfolio_mgr', 'rm']);
});

test('parseFrontmatter handles decisions as YAML array', async () => {
  const { parseFrontmatter } = await import('../dist/agentPack/index.js');
  const raw = `---
name: s1
description: Desc
decisions: [D1, D3, D10]
---

Body
`;
  const { frontmatter } = parseFrontmatter(raw);
  assert.deepEqual(frontmatter.decisions, ['D1', 'D3', 'D10']);
});

test('parseFrontmatter handles description as >- folded scalar and plain scalar', async () => {
  const { parseFrontmatter } = await import('../dist/agentPack/index.js');
  const folded = `---
name: kpi-pulse-analytics
description: >-
  Add or wire the reusable KPI Pulse band (last 2 Nutanix Qs,
  created vs resolved with line/grouped-bars + cumulative/point-in-time toggles)
whenToUse: test
---

Body
`;
  const { frontmatter: fmFolded } = parseFrontmatter(folded);
  assert.ok(typeof fmFolded.description === 'string' && fmFolded.description.includes('KPI Pulse'), 'folded description');
  assert.ok(!String(fmFolded.description).includes('>-'), 'folded marker not in value');
  const plain = `---
name: tpm-schedule
description: Manage TPM schedule CRUD, cron execution, and SchedulePage.
audience: tpm
---

Body
`;
  const { frontmatter: fmPlain } = parseFrontmatter(plain);
  assert.equal(fmPlain.description, 'Manage TPM schedule CRUD, cron execution, and SchedulePage.');
});

test('frontmatterString coerces string | string[] | object to string', async () => {
  const { frontmatterString } = await import('../dist/agentPack/index.js');
  assert.equal(frontmatterString({ description: 'hello' }, 'description'), 'hello');
  assert.equal(frontmatterString({ audience: ['tpm', 'rm'] }, 'audience'), 'tpm, rm');
  assert.equal(frontmatterString({}, 'missing'), '');
  assert.equal(frontmatterString({ decisions: ['D1'] }, 'decisions'), 'D1');
});

function writeTempPack() {
  const tmp = mkdtempSync(join(os.tmpdir(), 'agent-pack-'));
  const packDir = join(tmp, 'agent-pack', 'lighthouse');
  const sharedSkillDir = join(tmp, 'agent-pack', 'shared', 'skills', 'probe-shared');
  mkdirSync(join(packDir, 'identity'), { recursive: true });
  mkdirSync(join(sharedSkillDir, 'reference'), { recursive: true });
  writeFileSync(join(packDir, 'identity', 'orchestrator.md'), '---\nname: orchestrator\n---\n\nOrchestrator\n');
  writeFileSync(join(packDir, 'memory.schema.json'), '{}');
  writeFileSync(join(sharedSkillDir, 'SKILL.md'), `---
name: probe-shared
description: Probe skill for loader tests. Use when testing shared skill resolution.
metadata:
  pack: shared
  context:
    - context/domain/release-gates.md
---

Probe body
`);
  writeFileSync(join(sharedSkillDir, 'reference', 'CONTRACT.md'), 'contract '.repeat(100));
  writeFileSync(join(tmp, 'agent-pack', 'shared', 'outside.md'), 'outside the skill folder');
  symlinkSync(join(tmp, 'agent-pack', 'shared', 'outside.md'), join(sharedSkillDir, 'reference', 'escape.md'));
  writeFileSync(join(packDir, 'manifest.json'), JSON.stringify({
    name: 'lighthouse',
    orchestrator: 'orchestrator',
    identities: [{ name: 'orchestrator', role: 'orchestrator', path: 'identity/orchestrator.md' }],
    skills: [{
      name: 'probe-shared',
      capabilityType: 'deterministic',
      toolClass: 'read',
      owner: 'orchestrator',
      path: '../shared/skills/probe-shared/SKILL.md',
    }],
    workflows: [],
    constitutionalRules: [],
    memorySchema: 'memory.schema.json',
  }));
  return { tmp, packDir };
}

test('loader resolves ../shared/skills/ manifest paths and metadata.context', () => {
  const { tmp, packDir } = writeTempPack();
  try {
    const pack = loadAgentPack(packDir);
    const skill = pack.skills.get('probe-shared');
    assert.ok(skill, 'loader should resolve ../shared/skills/ path');
    assert.equal(skill.body.trim(), 'Probe body');
    assert.equal(skill.frontmatter.name, 'probe-shared');
    assert.deepEqual(skill.contextPaths, ['context/domain/release-gates.md']);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('loader names the file when frontmatter is not valid YAML', () => {
  const { tmp, packDir } = writeTempPack();
  try {
    const skillPath = join(tmp, 'agent-pack', 'shared', 'skills', 'probe-shared', 'SKILL.md');
    writeFileSync(skillPath, '---\nname: probe-shared\ndescription: [unclosed\n---\n\nBody\n');
    assert.throws(() => loadAgentPack(packDir), /Invalid frontmatter in .*probe-shared\/SKILL\.md/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('read_skill_file reads in chunks and stays inside the skill folder', () => {
  const { tmp, packDir } = writeTempPack();
  try {
    const readSkillFile = createPackTools(loadAgentPack(packDir)).find((t) => t.name === 'read_skill_file');
    assert.ok(readSkillFile, 'read_skill_file tool should exist');

    const first = readSkillFile.execute({ name: 'probe-shared', path: 'reference/CONTRACT.md', limit: 500 });
    assert.equal(first.totalChars, 900);
    assert.equal(first.body.length, 500);
    assert.equal(first.nextOffset, 500);
    const rest = readSkillFile.execute({ name: 'probe-shared', path: 'reference/CONTRACT.md', offset: first.nextOffset });
    assert.equal(first.body + rest.body, 'contract '.repeat(100));
    assert.equal(rest.nextOffset, null);

    for (const path of ['../outside.md', 'reference/../../outside.md', '/etc/passwd', 'reference/escape.md', 'reference', 'missing.md']) {
      const result = readSkillFile.execute({ name: 'probe-shared', path });
      assert.ok(result.error, `${path} should be rejected`);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
