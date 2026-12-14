---
name: plan
description: Natural-language Plan Mode — free-form goal → Goal KPI Card without /weave ceremony (A1)
aliases: [plan-mode, natural-language-plan]
---

# Plan — Natural-Language Plan Mode (A1)

Invoked automatically when Loom detects natural-language goal intent, or explicitly via `plan` / `plan-mode` skill. No `/weave` syntax required. This skill owns the **Discuss → Plan** phase before the `weave.mdc` pipeline.

> **See also:** `agent-pack/loom/context/plan-mode.md` (detection + extraction contract), `agent-pack/loom/context/goal-kpi-card.md` (authoritative card shape), `agent-pack/loom/rules/semantic-ambiguity.mdc` (when to ask), `agent-pack/loom/rules/one-shot.mdc` (ask once)

## When to use this skill

- User says "improve the email preview" / "fix the header" / "harden the send path" / "clean up worktrees" — any goal-like natural language, not just `/weave <slug>`.
- User says "plan:" prefix or "help me plan" — explicit trigger, same path.
- Loom's `loom.md` orchestrator auto-invokes this skill on any non-trivial ask before spinning `weave` orchestrator.

This skill does **not** execute Dev/Merge — it produces the Goal KPI Card and hands off to `weave.mdc` (stage pipeline). Direct `weave` invocation (with explicit card) skips this skill and proceeds to pipeline — both paths are valid.

## Steps (A1)

### 1. Detect natural-language goal intent (no hard prefix)

Scan the user's latest message(s) for:

- Goal verbs: add, fix, improve, harden, ship, clean, update, move, make, handle, support, etc.
- Goal nouns mapping to known surfaces: email / page / preview / header / KPI / docs / worktree / gate date / release / bundle / etc.
- Even without "plan" or "weave" keyword — intent alone triggers this skill.

If intent is low-confidence (no clear verb+noun, e.g. "looks odd"), delegate to `semantic-ambiguity.mdc` check: is terminology materially ambiguous? If yes, ask one A/B/C/D question then proceed per `one-shot.mdc`. Do not invent field IDs.

### 2. Extract sponsor outcome, GOAL / SCOPE / DONE WHEN (reuse existing knowledge)

Use `plan-mode.md` §2 contract — extract:

```
GOAL: <one sentence in user's words — what "done" means>
SCOPE: <base → worktree dir | files: X, Y, Z | product: ndb|prism-infra|ncn via teamBoardConfig.json + productService D1>
NON-GOALS: <what must not change>
GUARDRAILS: <data/security/mutation/compatibility/rollback constraints>
DONE WHEN (2–5 measurable outcomes, each → KPI + evidence):
  - [ ] <outcome> → KPI: <stage.kpi-id> / evidence: <file:line or command>
HELPER PROMPTS: <role → bounded task + do/don't + acceptance evidence>
HANDOFF: <plain-English outcome + evidence + remaining risk>
```

The sponsor is not assumed to be a developer. Do not ask the sponsor to choose
files, architecture, libraries, or commands. Helpers investigate those decisions;
Loom selects the implementation within the approved scope. Ask one material
product question per round, with a recommended option and plain-English
trade-offs. Feed the answer back through `prepareExecution({ answers })`; the
next contract must reflect it in scope, constraints, and acceptance criteria.

Reuse — do not invent:

- DECISIONS.md D1/D3/D34/D40, audience.md, jiraFieldsConfig.json + productService.getCustomFields() (gate dates cf11067/35863/35864 per-issue Q1 B), teamBoardConfig.json, domain briefs.
- LEARNINGS.md + handover §Feedback (verbatim corrections) — prevents repeat.
- Layer ownership (loom.md) for SCOPE file selection: Connectors L1 → connector-dev, Domain L2 / Services L3 → backend-dev, API+MCP L4 → backend-dev, UI+AI L5 → frontend-dev.

Derive slug: kebab-case ≤40 chars from goal noun (e.g. "improve email preview" → `weave-improve-email-preview`). Branch: `weave/<slug>` (or `feat/<slug>` if feature).

### 3. Base selection + worktree creation (weave.mdc §0.2.1)

Follow `weave.mdc` Stage 0 rules:

- If git status dirty on current branch → STOP, ask weave.mdc §0.2.1 disambiguation (one question: `feature-bug` vs `new-feature`), then create worktree.
- Otherwise create worktree: `git worktree add ../ndb-delivery-ops-<slug> -b <type>/<slug> <base>` (or `tools.opencode.worktree_create`).

Record chosen base in SCOPE (e.g. `SCOPE: fix on feat/tpm-report-sender → base feat/tpm-report-sender`).

### 4. Validate card shape (Blocking gate)

Per `weave.mdc` §0.5 Shape Check + `goal-kpi-card.md`:

- Card has GOAL, SCOPE (base → worktree + files), NON-GOALS, GUARDRAILS, DONE WHEN 2–5 bullets each → KPI + evidence, HELPER PROMPTS, and plain-English HANDOFF.
- Every DONE WHEN bullet maps to one stage KPI — **BLOCKING** if unbound (`BLOCKING: unbound DONE WHEN — <bullet> has no KPI`).
- Every helper has one bounded task, do/don't guardrails, acceptance criteria, and required evidence. The sponsor is never assigned a code-level decision.
- `N/A` only when stage omitted for this ask; `WAIVED` only with explicit user quote; `none — reason` cannot waive a MISS.
- Handover `UNVERIFIED` must list synthetic-only evidence (e.g. live NAI outstanding) — never empty on first synthetic PASS.

If shape fails, fix it here before Dev — do not proceed to pipeline with broken card.

### 5. Persist checkpoint (dual mirrors)

Write card to both mirrors per `weave.mdc` § Resumption:

- `~/.opencode/plan/weave-<slug>.md` (primary token — Status field, branch, files, risks)
- `docs/plans/weave-<slug>.md` (in-repo fallback for harness switches)

Both contain `Status: <stage>` + exact continuation line `Run: /weave <slug> resume — worktree at ../ndb-delivery-ops-<slug> continues from <stage>`.

### 6. Hand off to helpers and pipeline

Create bounded helper prompts from the card: intent mappers/scouts first when the
territory is unclear, then implementation, independent review, QA, and Exec. Each
prompt includes the goal, its one task, do/don't guardrails, acceptance criteria,
and required evidence. Helpers execute; the sponsor does not coordinate them.
`renderGoalKpiCard(execution)` renders the runtime contract into the card shape.
`runVerificationPlan` is the check-in/merge gate; `ok: false` blocks.

Hand off to `agent-pack/loom/rules/weave.mdc` pipeline (Mock-first 0.5 if new page → Dev → Impact Scout → Compile Gate → ... → Merge). This skill's job is done — pipeline owns KPIs + evidence + merge. Final handoff is plain-English outcomes, evidence, remaining risks, and next action.

## What this skill does NOT do

- Does not hardcode product strings (D1) or gate-specific logic (generalise via productService).
- Does not expose secrets or bypass D26 — gate moves stay HITL-queued, approver matrix RM+TPM / PM/Admin/TPM/RM.
- Does not force-push or restructure repo.
- Does not ask two rounds — one question max (one-shot.mdc + semantic-ambiguity.mdc), then proceed with stated assumption.
- Does not make the sponsor act as developer, coordinator, or reviewer of code-level detail.
