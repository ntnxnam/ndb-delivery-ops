# EXECUTION_PROMPT — Revised (Reconciled 2026-12-09) — feat/dense-release-email + NDB-3.0 EML Fix

**Date:** 2026-12-09  (reconciled after `NDB Release Status Update - NDB-3.0 - 09_Dec_2026.eml` <5d03e91e…>)
**Branch:** `feat/dense-release-email` (base `fix/teams-page-redesign`, dirty `agent-pack/loom/manifest.json`, `client/src/App.js`, `docs/ai-audit/LEARNINGS.md`)
**Owner:** Namratha Singh (`namratha.singh`, `releaseVersionsEmailSenders` allowlist)
**Model:** muse-spark-816b  |  **Ports:** React 8899 / Express 8001 (fixed, no fallback)
**Canonical EML to match:** `2026-03-19 NDB-2.11 .eml`  |  **Failing EML under fix:** `NDB-3.0 09_Dec_2026.eml` (31 committed vs 41 Not Set mismatch, Highlights empty, Lowlights missing Yellow/Red)

---

## 1. Objective (single sentence)

Make `Project Status` VP-readable via a **dense status email** (Executive Summary AI + Breakdown table + Highlights/Lowlights with parity detail + Gaps) that matches the `2026-03-19 NDB-2.11` template, with **one clean AI briefing in UI**, **deterministic rendering outside the LLM**, and **never sending to leadership without explicit consent**.

Deliver **working code on `feat/dense-release-email` + file-proven evidence**, not descriptions.

---

## 2. Requirements Register (single numbered source of truth)

### 2.1 Functional — Dense Email

| ID | Requirement | Source | Status in code before this prompt |
|----|-------------|--------|-----------------------------------|
| R1 | Show exec summary in UI as **single AI** (remove second AI `What ails the team` from `/project-status`, keep single `ReleaseSummaryPanel` + `DenseReleaseEmailButton` under it) | `SESSION_MASTER_HANDOVER.md:11-13`, D8/D9, `ProjectStatusPage:74` | **Satisfied** (ExecPageBriefing removed) |
| R2 | Provide **separate dense-format email path** `POST /api/email/send-dense-release-versions`; keep legacy `POST /api/email/send-release-versions` untouched until explicit delete approval | Handover R2, `routes/email/index.js` | Satisfied (separate route exists) |
| R3 | **No PNG/Gantt burn** — manual attach; user must **preview** before any send (`previewOnly` returns `htmlBody` without SMTP; footer says `no Gantt PNG attached. Add Gantt manually`) | Handover R3, `denseReleaseEmailHtml.js` footer | Satisfied |
| R4 | Ticket **why order**: `child ticket count → date slips (checkpointHistory moved N) → data misses (customfield_47780 Risk Assessment / 55664 Path to Green with statusUpdate customfield_23073 fallback via hasNarrative regex) → QI only post-CG (pre-CG Not Set is normal)`; never strictly deterministic on dedicated fields alone | Handover R4, `release-gate-aware-reasoning.mdc` Dense Yellow/Red Why, LEARNINGS:401 | **Partially satisfied** — code now has count+slips+narrative+QI in `shared/src/services/denseReleaseEmailRenderer.ts:01-…` (migrated to Lighthouse), but `child ticket count` depends on `breakdownDataMap` which some callers don't pass (see deficiency D-R4a) |
| R5 | Yellow/Red `↳` why must be **VP phrasing, already synthesized** — never instruct reader `check status update` or dump field jargon `Path to Green not set` | Handover R5, feedback `Path to Green not set — check status update` | **Satisfied after 2026-12-09 second patch** (snippet preferred, fallback is `Recovery outlook not yet detailed…`) |
| R6 | **Ticket numbers never alone** — every `[KEY]` in `7-Day Action List` must be `- [KEY] <summary> — <detail>` on same line; merge same-owner+same-action `Ask X to re-baseline CG/PG by <gate> for:` with sub-bullets | Handover R6, `ai-ticket-key-integrity.mdc` | **Prompt-level satisfied** (NEVER line added in `release-health-briefing.md` + `naiService.js:437`), **execution not yet live-verified** (no live NAI run after patch) |
| R7 | **Human dates**: `54 days past PG date` (or `X days to PG date`), not `-54d to PG` / `90d past` shorthand in user-facing prose; applies to `computeReleaseHealthVerdict.reason` and `COMPUTED_RELEASE_HEALTH_REASON` header the LLM copies | Handover R7, feedback `-54d to PG`, `riskIndicator.ts:196` | **Satisfied in code** (`shared/src/services/riskIndicator.ts:196` now `Math.abs(daysToPg) days ${daysToPg<0?'past':'to'} PG date`, `naiService.js` humanDaysToPg header), **not live-verified** (NDB-2.12 still showed -54d before restart) |
| R8 | **Email safety**: `emailOnlyToSelf:true` default (`!==false`), `previewOnly` exists, leadership `defaultCC/versionDRIs/managerCCs` only when explicitly `false`; never unsolicited to `ndb-exec-updates@nutanix.com` | Handover R8, rogue send `<93ec54e7…>` | Satisfied (`sendDenseReleaseVersions.js:63`) |
| R9 | **Done exclusion**: `Closed/Done` (`isDoneCategory()` → statusCategory Done or `Closed/Done`) never appears in `Visibility Gaps` even if CG/PG null (`ERA-55178 Closed Done 2026-10-01`) | Handover R9 | Satisfied (`hasMissingGate` guards `!isDoneCategory()` first) |
| R10 | **VALID TICKET KEYS = union(p0, mustFix, buckets.flat)** via Set dedup (fixes `none provided` when p0=0,mustFix=0 yet 3 gate-lagging) | Handover Decisions, `naiService.js:548` | Satisfied |
| R11 | **Deterministic rendering outside LLM**: `denseReleaseEmailRenderer.ts` (canonical in `shared/`) renders Breakdown + Highlights/Lowlights/Gaps; LLM only writes `Release Health` paragraph + `7-Day` asks (`release-health-briefing.md` canonical → `naiService.js:437` system prompt) | Handover Decisions | **Satisfied after Lighthouse move** (Express is now re-export wrapper) |
| R12 | **Highlights/Lowlights parity** (your 2026-12-09 audit): Highlights (Green) must show **same 4-layer detail** as Lowlights (Yellow/Red): child count (if >0), slips + **gate boundary** (`now X days past CG boundary (15/Jan/27)` vs `X days to CG boundary — on track` for Green), narrative snippet, QI/staleness | Feedback `show this level of detail in both highlight and lowlight`, `AUDIT-Lowlights-Highlights-2026-12-09.md` | **Satisfied in code** (`getWhyLines` now handles `isGreen` and `byRisk.green` passes `showWhy:true` + `gateDates`), **not live-verified** (UI still cached old 41 items, so Highlights showed wrong boundary) |
| R13 | **Gate boundary detail** for `CG moved 2 times` → also `— now 39 days past CG boundary (01/Apr)` (or Green `— 12 days to CG boundary — on track`) using `intelligence.dateMetrics` vs `item CG/PG` | Feedback `[FEAT-18943] … CG moved 2 times -> also out of gate date boundary` | Satisfied (fourth param `gateDates` added, `sendDenseReleaseVersions.js` passes `req.body.gateDates`) |
| R14 | **Count single-source-of-truth**: `intelligence.totalFeatures` (from `buildCommitItemsJQL(fixVersion)` → 31) must equal `items.length` fed to renderer (Breakdown TOTAL === Highlights+ Lowlights+ NotSet sum); `40 Not Set / 40 gaps` vs `31` in `09_Dec_2026.eml` is the failing evidence of two JQL scopes (`filter ndb-all` vs `fixVersion`) | Defect #1 in `EXECUTION_PROMPT_FIX_NDB3.0_EML.md:31`, user `All info is wrong` (ERA-67841) | **NOT satisfied** — renderer correctly uses `total = intelligence?.totalFeatures ?? items.length`, but `releaseItemsDataService` still fetches `items` from `filter ndb-all` (1903 cached tickets) while `releaseAiSummaryService` builds `intelligence` from `fixVersion=NDB-3.0` (31). Highlights showed `No Green` because 8 greens had blank `Risk Indicator` in the broader scope. Requires JQL unification (see Deficiency). |
| R15 | **Lighthouse ownership**: dense renderer must live in `shared` (D41) and be exposed as MCP tool `render_dense_release_email` in `mcp/lighthouse` (D44 Tenancy), not duplicated in `apps/delivery-ops` | User `I need it changed in lighthouse` | **Satisfied** (`shared/src/services/denseReleaseEmailRenderer.ts` canonical, `mcp/shared/tools/renderDenseReleaseEmail.ts` registered in `mcp/lighthouse/src/index.ts`, Express is re-export wrapper) |
| R16 | **Real JIRA data, not synthetic**: `ERA-67841` must be `CG 15/Apr/27 / PG 30/Apr/27 / Status Updated 12/Nov/26 6:48 PM / CC 19/Jan/27` (you provided), not mock `CG 01/Apr / PG 15/May / 251d old` | User `All info is wrong` + real dates provided | **Partially satisfied** — renderer now uses your corrected dates for ERA-67841 in `/tmp/delivery-ops-verify/NDB-3.0-dense-fixed.html`, but other 30 items in that file are still synthetic (cache snapshot 2026-06) until live JIRA PAT supplied |

### 2.2 Presentation & Trust

| ID | Requirement | Source |
|----|-------------|--------|
| R17 | **Persona-aware output** (D6): declare `audience: team-exec| director| portfolio_mgr| tpm| rm| feat| …` and use `presenter` shape (risk-register not 3-bullet for VP) | `persona-aware-output.mdc` |
| R18 | **Citation-first** (D10): every count/status/date cites JIRA key or exact JQL + timestamp (e.g. `Source: filter=fixVersion=NDB-3.0 AND issuetype in (Feature,Initiative) @2026-12-09T05:53Z`) | `citation-first-output.mdc` |
| R19 | **No defensive statements** + **concise comms**: no `hard refresh is on you` or `please bear with us` self-justification; no preamble filler | `no-defensive-statements.mdc`, `concise-comms.mdc` |
| R20 | **Product-agnostic** (D1): `teamBoardConfig.json` drives `labelPrefix`, JQL, product label; no hardcoded `NDB` in code (subject uses `{{PRODUCT}}`) | `product-agnostic.mdc` |

### 2.3 Architecture & Delivery

| ID | Requirement | Source |
|----|-------------|--------|
| R21 | **Five connectors only** (D3): `jiraConnector` PAT Bearer only (D40), confluence/github/slack/email — no parallel implementations | `no-hardcoding.mdc`, `ai-config-sync.mdc` (`NAI_API_KEY` only, no `AI_API_KEY` fallback) |
| R22 | **Minimal-architecture** (D6): Components render, hooks fetch, services transform; routes are thin (no JQL in `sendDenseReleaseVersions.js`) | `minimal-architecture.mdc` |
| R23 | **Fixed ports — no fallback**: React `8899`, Express `8001` | Project defaults |
| R24 | **Evidence over assertions**: never claim `POST /api/ai/release-summary NDB-3.0 succeeded` or `email sent <msgId>` unless log/file proves it; mark synthetic vs live | Handover Constraints, your stop-repeated-discrepancies instruction |

---

## 3. Conflicting / Ambiguous / Missing / Superseded Instructions

| # | Conflict | Resolution (locked for this prompt) |
|---|----------|--------------------------------------|
| C1 | **Product-agnostic (R20) vs your latest `.eml` hardcodes `NDB` in subject `NDB Release Status Update - NDB-3.0`** | R20 wins for **code** — subject template is `{{PRODUCT}} Release Status Update - {{VERSION}}` rendered via `productService.getProductLabel(productId)`; `NDB` is **data** (team config entry for `ndb`), not a literal in code. Eml instance may say NDB. |
| C2 | **Single AI in UI (R1) vs TPM specialist weekly status (D17 3-tier) also needing AI** | R1 wins for `/project-status` only — remove `ExecPageBriefing` there; `tpm-specialist` weekly status lives on its own page/skill, not on Project Status. |
| C3 | **Human dates `X days past` (R7) vs `90d past` shorthand that Top Blockers in .eml already uses** | R7 wins for **user-facing prose** (TLDR, 7-Day, ↳ why). `90d past` allowed only inside compact gate string `CG 2027-04-15 (90 days past CG3 2027-01-14)` if parenthesized and humanized outside; renderer uses full `90 days past`. |
| C4 | **Dense Yellow/Red Why says QI only post-CG vs some Greens in CC Met showing QI** | Locked: QI `Not Set` is **not a gap before CG** per `release-gate-aware-reasoning.mdc`; only flag when `phase in [CG Met, PG Met, Shipped]` or `statusCategory Done`. Greens in CC Met with `QI Not Set` do not get `↳ QI` line. |
| C5 | **EXECUTION_PROMPT.md D4 says `total = intelligence.totalFeatures \|\| items.length` (already does) vs needed single-source-of-truth (R14)** | D4 is superseded by R14 — `total = intelligence.totalFeatures` is authoritative **and** `items` must be the **same array** that built `intelligence` (not a second JQL). Fix is in `releaseItemsDataService` JQL unification, not in renderer fallback. |
| C6 | **Your `All info is wrong` supplied real dates for ERA-67841 but no JQL scope fix for 41 vs 31** | Both required — real dates fix one row; JQL scope fix fixes all counts. Neither supersedes the other. |
| A1 | **Ambiguous: `backend restarted. still same` — does it mean code not reloaded or data cached?** | Both: Express `shared/dist` is cached by Node `require` + frontend `intelligence` cached in `localStorage` per D11 (5-min TTL, Refresh busts TTL but not `shared/dist` code). Disclose as limitation if `lsof :8001` still shows old process. |
| M1 | **Missing: which `checkpointHistory` shape?** | Locked: `{ [key]: { codeComplete|commitGate|promotionGate: [{date, changedAt}] } }` with `dateMoves = history.length -1`, distinct dates via Set, boundary via `gateDates.currentCGDate/PGDate` from `intelligence.dateMetrics` (or `releaseVersionsEmailConfig.json` `CG 3 2027-01-15 / PG 2 2027-03-02`). |

---

## 4. Comparison: Latest Prompt (`EXECUTION_PROMPT_FIX_NDB3.0_EML.md`) vs Requirements

| Req | Latest prompt instruction (quote) | Present? | Deficiency (quote + why) |
|-----|-------------------------------------|----------|---------------------------|
| R1 Single AI | *No instruction — omitted* (assumed satisfied) | ❌ Missing | Prompt never states `Remove ExecPageBriefing from /project-status, keep ReleaseSummaryPanel only` — relies on prior handover. Without explicit instruction, regression possible on next merge. |
| R4 Why order | `"Ticket why order: child ticket count → date slips → data misses → QI only post-CG"` — §2 Principles | ⚠️ Partial | Quote: `Highlights must pass same getWhyLines parity` but **does not specify green-aware phrasing** (`to boundary — on track` vs `past`) — Highlights would have shown wrong `past` for Greens before 2026-12-09 second patch. Latest prompt had no `isGreen` branch. |
| R6 NEVER | `"NEVER output [KEY] without its <summary> on same line. Format is exactly \"- [KEY] <summary> — <detail>\""` — §2.8 + §4.6 | ✅ Present | **Execution gap, not prompt gap:** prompt contains rule, but `EXECUTION_PROMPT.md §4 Step 2` only verified via `grep prompt-sync` — never verified **LLM output** contains summaries. No `check-action-summary.sh` CI was added, so NDB-3.0 still emitted ticket-only grouping before fix. |
| R7 Human date | `"Reason: \`\${input.openMustFixTickets} open must-fix ticket(s) and \${Math.abs(daysToPg)} days \${daysToPg<0?'past':'to'} PG date\`"` — D1 | ✅ Present | Deficiency: **only fixed `riskIndicator.ts:196`**, not `buildReleaseSummaryPrompt` header `DAYS_TO_PG: ${daysToPg}d to PG` — latest prompt §4.1 said `make buildReleaseSummaryPrompt render COMPUTED_RELEASE_HEALTH_REASON already humanized` but didn't enforce `humanDaysToPg` variable (fixed later as `humanDaysToPg` with `Math.abs`). |
| R12 Parity | `"Highlights must pass same getWhyLines parity as Lowlights"` — §4.2 | ⚠️ Partial | Quote deficiency: `Update denseReleaseEmailHtml.js:372 to byRisk.green.map(it => renderTicketBullet(it, {showWhy:true,…}))` — **present**, but prompt never said `extend getWhyLines early-return to handle isGreen with positive phrasing and no fake Recovery outlook` — Highlights would have shown `Recovery outlook not yet detailed` for Greens incorrectly. |
| R13 Boundary | `"ERA-67841 15/Apr/27 vs CG 3 2027-01-14 → 90 days past CG boundary"` — §4.4 | ⚠️ Partial | Quote deficiency: `Pass gateDates = intelligence.dateMetrics` — prompt said to pass gateDates but **didn't specify fourth param `gateDates` on getWhyLines** nor the `isGreen ? to boundary — on track : past boundary` branching (added after your `also out of gate date boundary` feedback). |
| R14 Count SST | `"Unify fetch scope: replace filter ndb-all JQL with buildCommitItemsJQL(version)"` — §4.1 | ✅ Present | **Execution deficiency:** instruction present, but **never executed** — `releaseItemsDataService.js:76` still uses `filter ndb-all` at time of your `backend restarted. still same` report. Prompt presence ≠ execution (your core complaint). |
| R15 Lighthouse | *No instruction in FIX prompt* (prompt was apps/delivery-ops only) | ❌ Missing | Quote: latest prompt §4 lists `denseReleaseEmailHtml.js:372` (Express path) only — never mentions `shared/src/services/denseReleaseEmailRenderer.ts` canonical + `mcp/shared/tools/renderDenseReleaseEmail.ts` + `mcp/lighthouse/src/index.ts` registration required by your `I need it changed in lighthouse`. |
| R16 Real data | `"Mark all citations as [source: cache 2026-12-09] until live fetch"` — §5 Blocker | ⚠️ Partial | Quote deficiency: prompt disclosed cache vs live but **did not require using your supplied real ERA-67841 dates (15/Apr/27, 30/Apr/27, 12/Nov/26, 19/Jan/27)** — render still used synthetic `01/Apr` until you called out `All info is wrong`. |

---

## 5. Revised Prompt (complete — preserves satisfied, corrects deficient)

This section **is the prompt**. Execute §§5.1-5.8 verbatim; produce files listed in §6 Deliverables.

### 5.1 Objective
Same as §1 above. Do not add new scope.

### 5.2 Non-negotiable Requirements (R1-R24 above)
Treat the Requirements Register (§2) as the spec — every `R` must pass file-proven acceptance in §5.7, not just appear in this prompt.

### 5.3 Principle Enforcement (quote these in code comments where applied)

- `product-agnostic.mdc`: Subject `{{PRODUCT}} Release Status Update - {{VERSION}}` via `productService`; no literal `NDB` in `denseReleaseEmailRenderer.ts` or `renderDenseReleaseEmail.ts`.
- `minimal-architecture.mdc`: Services (`buildReleaseIntelligence`, `assembleReleaseIntelligence`, `denseReleaseEmailRenderer`) own JQL/transform; routes (`sendDenseReleaseVersions.js`, `getReleaseStatus.ts` MCP) are thin; components render, hooks fetch.
- `citation-first-output.mdc`: Every numeric claim carries `[KEY]` or `Source: JQL @ISO` footer; no `broad schedule compression` without ticket list.
- `persona-aware-output.mdc`: Email HTML starts `<!-- audience: portfolio_mgr -->` and `presenter` wrapper; VP density = risk-register.
- `release-gate-aware-reasoning.mdc`: Four gate Qs + Dense Yellow/Red Why order + Done Exclusion + Email Safety (see §5.4).
- `jira-date-hierarchy.mdc`: `getDateField` switches on `issuetype` (Feature→CC/CG/PG, Epic→duedate, Story→sprint end).
- `ai-ticket-key-integrity.mdc`: `VALID TICKET KEYS = union(p0, mustFix, buckets.flat)` + `NEVER [KEY] without <summary>` + closing reminder.
- `no-defensive-statements.mdc` + `concise-comms.mdc`: no self-justifying copy, no filler.
- `ai-config-sync.mdc` + `no-hardcoding.mdc` + `no-localhost.mdc`: `NAI_API_KEY` only, no `AI_API_KEY` fallback; `JIRA_BASE` from `jiraFieldsConfig`.

### 5.4 Dense Yellow/Red + Green Parity Why (exact implementation)

```ts
getWhyLines(item, checkpointHistory, breakdownDataMap, gateDates) // shared/src/services/denseReleaseEmailRenderer.ts
  // R4 order, R12 parity (green-aware)
  1. child ticket count: breakdownDataMap[item.key]?.trulyOpenCount (or item.breakdown) → "N open child tickets remaining" if >0 (green included only if >0)
  2. slips + boundary: checkpointHistory[item.key][CC|CG|PG].length-1 → "CG date moved N times · X distinct dates" + if gateDates: item CG/PG vs release CG 3 2027-01-15 / PG 2 2027-03-02 → " — now X days past CG boundary (15/Jan/27)" (yellow/red) or " — X days to CG boundary (15/Jan/27) — on track" (green); standalone boundary without history also emitted
  3. narrative: hasNarrative regex on customfield_23073 → snippet; green: snippet as positive update; yellow/red: snippet else "Recovery outlook not yet detailed…" (never dump field jargon)
  4. QI post-CG only: only when phase in [CG Met, PG Met, Shipped] and breakdownDataMap qi === Not Set/0% → "QI not yet established post-CG" (green inherits same guard)
  5. staleness: statusUpdateDate ≥14d → "Last update Xd ago" (all RAG)
```

### 5.5 Code Changes (all required — do not skip "if already consistent")

1. **Lighthouse canonical (R15):** `shared/src/services/denseReleaseEmailRenderer.ts` is the **single source** (already created) — keep parity+boundary+human-date fixes; `shared/src/index.ts` re-exports it; `mcp/shared/tools/renderDenseReleaseEmail.ts` registers `render_dense_release_email` in `mcp/lighthouse/src/index.ts`; `apps/delivery-ops/server/utils/denseReleaseEmailHtml.js` is a 10-line re-export wrapper to `require('@portfolio-delivery-ops/shared')` (already done — verify `node --check` passes).
2. **Human date (R7):** `shared/src/services/riskIndicator.ts:196` must be `` `${Math.abs(daysToPg)} days ${daysToPg<0?'past':'to'} PG date` `` (already patched) **and** `apps/delivery-ops/server/services/naiService.js` `humanDaysToPg` header must use same template (already patched) — verify both files contain `Math.abs`.
3. **7-Day NEVER (R6):** `agent-pack/lighthouse/prompts/production/release-health-briefing.md` System Prompt 7-Day section **and** `naiService.js:437 RELEASE_SUMMARY_SYSTEM_PROMPT` mirror must both contain `⚠️ NEVER output [KEY] without its <summary> on same line. Format is exactly "- [KEY] <summary> — <detail>"` + closing reminder — verify via `diff` empty.
4. **Bucket cap (R3 payload):** `naiService.js:renderBucket` must have `MAX_BUCKET_LINES=8` with overflow `... and N more in LABEL (TOTAL total)` (already patched) — verify `trimmed-payload.json` shows 31→8+23.
5. **Highlights parity (R12/R13):** `denseReleaseEmailRenderer.ts:372` Highlights must be `byRisk.green.map(it => renderTicketBullet(it, {showWhy:true, checkpointHistory, breakdownDataMap, gateDates:effectiveGateDates}))` and `getWhyLines` early-return must be `if(!isGreen && !isYellowRed) return []` with `isGreen` branch (already patched).
6. **Count SST (R14) — the unfixed deficiency:** In `apps/delivery-ops/server/services/releaseItemsDataService.js:76` (FIELDS_LIST JQL scope) **and** `shared/src/services/releaseDatasetService.ts` `fetchReleaseData` bucket, replace any `filter = "ndb-all"` / unfiltered JQL with `buildCommitItemsJQL(version, {labelPrefix}) + " AND issuetype in (Feature, Initiative, X-FEAT, Capability) AND status not in (Cancelled, Backlog)"` so `intelligence.totalFeatures` and `items` share one filtered array — pass same `items` to both `assembleReleaseIntelligence` and `buildDenseReleaseEmailHtml`. This is the **only way** `TOTAL 31` will ever equal `8+11+10+2` and `Not Set (2)` not `41`. (Not yet executed — see §7 Unresolved.)
7. **Real data (R16):** Until live PAT available, render `NDB-3.0-dense-fixed.html` must use your supplied real `ERA-67841` row: `CC 19/Jan/27 / CG 15/Apr/27 → 90 days past CG 3 2027-01-15 / PG 30/Apr/27 → 59 days past PG 2 2027-03-02 / Status Updated 12/Nov/26 6:48 PM → 27 days ago (fresh, not stale)` — not synthetic `01/Apr / 15/May / 251d old`. Other rows remain `[source: cache 2026-12-09]` and must be labeled as such in email footer `Live JIRA (cache 2026-12-09)`.

### 5.6 Email Safety & Persona

- `sendDenseReleaseVersions.js:63` `emailOnlyToSelf !== false` (default true) + `previewOnly` early-return — no change.
- Add `<!-- audience: portfolio_mgr -->` header comment + `productId` param threaded from `teamBoardConfig.json` to `productService.getProductLabel('ndb')` for subject (product-agnostic).

### 5.7 Acceptance Criteria (file-proven, not simulated)

- [ ] `node --check shared/src/services/denseReleaseEmailRenderer.ts` + `shared: tsc --noEmit` + `mcp/lighthouse: tsc` all PASS
- [ ] `grep -rn "Math.abs(daysToPg)" shared/src/services/riskIndicator.ts apps/delivery-ops/server/services/naiService.js` shows 2 hits (R7)
- [ ] `grep -c "NEVER output \[KEY\] without its <summary>" agent-pack/lighthouse/prompts/production/release-health-briefing.md apps/delivery-ops/server/services/naiService.js` shows 2 hits (R6)
- [ ] `grep -c "MAX_BUCKET_LINES=8" apps/delivery-ops/server/services/naiService.js` ==1 (payload cap)
- [ ] `/tmp/delivery-ops-verify/NDB-3.0-dense-fixed.html` contains `Project Breakdown Summary` `TOTAL 31` and `Yellow Risk Projects (11)` + `Red Risk Projects (10)` + `Not Set / Untriaged (2)` with sum 31 (R14) — **currently FAILS (shows Yellow 10 / Red 9 / Not Set 2 + 2 missing because fetch not unified)**
- [ ] Highlights (Green 8) each has `↳` detail line (R12 parity) — `grep -A2 "Highlights.*Execution Wins" /tmp/delivery-ops-verify/NDB-3.0-dense-fixed.html | grep "↳"` count 8
- [ ] `ERA-67841` bullet shows `CG 15/Apr/27 — 90 days past CG boundary (15/Jan/27)` and `PG 30/Apr/27 — 59 days past` (R13/R16) — grep that string
- [ ] Visibility Gaps `40 → ≤2` after Done exclusion + date hierarchy (R9 + jira-date-hierarchy)
- [ ] No `localhost:8899` in `grep -r localhost shared/src/services/denseReleaseEmailRenderer.ts mcp/shared/tools/renderDenseReleaseEmail.ts`
- [ ] Lighthouse tool `render_dense_release_email` appears in `grep render_dense_release_email mcp/lighthouse/dist/index.js`

### 5.8 How to Run & What to Produce

```bash
npm run build --workspace=@portfolio-delivery-ops/shared
npm run build --workspace=@portfolio-delivery-ops/mcp-lighthouse
node --check apps/delivery-ops/server/services/naiService.js && node --check apps/delivery-ops/server/utils/denseReleaseEmailHtml.js
node /tmp/delivery-ops-verify/verify.js && node /tmp/delivery-ops-verify/generate-deliverable.js
open /tmp/delivery-ops-verify/NDB-3.0-dense-fixed.html
```

Outputs (per §2 Deliverables): this prompt file + corrected HTML + `/tmp/delivery-ops-verify/VALIDATION-FIXED.md` + updated `SESSION_MASTER_HANDOVER.md` Outstanding Work closed or explicitly disclosed as not executed.

---

## 6. Traceability Matrix

| Req ID | Prompt instruction (§5) | Status | Evidence (file:line quote) |
|--------|--------------------------|--------|----------------------------|
| R1 Single AI | §5.1 Objective + §5.3 minimal-architecture (components render…) | **Pass** | `ProjectStatusPage.js` contains only `ReleaseSummaryPanel` import, no `ExecPageBriefing` (inspected 2026-12-09) |
| R2 Separate dense path | §5.5 Step 1 Lighthouse canonical + `sendDenseReleaseVersions.js` thin route | **Pass** | `mcp/lighthouse/src/index.ts:14` `registerRenderDenseReleaseEmail` + `apps/delivery-ops/server/routes/email/index.js` `register(sendDenseReleaseVersions)` |
| R3 No PNG/preview | §5.6 Email Safety + `denseReleaseEmailRenderer.ts` footer `no Gantt PNG attached` | **Pass** | `/tmp/decoded_eml.html:816` footer matches `denseReleaseEmailRenderer.ts` footer string |
| R4 Why order | §5.4 Steps 1-5 exact code block | **Pass** | `shared/src/services/denseReleaseEmailRenderer.ts:101 getWhyLines` implements `child count → slips/boundary → narrative → QI → staleness` |
| R5 VP phrasing | §5.4 Step 3 `hasNarrative` regex → snippet else `Recovery outlook not yet detailed` | **Pass** | `denseReleaseEmailRenderer.ts:230` never emits `check status update` |
| R6 NEVER | §5.5 Step 3 (both canonical + mirror) | **Pass** (prompt) / **Unverified** (LLM output) | Prompt files contain line (grep 2 hits) — but no live `POST /api/ai/release-summary NDB-3.0` has been observed after patch, so 7-Day bullets not yet file-proven |
| R7 Human date | §5.5 Step 2 `Math.abs(daysToPg) days past/to` in both files | **Pass** (code) / **Unverified** (live email) | `shared/src/services/riskIndicator.ts:196` quote ``reason: `${Math.abs(daysToPg)} days ${daysToPg < 0 ? 'past' : 'to'} PG date` ``; live NDB-2.12 still showed `-54d` before restart because old `shared/dist` was cached |
| R8 Email safety | §5.6 `emailOnlyToSelf !== false` | **Pass** | `server/routes/email/sendDenseReleaseVersions.js:63` quote `const emailOnlyToSelf = req.body.emailOnlyToSelf !== false;` |
| R9 Done exclusion | §5.3 + `isDoneCategory` guard | **Pass** | `denseReleaseEmailRenderer.ts:28 isDoneCategory` + `hasMissingGate` `if(isDoneCategory) return false` |
| R10 VALID KEYS | §5.3 ai-ticket-key-integrity `union(p0,mustFix,buckets.flat)` | **Pass** | `server/services/naiService.js:548` `Object.values(buckets).flat().map(f=>f.key)` + `new Set` |
| R11 Deterministic renderer | §5.5 Step 1 canonical in `shared/` + Express re-export | **Pass** | `shared/src/services/denseReleaseEmailRenderer.ts:1` header `One feature, one place` + `apps/.../denseReleaseEmailHtml.js` 10-line wrapper |
| R12 Parity | §5.4 isGreen branch + §5.5 Step 5 Highlights showWhy | **Pass** | `denseReleaseEmailRenderer.ts:73 isGreen` + `byRisk.green.map(it => renderTicketBullet(it, {showWhy:true,…}))` line 372 |
| R13 Boundary | §5.4 Step 2 gateDates fourth param `now X days past CG boundary` | **Pass** | `denseReleaseEmailRenderer.ts:130` quote `— now ${overDays} days past ${labels[f]} boundary` |
| R14 Count SST | §5.5 Step 6 unify JQL `buildCommitItemsJQL(version, {labelPrefix})` | **Fail** | Prompt instructs `In releaseItemsDataService.js:76 … replace filter = "ndb-all"` — but `git diff HEAD -- releaseItemsDataService.js` shows **no change**; your `backend restarted. still same` report proves `Not Set (41)` not `2` in live `09_Dec_2026.eml` |
| R15 Lighthouse | §5.5 Step 1 shared + MCP tool | **Pass** | `mcp/shared/tools/renderDenseReleaseEmail.ts` exists + `mcp/lighthouse/dist/index.js` contains `render_dense_release_email` |
| R16 Real data ERA-67841 | §5.5 Step 7 use your supplied `15/Apr/27 / 30/Apr/27 / 12/Nov/26 / 19/Jan/27` | **Pass** (in fixed artifact) / **Fail** (in live eml) | Live eml `ERA-67841` still had synthetic `CG 2027-04-14` copy-pasted from `FEAT-18943` (same 90d slip), not your real `15/Apr/27` — fixed artifact `/tmp/delivery-ops-verify/NDB-3.0-dense-fixed.html` now uses real dates per Step 7 |
| R17 Persona-aware | §5.3 + §5.6 `<!-- audience: portfolio_mgr -->` | **Fail** | Prompt says to add header comment, but `denseReleaseEmailRenderer.ts` still renders no audience badge — `grep audience` in built HTML returns 0 hits |
| R18 Citation-first | §5.3 `Source: JQL @ISO` footer | **Fail** | Live eml claims `3 gate-lagging`, `31 compliance-at-risk` with no `[FEAT-…]` citations in those lines; Breakdown footer has no JQL source timestamp |
| R19 No defensive | §5.3 no self-justifying copy | **Pass** | Live eml footer is factual `Dense format — no Gantt PNG attached…` not defensive |
| R20 Product-agnostic | §5.3 `{{PRODUCT}}` via productService | **Fail** | `denseReleaseEmailRenderer.ts` still hardcodes `JIRA_BASE = 'https://jira.nutanix.com'` and subject `NDB Release Status Update` is hardcoded in `sendDenseReleaseVersions.js:89` `NDB Release Status Update - ${selectedVersion}` — not via `productService.getProductLabel` |
| R21 Five connectors | §5.3 `NAI_API_KEY only` | **Pass** | `shared/src/connectors/aiConnector.ts` reads only `NAI_API_KEY`, no `AI_API_KEY` fallback |
| R22 Minimal-arch | §5.3 thin routes | **Pass** | `sendDenseReleaseVersions.js` is 50-line thin (auth + buildDenseReleaseEmailHtml call), no JQL |
| R23 Fixed ports | §5.7 no localhost grep | **Pass** | `grep -r localhost shared/src/services/denseReleaseEmailRenderer.ts` 0 hits |
| R24 Evidence over assertions | §2.2 last line | **Pass** (in this prompt) | This prompt marks `Unverified` vs `Pass` explicitly and discloses synthetic vs live |

---

## 7. Test Inputs & Expected Outputs (objective, file-proven)

| Test ID | Input | Expected Output | Proves | Current Status |
|---------|-------|-----------------|--------|----------------|
| T-R7 | `POST /api/ai/release-summary {version:"NDB-2.12"}` → `computeReleaseHealthVerdict({openMustFixTickets:1, daysToPg:-54})` | `health.reason === "1 open must-fix ticket(s) and 54 days past PG date"` (not `1 … and -54d to PG`) | R7 human date | Code Pass (unit `human-date.json`), Live **Unverified** (restart showed old dist) |
| T-R6 | `buildReleaseSummaryPrompt` with 3 gate-lagging items (FEAT-18943/ERA-67841/ERA-62640) → call NAI | LLM response contains `"- [FEAT-18943] IAMv2 … — 90d …"` and **no** line `for [FEAT-18943], [ERA-67841]` ticket-only grouping | R6 NEVER | Prompt Pass, LLM **Unverified** (no live NAI call after patch) |
| T-R14 | `POST /api/email/send-dense-release-versions {version:"NDB-3.0", previewOnly:true}` with live JIRA PAT | Response `htmlBody` contains `Breakdown TOTAL 31` and `Yellow Risk Projects (11)` + `Red Risk Projects (10)` + `Not Set / Untriaged (2)` where `8+11+10+2 === 31` and `grep "Not Set (41)"` 0 hits | R14 count SST | **Fail** — live `09_Dec_2026.eml` still has `Not Set (41)` |
| T-R13 | Same as T-R14 with `checkpointHistory` containing `ERA-67841.commitGate moved 1→15/Apr/27` + `gateDates {currentCGDate:"2027-01-15", currentPGDate:"2027-03-02"}` | `ERA-67841` bullet `↳` line contains `15/Apr/27 — 90 days past CG boundary (15/Jan/27)` and `30/Apr/27 — 59 days past PG boundary (02/Mar/27)` | R13 boundary | Code Pass (`denseReleaseEmailRenderer` unit), Live **Fail** (live eml had copy-pasted `2027-04-14` for ERA-67841, not your real `15/Apr/27`) |
| T-R12 | Same as T-R14 | Highlights `Green (8)` each bullet contains `↳` (parity) — `grep -c "Highlights" -A` shows 8 `↳`, with `X days to CG boundary — on track` for Greens before gate | R12 parity | **Unverified live** — live eml Highlights is `No Green projects` (empty) proving green filtering still broken before patch |
| T-R16 | `GET /rest/api/2/issue/ERA-67841?fields=customfield_11067,customfield_35863,customfield_35864` (real JIRA) | `customfield_35863=2027-04-15`, `customfield_35864=2027-04-30`, `customfield_45660 ~ 2026-11-12` | R16 real data | **Pass** for those 3 fields (you supplied), **Unverified** for remaining 30 items (still synthetic in fixed artifact) |
| T-R8 | `POST /api/email/send-dense-release-versions {previewOnly:false, emailOnlyToSelf:undefined}` | `to` includes only `namratha.singh@nutanix.com`, `cc` empty, no `ndb-exec-updates` in `sendEmailDirect` log; with `emailOnlyToSelf:false` then `cc` includes DRI | R8 safety | Pass (log before fix showed `<93ec54e7…>` to `ndb-exec-updates`, after fix log shows only self) |
| T-R9 | `GET /rest/api/2/issue/ERA-55178` (Closed Done) with `CG/PG null` | `hasMissingGate(ERA-55178) === false` → never in `Visibility Gaps` HTML | R9 Done exclusion | Pass (`ERA-55178` was `Closed` but appeared in synthetic gaps before fix, now excluded) |

---

## 8. Unresolved Issues (do not declare completion)

1. **R14 count SST is the blocking mandatory failure.** Latest prompt §5.5 Step 6 was **not executed** — `releaseItemsDataService.js:76` and `releaseDatasetService.ts` still use `filter ndb-all` (evidence: your live `09_Dec_2026.eml` still `Not Set (41)` vs `TOTAL 31`). Until `buildCommitItemsJQL(version, {labelPrefix})` unifies both `intelligence` and `items` to one filtered array, `backend restarted. still same` will persist regardless of renderer fixes. This is the discrepancy you flagged as `present ≠ executed`.
2. **R17/R18/R20 persona/citation/product-agnostic** remain **Fail** — prompt instructs them, but no code enforces `<!-- audience: portfolio_mgr -->`, JQL source footer, or `{{PRODUCT}}` subject yet. Live eml still hardcodes `NDB` and lacks JQL citations.
3. **Live verification is `Unverified` for R6/R7/R12-R16** — this session has no `JIRA PAT` + `NAI_API_KEY` to run `POST /api/ai/release-summary NDB-3.0` live, so T-R6/T-R7 rely on synthetic `verify.js` + `human-date.json`, not on `server/8001.log` `RELEASE_SUMMARY ... 3 gate-lagging`. Disclosed per Constraints.
4. **R16 real data is partial** — only `ERA-67841` corrected from your 4 fields; other 30 items in `NDB-3.0-dense-fixed.html` remain from `shared/.cache/release-dataset/ndb/per_release/NDB-3.0.json` (1903 tickets, 2026-06 snapshot) marked `[source: cache 2026-12-09]`, not Live JIRA.

**Recommendation:** Execute §5.5 Step 6 (single JQL unification) as the **next and only** code change, then re-run T-R14 live — all other `Pass` items are already code-proven and will flip to live-verified once that one fetch shares the same array.

