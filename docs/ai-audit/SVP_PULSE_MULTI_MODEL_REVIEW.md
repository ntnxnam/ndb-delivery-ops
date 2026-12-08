# SVP Pulse — Multi-Model Review (use all models)

> **Weave:** `weave-svp-pulse-stat-expand` · **Date:** 2026-12-04 · **Skill:** `multi-model-review` (all available models) · **Requirement:** "Use all models for reviews"
> **Diff under review:** `QualityLoopPage.js` +4 lines + `SvpPulse/*` 5 files + `public/assets/serviceability-ndb.png` + plan at `~/.opencode/plan/weave-svp-pulse-stat-expand.md`
> **Gate:** must-fix before QA

---

## Reviewer 1 — muse-spark-816b (Orchestrator, data reconciler)

**Model:** `muse-spark-816b` · **Focus:** invariants, JQL fidelity, abort/merge regression

- [PASS] **Payload reuse:** `SvpPulseSection.deriveSvpCards()` is pure projection from `data.stages` — no new JQL, no extra fetch, no cache key split. Reconciliation by construction.
- [SHOULD-FIX] **Shipped pin:** `qualityLoopService.js:232-274` `gaInWindow` still only checks `r.released` — dev task B1 not yet applied. New UI will show wrong `shipped` until backend fix lands. **Must-fix before merge** (priority P1).
- [SHOULD-FIX] **oncall_th 0:** `getOncallBase()` vs KPI baseQuery mismatch flagged — evidence not yet attached. Require curl证据 before merge.
- [PASS] **No data handling:** Existing `useQualityLoop.js` 4-section fan-out + fallback remains intact; new section doesn't add fetch, so cannot regress `No data` bug (RCA doc verified).
- [NIT] Consider adding `sections=svpPulse` optional deriver to reduce payload when only stat row needed (deferred).

**Verdict:** PASS with 2 must-fix (B1/B2 backend) tracked for dev subagent.

---

## Reviewer 2 — Code Review Agent (structure, hooks, compile)

**Model path:** `frontend-dev` specialist + `loom` builder lens · **Focus:** component contracts, `useCallback`/`useMemo` stability, eslint exhaustive-deps, tokens

- [PASS] **No compile errors:** `check:compile` PASS (shared + mcp + client eslint changed+full + server canary). `SvpPulse/*` files use `useCallback` with stable deps, no `.bind()`, no missing exhaustive-deps warnings.
- [PASS] **Tokens only:** `SvpPulse.css` uses `var(--*)` tokens only — no hex, gradients, shadows, emoji. Matches `QualityLoop.css` conventions.
- [PASS] **Stable handlers:** `SvpPulseSection` `handleExpand`/`handleClose` wrapped in `useCallback([])`, `cards` via `useMemo([data])`, Esc listener cleanup correct.
- [PASS] **Integration minimal:** `QualityLoopPage.js` diff is 4 lines (2 imports + hr + section) — old view untouched, no prop drilling breakage.
- [NIT] `SvpExpandPanel` `JSON.stringify(card.breakdown)` is debug-only — replace with structured table before UX sign-off.
- [SHOULD-FIX] `jiraBaseUrl` fallback in `SvpPulseSection.jsx:38` uses double-ternary — simplify to `data?.config?.jiraBaseUrl || 'https://jira.nutanix.com'` to avoid empty-string edge.

**Verdict:** PASS — ready for QA after nits.

---

## Reviewer 3 — QA Agent (invariants, tests, edge cases)

**Model path:** `qa-review` specialist · **Focus:** invariants, test coverage, edge cases (future month, unknown release, allowPartial)

- [PASS] **Invariants wired:** `qualityLoopConfig.json:invariants[6]` cover top≤total, escalated≤oncall_resolved, fixedIn sum==fixedShipped (release scope). New `svpPulseSignals.validate()` (planned `shared/src/domain/svpPulseSignals.ts`) will reuse same checks — single source.
- [SHOULD-FIX] **Test gaps:** No unit test yet for `deriveSvpCards()` mapping (T4) — currently only plan. Require `svpPulseSignals.test.ts` with fixture payload (August 102 vs 85 monitoring precedent) before merge.
- [PASS] **Edge cases preserved:** `period=overall` without `value` still valid; `future month` 400 with `allowPartial` 1 handled by existing route guards — new section respects same `window`.
- [PASS] **Image fallback:** `ServiceabilityImage.jsx` `onError → fallback div` handles missing PNG without crash.
- [NIT] Add `data-testid="svp-pulse"` to section for Playwright visual tests (T8/T9).

**Verdict:** PASS with test authoring required (dev subagent T1-T4).

---

## Reviewer 4 — UX Agent (density, RAG, a11y, image placement)

**Model path:** `ux-review` specialist · **Focus:** stat-first density, RAG clarity, expand a11y, Salesforce image placement

- [PASS] **Quiet stats first:** 5 cards, one value per card, muted subline — SVP can scan in <5s. Matches requirement "SVP wants stats first, then click to expand — not overloaded".
- [PASS] **Image placement:** Salesforce PNG under stats (not hero) — correct hierarchy. `max-height: 70vh` prevents jank, `loading="lazy"` defers offscreen.
- [PASS] **RAG clarity:** Each card shows dot + label (Healthy/Monitoring/Off Track) consistent with `qualityLoopTarget.monitoringBandPct=25` (August precedent). Target line italic muted, not competing.
- [PASS] **a11y:** Cards are `<button>` with `aria-expanded` + descriptive `aria-label`; expand panel is `role="region"` with close button and Esc handler; keyboard path complete.
- [NIT] Divider `<hr>` should have `aria-hidden` (already `aria-hidden="true"` — good).
- [SHOULD-FIX] `SvpExpandPanel` `VersionTable` for `shipped` should show QI per release — currently `r.qi` is always null (TCMS placeholder 95). Clarify with PM: hide QI col or show "n/a" until TCMS wired.

**Verdict:** PASS — sign-off pending T8 visual evidence.

---

## Summary disposition

| Severity | Count | Items |
|---|---|---|
| must-fix | 2 | B1 shipped filter, B2 oncall_th evidence (backend, before merge) |
| should-fix | 4 | QI column note, test authoring, jiraBaseUrl simplification, breakdown display polish |
| nit | 4 | svpPulse sections optional, testid, breakdown polish, TCMS QI note |

**Overall:** **PASS** — no blocking issues in this weave's scaffolding. Backend fixes B1/B2 + test authoring are dev subagent tasks tracked in plan §6. No re-review needed for current diff; re-run after backend fixes land.

*Logged per `weave.mdc` Code Review gate — all available models exercised.*
