import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';

const { loadAgentPack, loadSkillContext } = await import('../dist/agentPack/index.js');
const { createContextCatalog, prepareExecution, routeContext, buildBootstrapPrompt } = await import(
  '../dist/agentRuntime/index.js'
);

const GATES_BODY = 'Gate semantics: CC before CG before PG.';
const EXTRA_BODY = 'Unregistered pack context the skill needs.';

function writeTempPack({ skillContext, manifestContext } = {}) {
  const tmp = mkdtempSync(join(os.tmpdir(), 'agent-pack-preload-'));
  const packDir = join(tmp, 'agent-pack', 'lighthouse');
  const skillDir = join(tmp, 'agent-pack', 'shared', 'skills', 'gate-probe');
  mkdirSync(join(packDir, 'identity'), { recursive: true });
  mkdirSync(join(packDir, 'context', 'domain'), { recursive: true });
  mkdirSync(skillDir, { recursive: true });
  writeFileSync(join(packDir, 'identity', 'orchestrator.md'), '---\nname: orchestrator\n---\n\nOrchestrator\n');
  writeFileSync(join(packDir, 'memory.schema.json'), '{}');
  writeFileSync(join(packDir, 'context', 'domain', 'release-gates.md'), `---\nname: release-gates\n---\n\n${GATES_BODY}\n`);
  writeFileSync(join(packDir, 'context', 'domain', 'extra.md'), `${EXTRA_BODY}\n`);
  const contextYaml = skillContext ? `  context:\n${skillContext.map((p) => `    - ${p}`).join('\n')}\n` : '';
  writeFileSync(join(skillDir, 'SKILL.md'), `---
name: gate-probe
description: Probe gate skill. Use when checking gate probe behaviour.
metadata:
  pack: shared
${contextYaml}---

Probe body
`);
  writeFileSync(join(packDir, 'manifest.json'), JSON.stringify({
    name: 'lighthouse',
    orchestrator: 'orchestrator',
    identities: [{ name: 'orchestrator', role: 'orchestrator', path: 'identity/orchestrator.md' }],
    skills: [{
      name: 'gate-probe',
      capabilityType: 'deterministic',
      toolClass: 'read',
      owner: 'orchestrator',
      path: '../shared/skills/gate-probe/SKILL.md',
      ...(manifestContext ? { context: manifestContext } : {}),
    }],
    workflows: [],
    constitutionalRules: [],
    memorySchema: 'memory.schema.json',
    context: [{ name: 'release-gates', path: 'context/domain/release-gates.md', kind: 'domain' }],
    routing: {
      skills: { 'gate-probe': { intents: ['answer'], keywords: ['probe'] } },
      context: { 'release-gates': { keywords: ['gate'] } },
    },
  }));
  return { tmp, packDir };
}

function prepare(pack, message, tokenBudget) {
  const result = prepareExecution({
    message,
    productId: 'ndb',
    catalog: createContextCatalog(pack),
    allowedPacks: ['lighthouse'],
    ...(tokenBudget ? { tokenBudget } : {}),
  });
  assert.equal(result.status, 'ready', JSON.stringify(result.questions));
  return result.context;
}

test('loadSkillContext resolves contextPaths from the pack root and reports missing files', () => {
  const { tmp, packDir } = writeTempPack({
    skillContext: ['context/domain/release-gates.md', 'context/domain/missing.md', 'context/domain'],
  });
  try {
    const pack = loadAgentPack(packDir);
    const { docs, missing } = loadSkillContext(pack, pack.skills.get('gate-probe'));
    assert.deepEqual(docs.map((doc) => doc.relativePath), ['context/domain/release-gates.md']);
    assert.match(docs[0].body, /Gate semantics/);
    assert.deepEqual(missing.map((item) => item.relativePath), ['context/domain/missing.md', 'context/domain']);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('selecting a skill pre-loads its metadata.context and records why', () => {
  const { tmp, packDir } = writeTempPack({
    skillContext: ['context/domain/release-gates.md', 'context/domain/extra.md'],
  });
  try {
    const pack = loadAgentPack(packDir);
    const context = prepare(pack, 'Explain the probe status for NDB-2.12');
    const ids = context.artifacts.map((artifact) => artifact.id);

    assert.ok(ids.includes('gate-probe'));
    // Registered doc keeps its manifest name; unregistered doc uses its pack-relative path.
    assert.ok(ids.includes('release-gates'));
    assert.ok(ids.includes('context/domain/extra.md'));
    assert.equal(ids.indexOf('release-gates'), ids.indexOf('gate-probe') + 1);
    assert.match(context.reasons['release-gates'], /metadata\.context of skill gate-probe/);
    assert.match(context.reasons['context/domain/extra.md'], /metadata\.context of skill gate-probe/);
    assert.ok(!context.omitted.some((item) => item.id === 'release-gates'), 'pre-loaded doc is not also omitted');
    const extra = context.artifacts.find((artifact) => artifact.id === 'context/domain/extra.md');
    assert.equal(extra.kind, 'context');
    assert.match(extra.path, /context\/domain\/extra\.md$/);

    const prompt = buildBootstrapPrompt(pack, { productId: 'ndb' }, undefined, [], context);
    assert.ok(prompt.includes(GATES_BODY));
    assert.ok(prompt.includes(EXTRA_BODY));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('pre-load de-duplicates against context the router already selected', () => {
  const { tmp, packDir } = writeTempPack({ skillContext: ['context/domain/release-gates.md'] });
  try {
    const pack = loadAgentPack(packDir);
    const context = prepare(pack, 'Explain the probe gate status for NDB-2.12');
    const gates = context.artifacts.filter((artifact) => artifact.path?.endsWith('release-gates.md'));

    assert.equal(gates.length, 1);
    assert.match(context.reasons['release-gates'], /keywords=gate/);
    assert.match(context.reasons['release-gates'], /metadata\.context of skill gate-probe/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('manifest skill context is pre-loaded when frontmatter declares none', () => {
  const { tmp, packDir } = writeTempPack({ manifestContext: ['context/domain/extra.md'] });
  try {
    const context = prepare(loadAgentPack(packDir), 'Explain the probe status for NDB-2.12');
    assert.ok(context.artifacts.some((artifact) => artifact.id === 'context/domain/extra.md'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('missing pre-load paths are reported as omissions without failing the turn', () => {
  const { tmp, packDir } = writeTempPack({ skillContext: ['context/domain/missing.md'] });
  try {
    const context = prepare(loadAgentPack(packDir), 'Explain the probe status for NDB-2.12');
    assert.ok(context.artifacts.some((artifact) => artifact.id === 'gate-probe'));
    const note = context.omitted.find((item) => item.id === 'context/domain/missing.md');
    assert.ok(note, 'missing path should be recorded');
    assert.match(note.reason, /gate-probe: file not found/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('pre-load is not applied when the skill is not selected', () => {
  const { tmp, packDir } = writeTempPack({ skillContext: ['context/domain/extra.md'] });
  try {
    const context = prepare(loadAgentPack(packDir), 'Summarize release NDB-2.12 health');
    const ids = context.artifacts.map((artifact) => artifact.id);
    assert.ok(!ids.includes('gate-probe'));
    assert.ok(!ids.includes('context/domain/extra.md'));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('pre-load respects the token budget', () => {
  const contract = {
    goal: 'probe',
    outcome: 'probe',
    intent: 'answer',
    audience: 'tpm',
    scope: [],
    nonGoals: [],
    constraints: [],
    acceptanceCriteria: [],
    risk: 'low',
    mutating: false,
    testFirst: false,
  };
  const selection = routeContext({
    contract,
    tokenBudget: 300,
    catalog: [
      {
        id: 'probe-skill',
        kind: 'skill',
        pack: 'lighthouse',
        keywords: ['probe'],
        estimatedTokens: 100,
        path: '/p/skill/SKILL.md',
        preload: [
          { id: 'small', kind: 'context', pack: 'lighthouse', estimatedTokens: 150, path: '/p/small.md' },
          { id: 'large', kind: 'context', pack: 'lighthouse', estimatedTokens: 500, path: '/p/large.md' },
        ],
      },
    ],
  });

  assert.deepEqual(selection.artifacts.map((artifact) => artifact.id), ['probe-skill', 'small']);
  assert.equal(selection.estimatedTokens, 250);
  assert.match(selection.omitted.find((item) => item.id === 'large').reason, /token budget/);
});
