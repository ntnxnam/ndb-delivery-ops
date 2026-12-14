# Weave Plan — Intent Control Plane + Context Cleanup

Status: ready-for-review — implementation and focused verification complete
Date: 2026-12-11
Sponsor: Portfolio Manager (non-developer)
Orchestrator: Loom
Branch: `weave/agent-context-intent-cleanup`
Base: `origin/main`

## Plain-English outcome

A user types a request into any harness. The system asks only the questions
needed to remove material ambiguity, writes an outcome/constraint/acceptance
contract, loads only the context needed for that request, updates or selects
relevant tests first, executes through the right agent, and runs focused smoke
checks before check-in plus system/regression checks before production.

The sponsor supplies outcomes and constraints. Helpers and the orchestrator own
code-level decisions, execution, review, and evidence.

## The “something” to build

A **shared execution control plane**, not another user-facing chatbot and not a
harness-specific prompt:

```text
Chat in Cursor / OpenCode / Claude / web / future host
        ↓
Intake Orchestrator — asks material clarifying questions
        ↓
Goal Contract — outcome, scope, non-goals, constraints, acceptance criteria
        ↓
Context Router — Loom vs Lighthouse; minimal rules/context/skills/tools + budget
        ↓
Verification Planner — TDD tests → pre-check-in smoke → pre-production gates
        ↓
Loom or Lighthouse execution orchestrator + bounded helper agents
        ↓
Independent review / QA / Exec evidence → plain-English handoff
```

`prepareExecution()` is the first public entry point. Hosts ask its questions,
then call again with answers. When ready, it returns the contract, selected
context, and verification plan. `runAgentTurn()` can execute with that prepared
context and restrict pack tools to the selected skills/specialists.

## Goal Contract

GOAL: Build the harness-independent intake/context/verification control plane,
then use it to reorganize rules, skills, and context by intent without losing
knowledge or changing product behavior.

SCOPE: `shared/src/agentRuntime/controlPlane/`, `shared/src/agentRuntime/`,
`shared/src/agentPack/`, `shared/tests/`, `agent-pack/`, `apps/delivery-ops/server/services/chatService.js`,
`AGENTS.md`, `docs/ai-audit/LEARNINGS.md`, and this plan. No application UI or
JIRA mutation.

DONE WHEN:

1. `prepareExecution()` returns clarifying questions for ambiguous requests and
   a complete Goal Contract for clear requests; context and verification are
   selected from that contract.
   → KPI: `control.intake-contract` / evidence: `agentControlPlane.test.mjs`.
2. `runAgentTurn()` executes with selected context, not the full pack, and
   `createPackTools()` restricts skill/specialist reads to that selection.
   → KPI: `control.context-enforced` / evidence: routed runtime test.
3. The catalog is built from real pack manifests with explicit routing metadata;
   default loading no longer silently uses the deprecated umbrella catalog.
   → KPI: `control.real-pack-routing` / evidence: real-pack test + loader test.
4. Web chat uses the same intake/router, returns clarifying questions when
   needed, and passes prepared context to the runtime.
   → KPI: `control.host-adapter` / evidence: chatService test.
5. Test-first verification is the default: focused smoke before check-in, and
   system/regression gates before production. Test selection is driven by the
   contract and changed files, not by running everything blindly.
   → KPI: `qa.context-aware-tests` / evidence: verification planner tests.
6. The `program-management-pov` pilot proves one coherent product intent can
   move out of always-on rules without becoming harder to discover.
   → KPI: `impact.intent-pilot` / evidence: real-pack routing test.
7. Lighthouse `alwaysApply` content is at most 20,000 bytes (from 60,327), and
   `weave.mdc` is at most 20,000 bytes (from 71,689) after its separate slice.
   → KPI: `dev.context-budget` / evidence: byte-count command.
8. Registry, skill, compile, smoke, and documentation checks pass; the learning
   is recorded in `docs/ai-audit/LEARNINGS.md`.
   → KPI: `qa.acceptance` / evidence: command output.

## Non-goals

- Do not build a second user-facing chatbot or a harness-specific router.
- Do not delete knowledge merely because it is long.
- Do not create one file per heading or optimize for a smaller file count.
- Do not merge unrelated intents or rename public skill IDs without aliases.
- Do not change application UI, JIRA data, release data, credentials, or env.
- Do not run the entire test suite for every small edit; select by impact, then
  broaden before production.

## Do / Don't guardrails

DO:

- Start with intent → consumer → trigger → owner → loading mode.
- Write failing tests before implementation; capture red → green evidence.
- Keep coherent content together; split only when intents have different uses.
- Prefer existing files and skills over new abstractions.
- Ask the sponsor only material product questions, with a recommendation.
- Keep each execution slice reversible and verify before expanding.

DON'T:

- Don't use file size as the only reason to split or merge.
- Don't put product-domain knowledge in Loom or builder procedure in Lighthouse.
- Don't duplicate shared invariants under pack-specific names.
- Don't leave `alwaysApply: true` without a written global justification.
- Don't silently drop content when moving it; prove its destination.
- Don't use destructive git commands or claim unrun checks passed.

## Test and release policy

### Before implementation

- Create or update the smallest relevant test first.
- Run it and confirm it fails for the expected reason.
- Record the red result, implement, then capture green.

### Before every check-in

- Run only tests mapped to the changed files and contract.
- Use `runVerificationPlan(plan, { stage: 'pre-check-in' })`; `ok: false` or `missingTestTarget` blocks check-in.
- Run the relevant syntax/type/lint smoke.
- For agent-pack changes, run manifest/path smoke.
- For docs, run link/docs verification.
- Do not check in with a red focused test.

### Before production or merge

- Run `runVerificationPlan(plan, { stage: 'pre-production' })`; `ok: false` blocks merge/production.
- Run affected workspace regression suites and production builds.
- For agent runtime/pack changes: shared build, runtime smoke, skill contracts.
- For high-risk or deployment work: `npm run check` and cross-harness smoke.
- Record what ran, what passed, and anything not verified live.

## Agent roles

1. **Intake Orchestrator:** clarifies the ask and produces the Goal Contract.
2. **Intent Mappers:** classify rules and skills read-only.
3. **Runtime Scout:** maps loader, harness, tests, and compatibility.
4. **Developers:** implement bounded, test-first slices.
5. **Code Reviewer:** checks intent fit, content preservation, and stale refs.
6. **QA:** runs focused smoke first, then system/regression gates.
7. **Exec Reviewer:** confirms a non-developer can understand the outcome and
   that the operating model is simpler, not merely rearranged.

## Execution sequence

### Phase 0 — Walking skeleton (complete)

- Added `controlPlane/` types, intake, context router, verification planner,
  catalog builder, and `prepareExecution()`.
- Extended `buildBootstrapPrompt`, `runAgentTurn`, and pack tools to enforce
  selected context.
- Added routing metadata to the Lighthouse and Loom manifests.
- Added canonical loader/alias resolution, thin umbrella redirect, chunked
  skill reads, CSV registration, and real-pack routing tests.
- Moved `program-management-pov` to routed context; shared invariants now have
  one canonical source; `weave.mdc` is 12,447 bytes and Lighthouse always-on
  rules are 16,444 bytes.
- `npm run test:control-plane`: **56 tests passing**, including real-pack
  routing, loader, alias, chunking, and control-plane behavior.

### Phase 1 — Make the control plane the default path (complete)

1. Default pack discovery now resolves canonical Lighthouse; the deprecated
   umbrella is a thin `extends` pointer.
2. `createContextCatalog()` and `prepareExecution()` are the host entry points.
3. `chatService` returns clarifying questions before expensive execution and
   passes prepared context to `runAgentTurn()`.
4. Loader, alias, chunking, real-pack, and chatService tests are green.

### Phase 2 — Complete intent maps

- Rules map: complete; 41 rules classified.
- Skills map: complete; 33 skills classified.
- Runtime map: in progress.
- Convert maps into an executable migration checklist with destinations.

### Phase 3 — Pilot one coherent product intent

Use `program-management-pov.mdc`:

- Keep portfolio patterns, capacity math, RAG elevation, calibration, and
  staleness together.
- If multiple skills use it, move it as one Lighthouse context document.
- If only one skill uses it, fold it into that skill.
- Remove duplicated output-formatting advice already owned by executive skills.
- Remove constitutional/always-on loading and update references.
- Prove real-pack routing still selects it for portfolio/release-health asks.

### Phase 4 — Thin vertical slices

1. Lighthouse product context and output policies.
2. Shared rule deduplication.
3. Loom trigger-loading and clarification merge.
4. Registry/default-loader correction and skill read contract.
5. `weave.mdc` split, after its references are mapped.
6. Stale names, paths, tests, and AGENTS routing.

### Phase 5 — Review and acceptance

- Code Review checks content preservation and intent fit.
- QA runs context-selected smoke first, then system/regression gates.
- Exec review uses a plain-English before/after summary.
- Hand back the branch and evidence; merge only after explicit approval.

## Reusable prompt for helper agents

```text
You are the <ROLE> for the intent control-plane and context cleanup in
/Users/namratha.singh/.local/share/opencode/worktree/045cc4/agent-context-intent-cleanup.

GOAL
Build a harness-independent intake/context/verification control plane and use it
to organize agent guidance by intent. Loom owns builder practice, Lighthouse owns
product reasoning and output policy, and shared invariants have one canonical
source. Preserve useful knowledge and product behavior.

YOUR TASK
<ONE BOUNDED TASK WITH FILES OR QUESTION>.

DO
- Read actual files and consumers before recommending or changing anything.
- State intent, consumer, trigger, owner, and loading mode.
- For implementation, write the focused test first and capture red → green.
- Keep coherent content together; split only when intents have different uses.
- Preserve every retained section and name its destination.
- Run only relevant smoke checks for your slice; report exact evidence.

DON'T
- Don't delete or rewrite solely because a file is large.
- Don't create one file per heading or add a new framework without need.
- Don't rename public skill IDs without a compatibility path.
- Don't edit secrets, env files, application UI, or unrelated user work.
- Don't use destructive git commands or claim unrun checks passed.
- Don't ask the sponsor to make code-level decisions or coordinate helpers.

GUARDRAILS
- No JIRA/Confluence/email mutations.
- No merge to main without explicit sponsor approval.
- No broad edits outside your assigned slice.
- If evidence is ambiguous, return the ambiguity and a safe recommendation.

ACCEPTANCE CRITERIA
- Every recommendation has intent + consumer + destination + evidence.
- Tests fail before implementation and pass afterward.
- No content is orphaned and no stale path is introduced.
- Focused smoke passes; broader gates are listed for pre-production.
- Output ends with: DONE / BLOCKED / NEEDS DECISION, plus evidence.

RETURN FORMAT
1. Intent and scope inspected
2. Findings or changes
3. Test-first evidence
4. Content-preservation map
5. Validation evidence
6. Risks or decisions needed
7. DONE / BLOCKED / NEEDS DECISION
```

## Verification evidence (2026-12-11)

- `npm run test:control-plane`: 56 tests PASS (intake, clarification enrichment,
  context routing, aliases, real-pack routing, verification runner, Goal KPI card).
- Server: 154 tests PASS across skill contract/functional, chat control-plane,
  and HITL suites.
- Client clarification utility: 6 tests PASS (answer mapping, explicit retry,
  response/draft handling).
- `smoke:agent-pack`, `smoke:skills` (30 canonical skills), and
  `smoke:agent-runtime`: PASS.
- `check:compile`, `check:prompt-sync`, `check:smoke-harness`,
  `check:rendered-output`, `check:d26`, `check:no-localhost`,
  `check:product-agnostic`, `check:mcp`, and docs-hygiene: PASS.
- `check:api-data`: NOT RUN — requires a live server on 8001.
- Lighthouse `alwaysApply`: 16,444 bytes (target ≤20,000).
- `weave.mdc`: 12,447 bytes (target ≤20,000).

## Starting point

The control plane is the default runtime path, the real-pack/chat integration is
green, clarification answers enrich the contract, verification has an executable
runner, and the `program-management-pov` pilot is complete. Remaining slices:
finish stale-path cleanup, decide the TPM phase-merge compatibility path, and
run final system/regression gates. Do not begin mass deletion; every move must
preserve its destination and routing evidence.
