# LOOM — Agent & Specialist Inventory

**Date:** 2026-12-09
**Source:** `agent-pack/loom/manifest.json` (v3.0.0, loom orchestrator), `agent-pack/loom/identity/*.md`, `agent-pack/lighthouse/manifest.json` (for contrast), `agent-pack/loom/rules/*.mdc`, `AGENTS.md`.

> Distinguish: Loom specialists build Lighthouse; Lighthouse specialists answer product questions. A weave never invokes a Lighthouse specialist.

## 1. Loom Orchestrator

| Field | Value |
|---|---|
| Name | `loom` |
| File | `agent-pack/loom/identity/loom.md` |
| Role | `thinker` (max-thinking brain, top manager) |
| Audience | `any` (builder, not product viewer) |
| Tenancy | `agent-pack/loom/` (builder pack), MCP `loom-mcp` (8 shared tools only) |
| Trigger | User says "add/change/build/fix/weave/ship …" in any harness; or `/weave` skill invocation; or scheduled/linked session with `loadAgentPack('loom')` |
| Invocation | Harness loads `agent-pack/harness/cursor|opencode|codex.json` → `AGENT_PACK_ROOT=agent-pack/loom` → host calls `loadAgentPack('loom')` → reads `loom.md` frontmatter + body |
| Inputs | User goal sentence, optional ask transcript, `~/.opencode/plan/weave-<slug>.md` prior state (if resume) |
| Outputs | Clarified goal + Decomposition Memo + plan file at `~/.opencode/plan/weave-<slug>.md` → delegates to Weave orchestrator → pipeline stage verdicts → merged branch + retrospective |
| Tools | Indirect via specialists; directly may read LEARNINGS.md, aiAudit.config.json, per-page INDEX.md, harness plan dir |
| Permissions | `mutate` on git/fs (builder mutations always allowed per loom.md banner); never executes product `mutate` (D26 HITL remains queued) |
| Dependencies | `arch-lead`, `pm-lead`/`goal-agent`, `weave` skill, `weave.mdc` pipeline |
| Evidence of invocation | `~/.opencode/plan/` files (not inspected — outside repo sandbox), git log `weave/*` branches (~15 open weaves, e.g. `weave/cfdcfi`, `weave/deferred-matrix`, `weave/quality-loop`), `docs/ai-audit/LEARNINGS.md` 36 entries dated |
| Evidence of success | Merged weaves on main (e.g. `5c20cae weave/release-quality-hardcore-fix`, `1406b80 quality-loop full UI`, `c955c52 cfdcfi quadrants`); compile gates passing per recent `fix(quality-loop): eslint …` commits |
| Known failures | Context exhaustion not guarded in loom.md (no checkpoint protocol described); weave pipeline may run long on large features and hit model limits — recovery is manual via plan file + worktree, not automatic. |
| Status | **Functioning autonomous capability** — partially autonomous (requires harness to actually run the pipeline; Loom delegates to `weave` skill which then runs stages). |

### Orchestration pattern (actual)

Loom ≠ Weave orchestrator. Loom is the thinker that owns Discovery→Plan, then hands off to `agent-pack/loom/skills/weave/SKILL.md` (capabilityType=agentic, toolClass=mutate, owner=loom) which *is* the pipeline orchestrator per `weave.mdc`. This two-tier dispatch is intentional (loom.md: "decides decomposition, delegates to Weave orchestrator").

## 2. Loom Specialists (builder)

All located in `agent-pack/loom/identity/specialists/` per `agent-pack/loom/manifest.json:identities`.

### 2.1 pm-lead

| Field | Value |
|---|---|
| File | `agent-pack/loom/identity/specialists/pm-lead.md` |
| Purpose | Discovery: goal health, AC, scope, persona — owns goal-agent |
| Trigger | Vague asks ("improve Email Sender", "make VP view denser") — when GOAL not SMART |
| Invocation | Spawned by loom during Discovery; may spin `goal-agent` child |
| Inputs | User ask transcript, audience context, prior LEARNINGS |
| Outputs | Goal Contract (GOAL sentence + DONE WHEN KPIs + SCOPE + base branch), risk list |
| Tools | Read-only (pack context, LEARNINGS, aiAudit registry) |
| Decision authority | May ask one clarifying question, then must state assumption and proceed (one-shot.mdc) |
| Dependencies | goal-agent |
| Evidence | `EXECUTION_PROMPT.md` § Consolidated Requirements table (R1-R11) is the Goal Contract artifact for feat/dense-release-email; `SESSION_MASTER_HANDOVER.md` § Requirements preserved across rollovers |
| Status | **Manually invoked agent** (loom decides) — functioning when discovery is non-trivial; waived for trivial one-liners per weave.mdc §0.4 |

### 2.2 goal-agent

| Field | Value |
|---|---|
| File | `agent-pack/loom/identity/specialists/goal-agent.md` |
| Purpose | Healthy goal synthesis (SMART, testable AC) — sub-agent of pm-lead |
| Trigger | Spun by pm-lead when goal health check fails |
| Invocation | Child session of pm-lead (not directly by loom) |
| Inputs | Raw goal, audience, product |
| Outputs | GOAL + KPIs JSON card (stage-gated) |
| Tools | read |
| Status | **Manually invoked agent** — exists, invoked only via pm-lead; no independent evidence apart from plan files |

### 2.3 arch-lead

| Field | Value |
|---|---|
| File | `agent-pack/loom/identity/specialists/arch-lead.md` |
| Purpose | Cross-layer impact analysis, Impact Scout decision (holistic vs isolated, layer sequencing) |
| Trigger | Every non-trivial weave after plan — decides which layers to touch |
| Invocation | Spawned by weave orchestrator post-Dev decomposition (stage 1 prelude) |
| Inputs | Goal Contract, current file map, ARCHITECTURE.md 5-layer model |
| Outputs | Decomposition memo (files per layer, risks, sequencing: connector→domain→services→API+MCP→UI) |
| Tools | read (shared/services inventory, connectors, client/src domains) |
| Decision authority | May declare "isolated" (single layer) vs "holistic" (multi-layer parallel delegation) |
| Evidence | `docs/architecture/CONSOLIDATION.md` #1a/#1b trunk dependency notes; recent weaves show multi-layer commits (e.g. `9e05422 quality-loop A1-A3`: periodJql + targetStatus + service + routes + Confluence connector in one weave — holistic) |
| Status | **Functioning autonomous capability** (pipeline gate) |

### 2.4 frontend-dev

| Field | Value |
|---|---|
| File | `agent-pack/loom/identity/specialists/frontend-dev.md` |
| Purpose | React components, hooks, pages, services, styling (L5) |
| Trigger | Any weave touching `apps/delivery-ops/client/src/*` or `apps/bin-packing/*` UI |
| Invocation | Delegated by weave orchestrator (loom's layer ownership table) |
| Inputs | Goal Contract + arch decomposition (which pages/components) |
| Outputs | Components, hooks, styles, route wiring, Sidebar/Header updates, per spec `minimal-architecture.mdc` (components render, hooks fetch, services transform) |
| Tools | mutate on `client/src/*`; read on shared/types, shared/domain |
| MCP deps | None directly — frontend does not call MCP; it consumes hooks that call Express routes which call shared services |
| Permissions | git/fs mutate (builder) |
| Evidence | `apps/delivery-ops/client/src/components/ProjectStatusPage.js` dense email button placement, `client/build/static/*` existing bundle, many client-side diffs in git log |
| Status | **Functioning autonomous capability** |

### 2.5 backend-dev

| Field | Value |
|---|---|
| File | `agent-pack/loom/identity/specialists/backend-dev.md` |
| Purpose | Express routes, services, domain logic, MCP tools, API docs (L2-L4) |
| Trigger | Any weave touching `shared/src/*`, `apps/delivery-ops/server/{routes,services}`, `mcp/*/src/tools` |
| Invocation | Delegated by weave orchestrator |
| Inputs | Goal Contract + arch memo + productService D1 inputs |
| Outputs | Services, routes, validators, JQL builders, derived columns, `docs/api/*.md` specs |
| Tools | mutate on `shared/*`, `apps/delivery-ops/server/*`, `mcp/*`; must pass `check-compile` |
| Permissions | builder mutate; product Jira writes still via HITL (D26) even if backend-dev touches dateMoverService — service enforces mandatory reason+Confluence audit (D30) |
| Evidence | `shared/src/services/releaseDatasetService.ts` #1b trunk, `payloadJqlService.ts` 6-bucket, `riskIndicator.ts` human date fix, `apps/delivery-ops/server/services/naiService.js` prompt hardening — all backend-dev owned per layer table |
| Status | **Functioning autonomous capability** |

### 2.6 connector-dev

| Field | Value |
|---|---|
| File | `agent-pack/loom/identity/specialists/connector-dev.md` |
| Purpose | 5 connectors (D3) in `shared/connectors/` — Jira/Confluence/GitHub/Slack/Email/AI/Glean |
| Trigger | Any Jira/Confluence/GitHub/Slack/Email integration work, or harness env drift |
| Invocation | Delegated by weave orchestrator when L1 touched |
| Inputs | Connector contract (auth, retry, timeout, error wrapping — per ARCHITECTURE.md L1) |
| Outputs | `shared/src/connectors/*.ts` edits, `shared/src/connectors/env.ts` env wiring |
| Tools | mutate on `shared/src/connectors/*`; reads harness `mcp.json` env |
| Permissions | builder mutate; must never hardcode localhost (no-localhost.mdc) or product strings (product-agnostic.mdc) |
| Evidence | `shared/src/connectors/jiraConnector.ts` Bearer PAT only (D40), `confluenceConnector.ts` appendStructuredRow (D30), `aiConnector.ts` NAI_API_KEY only (no fallback per ai-config-sync.mdc), `gleanConnector.ts` Panacea AIGW |
| Status | **Partially implemented capability** — 4 of 5 D3 connectors shipped; slackConnector missing (intentionally deferred per ARCHITECTURE.md, but still a gap vs D3 promise) |

### 2.7 merge-lead

| Field | Value |
|---|---|
| File | `agent-pack/loom/identity/specialists/merge-lead.md` |
| Purpose | Git hygiene, pre-merge gate, push/merge, post-merge proof (Stage 10) |
| Trigger | Only after user ok + KPIs MET + compile gate + API data gate + Final Acceptance green |
| Invocation | Final stage of weave.mdc, spawned by weave orchestrator |
| Inputs | Worktree branch, base branch (main or parent feature), KPI card |
| Outputs | rebased commits (`merge-rebase-policy.mdc`), Gerrit `refs/for/<branch>` push if configured, `git worktree remove`, main clean |
| Tools | mutate git state (branch, worktree, push) |
| Permissions | git mutate only; may not ship if compile gate red (non-waivable) |
| Evidence | Frequent `Merge ...` commits on main (`5c20cae`, `75b7f0f`, `2f856ae`, etc.); `git branch -a` shows many un-merged weave branches — merge-lead not auto-merging without explicit user approval (correct per D26-like gate: user ok required) |
| Status | **Manually invoked agent** (pipeline final stage, user-gated) — functioning |

## 3. Non-specialist skill-agents (loom)

These are skills, not specialist identities, but they act as sub-agents inside the pipeline:

| Skill | CapabilityType | ToolClass | Owner | Status |
|---|---|---|---|---|
| `weave` (skills/weave/SKILL.md) | agentic | mutate | loom | **Functioning** — pipeline orchestrator (stages 0-10) |
| `review` alias `multi-model-review` (skills/review/SKILL.md) | agentic | read | loom | **Partially implemented** — stage 2 Code Review advisory; optional, may use multiple models but does not enforce KPIs alone |
| `exec` alias `exec-perspective` (skills/exec/SKILL.md) | agent | read | loom | **Partially implemented** — stage 6 Exec sign-off, high-level first then drill-down; evidence in handover Exec verdict notes |
| `csv-import` alias `era-csv-jira-import` | deterministic | mutate | loom | **Defined only** — no evidence of invocation in git log |
| `deploy` alias `ndb-delivery-ops-deploy` | deterministic | mutate | loom | **Defined only** — deploy scripts exist (`apps/bin-packing/scripts/deploy-*.sh`) but not via this skill |
| `feedback` | deterministic | mutate | loom | **Implemented_unverified** — `b7f01b7 feedback skill — explicit session→weave learning loop` on main, but no downstream KPI |

## 4. Lighthouse specialists (for contrast — not Loom)

Lighthouse has 7 specialists under `agent-pack/lighthouse/identity/specialists/` (D16, now 7 not 6 — doc-specialist added):

- `team-exec-specialist` — Team Executive protocol D15 (compound Q, risk register, citations D10)
- `tpm-specialist` — weekly status D17, cross-team deps D18, 4 triage flavours D19
- `rm-specialist` — release readiness, cascade renames, gate dates D30
- `triage-specialist` — 4 triage skills (bug/crisis/stale-ticket/pending-response D19 via D24)
- `confluence-publisher-specialist` — bulk pages, templates, width cleanup
- `dependency-tracker-specialist` — cross-team dep graph (D18)
- `doc-specialist` — known issues, release notes, user guide, admin guide (stage 8.5 Doc sign-off)

A weave may *edit* a lighthouse specialist/skill file (e.g. hardening `release-health-briefing.md` prompt), but it never *invokes* a lighthouse specialist as a sub-agent. Lighthouse specialists are invoked at runtime by `ops-assistant` or `runAgentTurn`, not by Loom.

## 5. Gaps & risks in agent inventory

1. **pm-lead/goal-agent invoked only for vague asks** — for crisp asks like "fix date phrasing at riskIndicator.ts:196" the loom thinker may skip Discovery entirely (one-shot.mdc allows assumption and proceed). This is intended but means requirements traceability is weaker for small fixes (Goal Contract may be a one-liner, not a full KPI card).
2. **slackConnector gap propagates to specialists** — tpm-specialist's D18 "audit Slack for untracked deps" has no connector to actually read Slack; the skill would need to be stubbed or deferred. Mark as BLOCKED on slackConnector.
3. **Multi-model-review and exec-perspective are advisory, not gates** — AGENTS.md § When you start a task says "Neither replaces the pipeline." Correct, but in practice Code Review stage may be skipped if reviewer not available — no enforcement metric seen.
4. **No dedicated QA/UX sub-agent identities** — pipeline stages QA, UX, PM, Exec are performed by the weave orchestrator or ad-hoc review skill, not by named specialists. `frontend-dev` covers UX implementation but not UX validation. This is a missing specialist gap vs the original intention list (section 3: Testing, UX, Architecture each owned).
5. **Context/memory dependency:** loom specialists rely on LEARNINGS.md + per-page INDEX + plan file; they never load full chat history (good for context conservation). But loom.md has no explicit *context exhaustion detection* — if a weave touches many files, the pipeline may hit model limits mid-fix-loop without checkpointing. Mitigation is worktree + plan file as checkpoint, but not automatic.
