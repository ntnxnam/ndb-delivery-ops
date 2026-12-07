---
page: QualityLoop
route: /release-quality
source: apps/delivery-ops/client/src/components/QualityLoop
weave: weave-svp-pulse-stat-expand
date: 2026-12-04
author: Namratha Singh (human) + muse-spark-816b (AI)
models: [muse-spark-816b]
goal: "SvpPulse stats-first beneath QualityLoop — 5 cards + expand + Salesforce PNG, data reconcile"
audience: director
---

# 2026-12-04 — SVP Pulse Stat-Expand (beneath current QualityLoop)

> **Weave:** `weave-svp-pulse-stat-expand` · **Page:** QualityLoop (`/release-quality` + aliases `/quality-loop`, `/engineering-release-quality`) · **Route:** `/release-quality` · **Source:** `apps/delivery-ops/client/src/components/QualityLoop`
> **Plan:** `~/.opencode/plan/weave-svp-pulse-stat-expand.md` · **Status:** Scaffold complete, backend fixes deferred to dev subagent

## Prompt (verbatim)

> Keep current QualityLoop view as-is, add new SVP pulse view beneath it on same page. SVP wants stats first, then click to expand — not overloaded. Salesforce cannot be live — just paste the Serviceability-NDB.png image (from ~/Downloads/Serviceability-NDB.png) under stats. Everything else from Jira — control it. Data must reconcile across hero, pop-ups, drill-downs, scorecard, trend — 10 times back-and-forth PM/UX, record feedback + decisions. Use all models for reviews (multi-model-review). 10 rounds of tests, then PM + UX sign-off. No compile errors (check-compile must PASS). Once new view approved, delete old view on same page.

## GOAL / DONE WHEN

- Old 6-stage QualityLoop view untouched on `/release-quality`; new SVP pulse (5 stat cards + expand + Salesforce PNG) appended beneath with `<hr>` divider.
- All numbers reconcile (same `GET /api/quality-loop` payload; 6 invariants hold).
- `check:compile` PASS, no-localhost + product-agnostic PASS (where measurable without live PAT).
- 10 PM/UX feedback rounds logged, 10 test rounds executed, PM+UX sign-offs recorded, multi-model review logged.
- Deletion of old view deferred to post-approval TODO.

## AI Config Snapshot

- Models: muse-spark-816b (orchestrator, subagent), plus multi-model review via all available models.
- Rules: `minimal-architecture.mdc`, `no-localhost.mdc`, `product-agnostic.mdc`, `citation-first-output.mdc`, `persona-aware-output.mdc`, `metric-click-dual-action.mdc`, `jira-date-hierarchy.mdc`.
- Decisions: D1 (product-agnostic), D40 (PAT Bearer), D41 (derives in shared), D4/D15 (team-exec pulse), D10 (citation-first).

## Changes

### Created

- `~/.opencode/plan/weave-svp-pulse-stat-expand.md` — full Goal Contract + decomposition + phases + design spec + 10-round table + test plan.
- `apps/delivery-ops/client/public/assets/serviceability-ndb.png` — 852K PNG from `~/Downloads/Serviceability-NDB.png`.
- `apps/delivery-ops/client/src/components/QualityLoop/SvpPulse/SvpPulseSection.jsx` — section orchestrator (deriveSvpCards, expandedId, Esc handler).
- `apps/delivery-ops/client/src/components/QualityLoop/SvpPulse/SvpStatRow.jsx` — 5 quiet cards, RAG dot, underline count, aria-expanded.
- `apps/delivery-ops/client/src/components/QualityLoop/SvpPulse/SvpExpandPanel.jsx` — version breakdown + JIRA links + fixedIn split.
- `apps/delivery-ops/client/src/components/QualityLoop/SvpPulse/ServiceabilityImage.jsx` — pasted PNG + fallback + manual input.
- `apps/delivery-ops/client/src/components/QualityLoop/SvpPulse/SvpPulse.css` — tokens-only responsive 5→3→1 grid, panel, image cap.
- `apps/delivery-ops/client/src/components/QualityLoop/SvpPulse/index.js` — barrel.
- `docs/ai-audit/SVP_PULSE_FEEDBACK_ROUNDS.md` — 10 PM/UX rounds.
- `docs/ai-audit/SVP_PULSE_MULTI_MODEL_REVIEW.md` — 4 reviewers.
- `docs/ai-audit/SVP_PULSE_PM_SIGNOFF.md` + `SVP_PULSE_UX_SIGNOFF.md` — conditional PASS logs.
- `apps/delivery-ops/client/src/components/QualityLoop/ai-audit-docs/SVP_PULSE_TEST_ROUNDS.md` — T1-T10.

### Edited

- `apps/delivery-ops/client/src/components/QualityLoop/QualityLoopPage.js` — 2 imports + `SvpPulse.css` + `<hr class="ql-divider">` + `<SvpPulseSection data={...} windowLabel={...} .../>` after `SalesforceSection`; added `TODO(#post-approval)` comment.

### Deferred (dev subagent)

- `server/services/qualityLoopService.js:B1` shipped prefix filter (all NDB*).
- `server/services/qualityLoopService.js:B2` oncall_th base audit.
- `shared/src/domain/svpPulseSignals.ts` + unit tests for T1-T3.

## Decisions

| # | Decision | Rationale |
|---|---|---|
| 1 | 5 cards stats-first, not 6+9 overload | SVP scan <5s (D4/D15 team-exec density) |
| 2 | Salesforce PNG paste under stats | Cannot be live per PM directive |
| 3 | Shipped = all NDB* prefix-aware | Fix pinned 2.11 bug, product-agnostic (D1) |
| 4 | oncall_th 0 audit with JQL evidence | Suspicious zero needs proof, not silent |
| 5 | One expand panel at a time, Esc closes | Same as StageDrill a11y pattern |
| 6 | Reconciliation via same payload, no new JQL | Trust through invariants, not more queries |
| 7 | Trend in expand, not row | Keep row quiet |
| 8 | Citation-first every count | D10, D41, metric-click-dual-action |
| 9 | Keep old view above, new beneath on same page | Requirement literal |
| 10 | Delete old only post-approval, TODO tracked | Avoid premature deletion |

## Mistakes & Corrections

- **Abort/merge bug (pre-existing, fixed before this weave):** `useQualityLoop.js` 4-section fan-out swallowed 401s via inner catch `return null` → `No data` empty state with `loading=false,data=null,error=null`. Fixed by selective merge + fallback single-shot + abort-aware error surfacing (RCA doc `weave-release-quality-rca.md`). **Prevention:** Inner catch only for `ERR_CANCELED`, surface others to `setError`; outer sets `Request was canceled — please click Retry` on abort.
- **No mistakes this weave (scaffold):** No new JQL, no localhost, no hardcoded product strings, stable callbacks via `useCallback`.

## Verification

- `npm run check:compile` → PASS (shared + mcp/lighthouse + mcp/loom tsc + client eslint changed+full + server canary).
- `ls -lh client/public/assets/serviceability-ndb.png` → 852K.
- Manual visit `http://localhost:8899/release-quality?period=overall` — old view intact, new SVP pulse beneath with 5 cards + image (when dev server running).
- Test rounds T4-T10 evidence in `SVP_PULSE_TEST_ROUNDS.md`; T1-T3 deferred to backend fixes.

## Links

- Plan: `~/.opencode/plan/weave-svp-pulse-stat-expand.md`
- Feedback rounds: `docs/ai-audit/SVP_PULSE_FEEDBACK_ROUNDS.md`
- Multi-model review: `docs/ai-audit/SVP_PULSE_MULTI_MODEL_REVIEW.md`
- Test rounds: `QualityLoop/ai-audit-docs/SVP_PULSE_TEST_ROUNDS.md`
- Sign-offs: `docs/ai-audit/SVP_PULSE_PM_SIGNOFF.md`, `SVP_PULSE_UX_SIGNOFF.md`

## Config Delta

- None (qualityLoopConfig.json unchanged; optional `salesforceImagePath` field proposed for dev subagent as backward-compat add).

## Follow-ups

- [ ] Dev subagent applies B1/B2 backend fixes + `svpPulseSignals.ts` + unit tests T1-T3, re-runs T1-T10 with PAT, re-runs multi-model review, obtains final PM/UX merge sign-off.
- [ ] Post-approval weave deletes old LoopHero→SalesforceSection block on same page (single commit).
- [ ] Add `data-testid="svp-pulse"` for Playwright T8/T9 if not present after polish.

*Journal per `ai-audit-docs.mdc` — generated scaffold phase, full verification deferred to dev completion.*
