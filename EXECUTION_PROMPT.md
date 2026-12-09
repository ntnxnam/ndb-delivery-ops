# EXECUTION_PROMPT — feat/dense-release-email (revised 2026-12-09)

**Date:** 2026-12-09
**Branch:** `feat/dense-release-email`
**Source-of-truth:** `SESSION_MASTER_HANDOVER.md` (2026-12-09 rollover) + code inspection 2026-12-09
**Model:** muse-spark-816b
**Owner:** namratha.singh (allowlist)

## 1. Objective
Make `Project Status` VP-readable via a dense status email matching `2026-03-19 NDB-2.11 .eml` (Executive Summary + Breakdown + Highlights/Lowlights + Visibility Gaps), with a single clean AI briefing in UI and never sending to leadership without explicit consent.

Deliver **working code + verified evidence**, not descriptions.

---

## 2. Consolidated Requirements (non-negotiable)

| # | Requirement | Source |
|---|-------------|--------|
| R1 | Show exec summary in UI (single AI, not two). `What ails the team` removed from `/project-status`. | Handover §Requirements 1 + Feedback dup-AI |
| R2 | Provide separate dense-format email path; keep legacy `/send-release-versions` until explicitly approved for deletion. | Handover §Requirements 2, §Decisions legacy untouched |
| R3 | No PNG/Gantt burn — manual attach; user must review (preview) before any send. Dense path supports `previewOnly` and preview HTML first. | Handover §Requirements 3, §Decisions dense renderer |
| R4 | Ticket why order `child ticket count → date slips (checkpointHistory moved N) → data misses (47780/55664) with status-update fallback → QI only post-CG`. Never strictly deterministic on dedicated fields alone. | Handover §Requirements 4, LEARNINGS:401 Dense Yellow/Red Why |
| R5 | Yellow/Red `↳` why must be VP phrasing, already synthesized — never instruct reader `check status update` or dump `Path to Green not set` field jargon. | Handover §Requirements 5, Feedback Path-to-Green instructs VP |
| R6 | Ticket numbers never alone — every `[KEY]` in `7-Day Action List` must have its `summary` on same line (`- [KEY] <summary> — <detail>`). Grouped same-owner merge: `Ask X to re-baseline CG/PG by <gate> for:` with sub-bullets. | Handover §Requirements 6, Acceptance criterion 4 (failing) |
| R7 | Human dates: `54 days past PG date`, not `-54d to PG`. Applies to `computeReleaseHealthVerdict.reason` and `COMPUTED_RELEASE_HEALTH_REASON` in prompt. | Handover §Requirements 7, defect riskIndicator.ts:196 |
| R8 | Email safety: `emailOnlyToSelf:true` default (`!==false`), `previewOnly` exists, leadership `defaultCC/versionDRIs/managerCCs` only when explicitly `false`. No unsolicited send to `ndb-exec-updates@nutanix.com`. | Handover §Requirements 8, rogue send §Feedback |
| R9 | Done exclusion: `Closed/Done` (`isDoneCategory()`) never appears in `Visibility Gaps` even if `CG/PG` null (`ERA-55178` `Closed Done 2026-10-01`). | Handover §Requirements 9 |
| R10 | VALID TICKET KEYS = union(p0, mustFix, buckets.flat) (via Set dedup). NDB-3.0 `p0=0,mustFix=0, gate-lagging=3` must still have 3 keys, not `none provided`. | Handover §Decisions VALID TICKET KEYS |
| R11 | Dense email rendered deterministically outside LLM (`denseReleaseEmailHtml.js` — Executive Summary AI + Breakdown table + Highlights/Lowlights/NotSet/Gaps). LLM only writes `Release Health` paragraph + `7-Day` asks (`release-health-briefing.md` canonical → `naiService.js:437`). | Handover §Decisions deterministic renderer |

---

## 3. Outstanding Defects to Fix (must all be closed)

### D1 — Human date (`riskIndicator.ts:196`)
**Current:** `reason: `${input.openMustFixTickets} open must-fix ticket(s) and ${daysToPg}d to PG`` produces `-54d to PG`.
**Required:** `reason: `${input.openMustFixTickets} open must-fix ticket(s) and ${Math.abs(daysToPg)} days ${daysToPg < 0 ? 'past' : 'to'} PG date``. Also ensure `buildReleaseSummaryPrompt` header `DAYS_TO_PG` / `COMPUTED_RELEASE_HEALTH_REASON` is already humanized so LLM copies it verbatim. Tests must assert `-54 → 54 days past PG date`, `10 → 10 days to PG date`, `0 → 0 days to PG date`.

### D2 — 7-Day summary enforcement (prompt strictness)
**Current:** System prompt says `every key must be accompanied by its summary from FEATURE BUCKETS` but NDB-3.0 still emitted `for [FEAT-18943], [ERA-67841]` without summaries (4 asks, ticket-only lines). Acceptance criterion failing.
**Required:** Strengthen `RELEASE_SUMMARY_SYSTEM_PROMPT` 7-Day section with absolute rule:
```
⚠️ NEVER output [KEY] without its <summary> on same line. Format is exactly "- [KEY] <summary> — <one-line why/ask detail>". Ticket numbers alone are not useful.
```
Add closing reminder duplication. Validate via offline synthetic test: build prompt for NDB-3.0-like intelligence (3 gate-lagging with summaries) and assert LLM simulation would obey; add `check-action-summary.sh` concept (grep check that prompt contains `Never output [KEY] without its summary`).

### D3 — NDB-3.0 payload trim (AI timeout)
**Current:** `POST /api/ai/release-summary NDB-3.0` → `AI generation timed out` on muse-spark-816b with 31-40 features (compliance 31 dump). `buildReleaseSummaryPrompt` renders every feature in every bucket unbounded.
**Required:** Cap per-bucket rendering to top 8 entries (gate-lagging, blocked, compliance, dark) with trailing `... and N more` line. Prioritize by criticalRisks density / stale age. Compliance bucket (often 31) truncated to 8. Verify capped prompt token count < 3000 chars bucket section. Optionally bump `NAI_REQUEST_TIMEOUT` but payload trim is primary fix.

### D4 — NDB-2.12 count reconciliation
**Current:** Dense `NDB-2.12` `40` vs `14` vs `31` counts diverge (JQL `filter ndb-all` vs `fixVersion` scope). `intelligence.totalFeatures` from `buildReleaseIntelligence` (fixVersion JQL) vs `items.length` from UI `fetchReleaseItemsFromJira` may differ; dense email header used `intelligence.totalFeatures` but table derived from `items`.
**Required:** Align dense `total` deterministically: `total = intelligence.totalFeatures ?? items.length` and ensure breakdown percentages use same denominator; document that `filter ndb-all` (40) is unfiltered vs `fixVersion=NDB-2.12` (14-17) filtered — dense email must use filtered commit scope only. No code change if already consistent; otherwise make `buildDenseReleaseEmailHtml` take `total = intelligence?.totalFeatures || items.length` (already does) and add comment.

### D5 — getWhyLines missing ticket count + checkpointHistory
**Current:** `getWhyLines` only emits `assessment/ptg + narrative` (lines 138-179 denseReleaseEmailHtml.js). Missing `child ticket count` and `checkpointHistory moved N times` per LEARNINGS Dense Yellow/Red Why order.
**Required:** Extend `getWhyLines(item, checkpointHistory?, breakdownMap?)` to emit in order:
1. child ticket count — `N open child tickets` from `breakdownDataMap[item.key]` or `item.breakdown.trulyOpenCount` if available; only when ≥1.
2. date slips — `checkpointHistory[item.key].codeComplete/commitGate/promotionGate` moved N times with weeks delta, derived via `getHistoryForField` pattern; only when moved.
3. data misses with status-update fallback (existing 47780/55664 + narrative regex, keep VP phrasing).
4. QI only post-CG — `QI Not Set` / `QI 0%` flagged only when `phase in [CG Met, PG Met, Shipped]` or `CG already passed`; pre-CG Not Set is normal, suppress.
Add `hasNarrative` regex guard already present; preserve `isDoneCategory` exclusion. Verify with synthetic item: FEAT-16815 Yellow with 3 open children + CG moved twice → first lines are count + slip, not field jargon.

---

## 4. Execution Steps (must execute, not plan)

1. **Fix R7/D1:** Edit `shared/src/services/riskIndicator.ts:196` human date. Build shared (`npm run build` if exists) or verify TS compiles. Run `node --check` equivalent via `tsc --noEmit`.
2. **Fix R6/D2:** Edit `agent-pack/lighthouse/prompts/production/release-health-briefing.md` System Prompt 7-Day section + `apps/delivery-ops/server/services/naiService.js` `RELEASE_SUMMARY_SYSTEM_PROMPT` mirror. Add absolute NEVER line. Verify files in sync (diff canonical vs JS constant).
3. **Fix D3:** Edit `apps/delivery-ops/server/services/naiService.js` `buildReleaseSummaryPrompt` `renderBucket` to cap at 8 per bucket. Add `MAX_BUCKET_LINES=8` constant. Verify truncated output length for NDB-3.0 synthetic (31 compliance → 8 + "... and 23 more").
4. **Fix D5:** Edit `apps/delivery-ops/server/utils/denseReleaseEmailHtml.js` `getWhyLines` + `renderTicketBullet` + `buildDenseReleaseEmailHtml` to accept and use `checkpointHistory` and `breakdownDataMap`. Keep backward compatible (optional params).
5. **Validate R8/R9:** Confirm `sendDenseReleaseVersions.js:63` `emailOnlyToSelf !== false` and `denseReleaseEmailHtml.js:89` `isDoneCategory` guard remain intact; no regression.
6. **Validate R1/R2/R3:** Confirm `ProjectStatusPage.js` still has single AI (`ReleaseSummaryPanel` only, no `ExecPageBriefing`) and `DenseReleaseEmailButton` still hardcodes `emailOnlyToSelf:true` with 480px preview. Confirm legacy `/send-release-versions` untouched.
7. **Synthetic verification (no JIRA token needed):**
   - Unit: `computeReleaseHealthVerdict({openMustFixTickets:3, daysToPg:-54})` → `54 days past PG date`.
   - Unit: `computeReleaseHealthVerdict({daysToPg:10})` → `10 days to PG date`.
   - Unit: `isDoneCategory({fields:{status:{name:'Closed',statusCategory:{name:'Done'}}}})` → true; `hasMissingGate` → false.
   - Unit: `getWhyLines` for Yellow with narrative `Recovery planned in status update: ETA CG+5d` → returns narrative, not `Path to Green not set — check status update`.
   - Unit: `buildReleaseSummaryPrompt` with 31 compliance → capped at 8 + overflow line.
   - Unit: `VALID TICKET KEYS` union includes gate-lagging when p0=0,mustFix=0.
   - File sync: canonical prompt === JS constant (normalized).
8. **Build checks:** `node --check` on edited JS files, `npx tsc --noEmit` on shared if applicable, `npm run lint` if present (non-blocking).

---

## 5. Acceptance Criteria (all must pass)

- [x] Dense preview exists `to: you / cc: ''` with manual PNG footer — verified via `sendDenseReleaseVersions` previewOnly logic + `denseReleaseEmailHtml` footer text.
- [x] Single AI in UI — `What ails the team` removed from `/project-status`.
- [ ] **→ fixed** Every `[KEY]` in `7-Day` has inline `<summary>` — prompt contains `NEVER output [KEY] without its summary on same line` and format `- [KEY] <summary> —`.
- [ ] **→ fixed** Human date — `computeReleaseHealthVerdict` no longer emits `${daysToPg}d to PG`; emits `X days past/to PG date`.
- [ ] **→ fixed** `NDB-3.0` AI fresh — `buildReleaseSummaryPrompt` caps buckets to 8, preventing timeout; no unbounded 31-line dump.
- [x] Done exclusion — `isDoneCategory` guard in `hasMissingGate`.
- [x] Email safety — `emailOnlyToSelf !== false` default true.
- [x] VALID KEYS union — `bucketKeys` includes `Object.values(buckets).flat()`.

Evidence files to generate in `/tmp/delivery-ops-verify/`:
- `human-date.json` — verdict reason assertions
- `prompt-sync.diff` — canonical vs JS prompt diff (empty when in sync)
- `trimmed-payload.json` — NDB-3.0-like bucket capping proof
- `why-lines.json` — getWhyLines synthetic proofs (count→slips→narrative order)
- `valid-keys.json` — union proof

---

## 6. Required Outputs

1. **This file:** `EXECUTION_PROMPT.md` (you are reading it).
2. **Generated deliverable:** Code changes on `feat/dense-release-email` branch (4 files edited, verified).
3. **Requirement-by-requirement validation results:** `/tmp/delivery-ops-verify/VALIDATION.md`.
4. **Updated `SESSION_MASTER_HANDOVER.md`:** With verified results, changes, outstanding issues.
5. **Unresolved defects / limitations:** Explicit blockers (e.g., live NAI/JIRA not reachable without token — synthetic verification used).

---

## 7. Constraints

- Never claim action occurred unless it occurred (e.g., do not claim `POST /api/ai/release-summary NDB-3.0` succeeded live without a token — claim synthetic verification).
- Deliverables over descriptions, evidence over assertions — every checkbox links to a file, log, or test output.
- Do not regress R1-R3, R8-R11 while fixing D1-D5.
- Keep product-agnostic (D1) — no hardcoded product strings.
- Ports fixed 8899/8001 — no fallback.

---

## 8. Validation Command

```bash
node scripts/verify-dense-email.js --synthetic  # or inline node checks per §4.7
node --check apps/delivery-ops/server/services/naiService.js
node --check apps/delivery-ops/server/utils/denseReleaseEmailHtml.js
```

All must exit 0 before closing handover.

