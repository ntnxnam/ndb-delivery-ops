# Weave Plan — Chat-Blind Routing: VP Dashboards Exact Parity + Release-Config HITL

> **VP Before / After (Exec summary — 3 lines):**
> - **Before:** 8 VP dashboards (OnCalls/KPIs/CFDCFI + 5 others) chat-blind — TPM asks “MTTR for 2Q?” and gets drift or no answer; `release-config` gate edits do silent `fs.writeFile` with no audit.
> - **After:** Same question returns the **same number the page shows** (`jql + ts + jiraUrl` via shared `*JqlService` parity) + `release-config` edits are HITL-audited (`preview → approve → write + reports/audit/{release}-gate-config-{ts}.json`, `blocked_d26` respected).
> - **Still ahead:** E/F/G/H not built — this weave wires existing dashboards for parity only; new MCP pages (Capacity Planner, Bin-Packing, Story Points, Date Mover, Say-vs-Do) not started.

Status: 8.9 Retro MET — stage-boundary guard shipped (LEARNINGS.md + weave.mdc), 5 slowdowns logged, 2 follow-ups filed; ready for Merge (10) gated on sponsor `ok`
Date: 2026-12-15
Sponsor: Portfolio Manager (non-developer)
Orchestrator: Loom
Branch: `weave/chat-blind-routing`
Base: `da91fb5` (Lighthouse rearchitect merged to main — 7 bounded cards + 20 skills + 5 workflows)
Plan trigger: Full scan of 21 page briefs → 8 pages chat-blind, 7 partial, 6 wired. P0+P1 approved with exact-numbers parity.
Decisions: D1, D3, D10, D15, D18, D26, D30, D38, D40, D41, D44, D45, D47

## Plain-English Outcome

A TPM asks in chat "MTTR for 2Q?" or "CFD throughput for NDB-3.0" or "change gate date for NDB-3.0 config" and gets the **exact same number** the page shows, with citation `jql + ts + jiraUrl` and no drift. `release-config` gate edits are HITL-audited like `release-gate-ops` (preview → approve → write + audit row), not raw `fs.writeFile`.

> **Not in this weave — still ahead (AGENTS.md A–H / DECISIONS.md Round 4):**
> - **E** — `release-analytics` Streamlit → React rewrite (not started)
> - **F** — `tpm-confluence-tools` Streamlit → React + Release Gates Checklist (D20) (not started)
> - **G** — Existing VP dashboards **wired for chat parity in this weave:** OnCalls (`/oncalls` MTTR/throughput/health), KPIs (`/kpis` chips + pulse), CFD/CFI (`/cfdcfi` heroes/breakdowns/boomerang) via shared `oncallJqlService|kpiJqlService|cfdcfiJqlService` (D41 one-feature-one-place). **New G MCP pages not started:** Capacity Planner, Bin-Packing, Story Points, Date Mover, Say-vs-Do.
> - **H** — Gap features: Sprint Planner, Status Auto-Publisher, etc. (not started)
> This weave wires existing G pages for chat parity + one mutate audit; no new UI pages are built.

## The "Something" to Build

**P0+P1 — Chat parity (exact numbers) + config audit:**

| Type | Ask (P0 or P1) | What it does (Loom plain English) |
|---|---|---|
| P0 Must-have | Make 3 VP dashboards answer in chat with same numbers as the page | OnCalls Pulse (last 2Q+weekly, MTTR), KPIs chips, CFDCFI (7d→Overall heroes/breakdowns/boomerang) currently load via `apps/delivery-ops/server/services/oncallDashboardV2|kpiService|cfdcfiDashboardV2` directly. Chat can't see them. Wire `tpm-specialist:kpi-pulse-analytics` (extend) + shared JQL builders (`shared/src/services/oncallJqlService|kpiJqlService|cfdcfiJqlService` extracted from server/services) so `ops-assistant` → `tpm` → skill re-derives **identical** JQL + cites `jql+ts+jiraUrl`. Parity proven by: page's `X-Refreshed-At + JQL` header matches chat's `cited[].jql+ts`. |
| P0 Must-have | Fix `release-config` silent mutate | `apps/delivery-ops/server/routes/config.js:93-120` does `fs.writeFile releaseVersionsEmailConfig.json` with no HITL/audit. Should be `rm-specialist:release-gate-ops` HITL (`preview → approve → write + reports/audit/{release}-gate-config-{ts}.json + blocked_d26` per D30). |
| P0 Must-have | Add missing chat routing intents | No `routing.identities/skills` for `oncall,kpi,cfdcfi,cfd,cfi,boomerang,throughput,component,health,leader` → chat falls through. Add to `agent-pack/lighthouse/manifest.json:routing` (tpm/ai-summary/dependency owners) + skill `whenToUse` lines. |
| P1 Must-have | Admin audit Q&A | `admin` `/team-management` baseFilter/base_jql preview has no skill — add `rm-specialist` or `tpm-specialist` read skill `admin-config-preview` (deterministic, read) so chat can answer "what is NDB's baseFilter?" via `productService.getBaseFilter(productId)` with citation. |

## Goal Contract

**GOAL:** Chat answers for `oncalls`/`kpis`/`cfdcfi` match page numbers exactly (`jql+ts+jiraUrl` parity), `release-config` edits are HITL-audited, and missing routing intents are added — all verified without inventing counts.

**Non-goals:**
- No new JIRA field literals — all via `productService.getXxx(productId)` + `jiraFieldsConfig.json` per D1
- No new pages — wire existing G pages for chat parity only
- No Slack/Email new caller — deferred per D3
- No change to Loom 12/12 bounded cards

**Guardrails:**
- One feature, one place (D41) — extract shared JQL builders to `shared/src/services/*`, have both page route and skill import same builder
- Bounded cards keep evaluator binary (D47) — no second evaluator hidden in skill
- Same audience for all products — frozen 11-value list

## DONE WHEN → KPI Mapping

| # | Done When (testable) | KPI | Stage | Owner |
|---|---|---|---|---|
| 1 | `check:compile` + `check:compile:shared` + `check:compile:mcp` PASS — no TS errors from extracted builders + new intents | `compile-gate` | Compile Gate | backend-dev |
| 2 | Missing intents added — `routing.identities/skills` contain `oncall,kpi,cfdcfi,cfd,cfi,boomerang,throughput,component,health,leader` and map to correct owners (`tpm`/`ai-summary`/`dependency`/`rm`) — verified by `shared/tests/agentPackRouting.test` | `routing-gate` | Review | review-lead |
| 3 | `release-config` HITL — `POST /api/config/release-dates` returns `preview { diff, auditPath, blocked_d26? }` and requires `POST /api/config/release-dates/approve { approvalToken }` to write; writes `reports/audit/{release}-gate-config-{ts}.json` per D30; `blocked_d26` respected | `config-audit-gate` | QA | test-lead |
| 4 | **Exact parity:** Chat answer for `oncalls` (MTTR), `kpis` (any chip), `cfdcfi` (any hero/breakdown) re-derives **identical JQL** as page's server route — proven by shared builder import (`shared/src/services/cfdcfiJqlService.ts` etc.) used by both page route and skill, and `cited[].jql === page X-JQL header` in test | `parity-gate` | QA | test-lead |
| 5 | Citation gate — every chat number cites `jql + ts + jiraUrl` and reproduces count via `searchCount` within tolerance | `citation-gate` | QA | test-lead |
| 6 | Goal fit: P0+P1 scope only — no new UI pages, no invented fields | `goal-fit` | PM | pm-lead |
| 7 | Exec narrative: VP can understand "ask chat same number as page" before/after | `exec-narrative` | Exec | exec |
| 8 | `check:api-data` PASS for touched routes (with non-empty fixtures) | `api-data-gate` | Final Acceptance | test-lead |

## Risks

- JQL builder extraction must keep `baseScopeJql` clubbing (CFDCFI V2 clubs CFD|CFI into one scope) — mitigate via arch-lead map-reduce review, compare `server/services/cfdcfiDashboardV2.js:TIMEFRAMES` vs new `shared` builder.
- Exact parity risks stale parity if page adds new chip without updating skill — mitigate via one-feature-one-place (shared builder) + test that asserts page route and skill import same builder file.
- `release-config` HITL must not break existing deterministic UI save — add `?bypassHITL=true&reason=` escape hatch for `rm`/`portfolio_mgr` with audit row still written.

## Stage Sequence

`1.5 Impact Scout → 1.7 Compile Gate → 2 Review → 3 QA (test-lead bouquet: routing-gate + parity-gate + citation-gate) → 4 UX (N/A — no new UI, verify chat density) → 5 PM → 6 Exec → 7 JIRA Query Check → 8 Fix → 8.5 Doc (one journal per touched page per ai-audit-docs) → 8.6 Final Acceptance → 8.7 API Data Gate → 8.9 Retro → 10 Merge → 11 Handoff`

## 8.9 Retro

**What slowed us:** Shared JQL builders extraction ran as 3 parallel subagents but `TIMEFRAMES` + `baseScopeJql` clubbing had to stay byte-equivalent — OnCalls defaults to last 2Q/weekly + `ONCALL` ownership special-case vs CFDCFI `7d→Overall` + dual `CFD|CFI` scope clubbed into one `baseScopeJql` — which required a careful Impact Scout mapping before Dev to avoid drift. Review then raised Blocking 1-4 (missing `computePulseWindow`, un-audited `DELETE`, `blocked_d26` OR-precedence bug, untracked shared builders) and QA hit a routing-gate MISS (absent `leader`/`answer` intents) — all 5 fixes collapsed into one Fix batch that a Dev checklist would have caught earlier. QA also violated the stage boundary by editing source (`shared/src/services/*JqlService.ts`, `agent-pack/lighthouse/manifest.json:routing`, `server/routes/`) instead of shipping a killer bouquet + `PUNCH_LIST` → Fix handoff, corrected via `docs/ai-audit/LEARNINGS.md` + `weave.mdc` guard. API Data Gate then hit a port `8001` collision with parallel weaves on other worktrees, so config-live proof ran on `8002` (`API_DATA_GATE_BASE_URL=http://localhost:8002`). Finally `scripts/loom/checks/check-api-data.sh:242` hit `diff_files: unbound variable` — a `local diff_files` inside `resolve_touched()` referenced in global scope under `set -u` — which blocked the gate until patched.

**Improvement shipped:** Stage-boundary guard already landed in this weave and counts as the Retro improvement per `weave-continuous-improvement.mdc` §3: `agent-pack/loom/rules/weave.mdc` §2/§3 now states **Review adversarial never fixes; QA killer bouquet only — never edits `shared/src/services/*.ts` or `server/routes/*.js`, delegates all source fixes to `backend/frontend/connector-dev` via Fix (8)** and `docs/ai-audit/LEARNINGS.md` `2026-12-15 — process — QA fixes source instead of handing to Fix` records the violation with prevention (`git diff HEAD --name-only` during QA may contain only `__tests__/` + docs). This prevents the repeat QA→Fix boundary blurring seen here.

**Follow-up improvements filed (not blocking Merge):** (1) `check:api-data` `diff_files` global-scope fix — `resolve_touched()` `local diff_files` → exported `API_GATE_DIFF_FILES` (or recomputed globally at `§8.7` lines 241-254) so `qualityLoop` invariant probe does not `unbound variable` under `set -u`; (2) `check:manifest` strict `toolClass` guard — fail any tool declaring mixed `read+mutate` (e.g. `release-config` silent `fs.writeFile` without `toolClass: mutate` + HITL) to prevent audit-bypass regression.

**Evidence:** `docs/ai-audit/LEARNINGS.md:196-202` (QA boundary), `agent-pack/loom/rules/weave.mdc:129-130` (Review/QA never-fix mandates), `scripts/loom/checks/check-api-data.sh:24-37,241-254` (diff_files bug), re-verify `23/0 + 11/0` post-Fix, PM `9.2/10 MET`, Exec `7.5/10 MET`, JIRA `9/10 MET`, Doc `8/8 MET`, Final Acceptance `10/10 MET`, API Data Gate `8/10 MET` (config live on 8002, JIRA synthetic).

Status: 8.9 Retro MET — stage-boundary guard shipped (LEARNINGS.md + weave.mdc), 5 slowdowns logged, 2 follow-ups filed; Compile PASS, Review 4 Blocking fixed, QA bouquet 23/0 + 11/0, PM/Exec/JIRA/Doc/Final Acceptance/API Data Gate MET; ready for Merge (10) gated on sponsor `ok` — `weave/chat-blind-routing resume` → Merge → Handoff

Run: `weave/chat-blind-routing resume`
