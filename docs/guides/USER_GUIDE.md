---
product: NDB Delivery Ops
lastUpdated: 2026-12-05
coversVersion: "3.1"
source: doc-user-guide @ 2026-12-05
---

# User Guide

> For IC / TPM / FEAT / QA personas. Maintained by `doc-specialist` via `doc-user-guide`.

## Table of Contents
- [Getting Started](#getting-started)
- [Sprint Report](#sprint-report)
- [Release Brief](#release-brief)
- [Quality Column (TCMS)](#quality-column-tcms)
- [Bin-Packing CSV Converter](#bin-packing-csv-converter)
- [OnCalls V2](#oncalls-v2)
- [CFD / CFI V2](#cfd--cfi-v2)
- [Release Quality / Quality Loop](#release-quality--quality-loop)
- [Tips & FAQ](#tips--faq)

## Getting Started

1. Log in at `/login` (RBAC via `allowedUsers.json` — see [ADMIN_GUIDE.md#rbac) (see Documentation)).
2. Pick product + release in the header.
3. Use sidebar tabs per your permission.

## Sprint Report

**Who:** TPM, FEAT owners
**Steps:** Open Sprint Report → select sprint → review burndown/burnup.
**Tips:** Use `?` filter help for JQL-backed counts.

## Release Brief

**Who:** Team Exec / Director
**Steps:** Open Release Brief → check RAG + blockers → drill into FEAT.

## Risk Details (Project Status)

**Who:** Portfolio Manager, TPM, Director
**Steps:** Open Project Status → select release → scan the Risk Details column.
**What it shows:** Risk Indicator pill (Deep Red/Red/Green/Yellow) + Risk Assessment + Path to Green. Rich-text values authored in JIRA (ADF) render as plain text; URLs render as Link; empty stays Not Set. Previously cached HTML values strip on next fetch.
**Risk movement trail:** When Risk Indicator has changed during the release, the badge is followed by a trail `Current ← Prior` (e.g. `Red ← Yellow ← Green`) with prior values struck-through. The trail is derived from `POST /api/jira/release-items-history` `checkpointHistory[key].riskIndicator` and rendered via `client/src/utils/riskHistoryDisplay.js` (SoT `RAG_COLORS`). Single-value history shows no trail. The same trail appears in SoS Summary table + SoS/release-versions emails; Feature Dashboard and Email Sender are intentionally out of scope (see `docs/pages/FeatureDashboard-data-layer.md#risk-trail-disposition`).

## Team Management — Teams Config (Admin)

**Who:** App admin (`ADMIN_PANEL_ACCESS` via `allowedUsers.json::adminUsers`) — NDB is one entry (`ERA,NDBECO` private) in multi-team `teamBoardConfig.json` (D43)  
**Route:** `/team-management` (`/admin` redirects here)

Create/edit teams without hand-writing JQL — the form generates the base filter from structured inputs and derives sprint cadence from the board:

- **Filter — project type:** *Shared Project* → `project in (ENG, FEAT, ONCALL, TH, SDL, TECHPUBS, SR, LEG, ACP, LBDR)` (10 horizontals) `AND (inner OR)`; *Not Shared / Custom* → `(project in (ERA,NDBECO) OR (project in (shared 10) AND (inner OR)))` — type a comma-separated private key like `ERA, NDBECO`. Inner OR = `component in (…) OR "primary component" in (…) OR assignee in (…) OR issuetype in ("Era Oncall","ERA Oncall")`.
- **Filter — components:** Chip input with Atlas suggestions (`NDB`, `Era`, `NDB Databases`…) — validated across ENG + 10 shared projects. Press `Enter`/`,` to add, paste comma-separated, `×` 24px to remove.
- **People — Leadership DLs (PM/Dev/QA 3):** three dedicated inputs auto-map to `assignee in (membersOf("PM-DL") OR membersOf("Dev-DL") OR membersOf("QA-DL"))` inner OR — no re-typing in Contacts. Also used for email distribution.
- **People — Role / Function Contacts (8 rows):** `Team` / `Serv team` / `Doc Team` / `Security team` / `Legal` / `Documentation` / `Trade Compliance` / `Others` — each row has chips + **DL toggle**: checked → `membersOf("DL")`, unchecked → direct `assignee in (handle)`. All rows inner-OR together with Leadership DLs and `component`/`"primary component"`/`issuetype`.
- **Preview:** auto-generated Base JQL preview (indented, 2-space per `(`/`OR`/`AND`, `<pre>` with **Copy**). Editable **Base Filter** textarea defaults to preview; edit only to override, **Reset to preview** restores. Saved as both `base_jql` + `baseFilter` (compat).
- **Sprint — board + 21d + S1:** enter **Board #** (number from Jira Agility board URL), **Sprint duration** (days, 1–90, default 21), **S1 start** (date `YYYY-MM-DD`). **Load Calendar** fetches `sprintCalendar` from that board; **Auto-detect from project** picks the best board for the chosen project and infers the calendar from **recent 10 sprints** median snapped to 7/14/21 (fallback 21d) — so a recent 3-week cadence is not drowned by old 14-day history. Shown as `S1 2022-12-06 · 21 days`.

See [ADMIN_GUIDE — Teams Config](./ADMIN_GUIDE.md#teams-config--filterproject--peopleroles--sprintboard) and [Admin requirements/data-layer](../pages/Admin-requirements.md).

## Quality Column (TCMS)

**Who:** TPM, FEAT owners, QA

The Quality column on the Project Status table shows TCMS test results per
feature.

- **Four tables per feature**: `Release — Overall`, `Release — Last 4
  weeks`, `Master — Overall`, `Master — Last 4 weeks`.
- **Each table is a 2×2 grid**:
  - Rows: **Functional**, **System**
  - Columns: **Manual**, **Automation**
  - Cells: QI / Run / Passed / Failed / Rate
- **Last 4 weeks** window reflects runs in the most recent 4-week window;
  shows "Not Set" when there are no runs in that window (it does not fall
  back to Overall). Time-filtered runs now come from the corrected TCMS
  metrics endpoint (`/api/v1/all_test_cases/aggregate/metrics` with
  `time_filter=four_weeks`).
- **Caveat:** Functional and System rows currently share the same source
  metrics until TCMS exposes a `test_category` filter. Do not read
  distinctness into the two rows yet. See [KNOWN_ISSUES.md](../known-issues/KNOWN_ISSUES.md).

## Bin-Packing CSV Converter

**Who:** Portfolio Manager, TPM, Release Manager

Convert any JIRA export, spreadsheet, or pasted table into the canonical 26-column bin-packing CSV that the Bin-Packing capacity planner understands.

**Steps:**

1. Open **Bin-Packing** from the sidebar (opens in a new tab at `/bin-packing/`).
2. Go to the **Upload CSV** tab and click **Convert any file (AI)** above the existing file picker.
3. Select a file (`.csv`, `.xlsx`, `.xls`, `.pdf`, `.docx`, `.tsv` — up to 10 MB). You can also paste TSV/CSV text copied from Confluence or JIRA.
4. Wait for conversion — the preview shows **mapped** headers (green), **unmapped** headers (yellow), and a **missing-mandatory** warning if `FEAT NUMBER` or `SUMMARY` could not be resolved. Warnings explain which alias to use.
5. Click **Download CSV** to save the canonical file, or **Replace & Repack** to render the converted rows directly in the Gantt without a download step.

**Details:** See [CSV Converter Guide](../product/CSV_CONVERTER_GUIDE.md) for the full 26-column header contract, alias table, sizing labels, dependency syntax, and duration priority rules. The legacy CSV/XLSX upload continues to work unchanged — the converter is additive.

**Tips:**

- JIRA-native headers (`Issue Key`, `Summary`, `Assignee`) resolve automatically via the product alias map — no manual renaming needed.
- If a mandatory column is missing, the converter shows which aliases are accepted for that column — rename and retry.
- The chat panel can also convert files: ask the ops assistant to convert a file and it delegates to the `csv-to-binpacking` skill (prompt/orchestration only — deterministic logic stays in `shared`).

## OnCalls V2

**Who:** Team Executive / VP, TPM, Director, EM  
**Route:** `/oncalls` (V2) — `/oncalls-legacy` redirects to `/oncalls` (V1 removed 2026-11-24)

This is the VP-first OnCalls dashboard — one timeframe pill controls every number so you can skim *what's hot, too-long, and what to fix*.

**Report — Download & Email (Preview → Send → Download)**

At the bottom of `/oncalls` find **Report — Download & Email** (component `OncallReportSection` via `useOncallReport` → `POST /api/jira/oncalls/report`). Workflow:

1. **To:** editable email input, defaults to the team's distribution (e.g. `ndb-exec-updates@nutanix.com` from server `releaseVersionsCCConfig.json`); `CC` is server-owned (leadership DLs) and cannot be overridden from the client.
2. **Preview:** click **Preview** → server returns `{subject, html}` without SMTP (subject `[OnCalls tf] team — N open, N aged — YYYY-MM-DD`); drawer renders the HTML email inline (heroes/health/taxonomy + ticket tables with JQL proof links).
3. **Send:** click **Send Email** → same payload with `previewOnly:false` → `sendEmailDirect` via SMTP; confirmation shows `Sent: subject → to (CC n)`. Errors: `413` if pasted dashboard >200 KB or concern >5 k chars, `400` if To empty, `403` if no `kpi_view`.
4. **Download:** click **Download Report** → reuses cached preview HTML if present, otherwise previews first, then downloads standalone file `OnCalls-{team}-{timeframe}-{date}.html` (e.g. `OnCalls-ndb-7d-2026-11-24.html`) via client `Blob` + `URL.createObjectURL` (Firefox-safe append/revoke). Open locally or attach to email.

Tip: change the timeframe pill first — the report is scoped to the selected pill (`7d`/`15d`/`1M`/`1Q`/`2Q`/`1Y`/`18M`/`Overall`; `Overall` = all closed history).

**At a glance — timeframe pills (global)**

Pick a pill at the top (sticky): `7d` · `15d` · `1M` · `1Q` · `2Q` · `1Y` · `18M` · `Overall`. Every hero, health strip, age table, graph, and gap taxonomy recomputes for that window. `Overall` shows all closed history (no date clause). The drawer inherits the pill — it never resets.

**What you see**

1. **AI Concern** (~100 words) — fuses quant (open / MTTR / net) + qual (hotspot: top 2 components like Upgrade/MSSQL + gap% + workflow view). It auto-generates after metrics load and regenerates when you change pill, click a hero, or open a taxonomy. Use **Regenerate AI Concern** to refresh.
2. **Hero row (5):** `Open now` · `Aged >Nd` · `Need Info` · `Waiting for Customer` · `Closed in window`. Each card shows count + one-line explainer + **Open in JIRA ↗** (exact JQL). Clicking a count opens the in-app drill; the JIRA link opens the JQL search.
3. **Health row (4):** `MTTR median` · `MTTR p90` · `Throughput` (with net) · `Aged share`. Click to drill into throughput/MTTR (past scope).
4. **How-long-open table:** bucket / count / median age / oldest / JQL proof.
5. **Pulse graph:** weekly Created→Resolved for the pill window (Overall → default 2Q); toggle flow vs snapshot.
6. **Gap taxonomy (3 cards):** `Duds` (duplicate/Won't Do/Cannot Reproduce/no linked fix) · `NDB gaps` (our gaps) · `Other-team gaps`. Double-click **NDB gaps** to expand the 4 sub-cards: `TH linked` · `Bugs` · `Improvements` · `Other`.
7. **Drill drawer:** clicking any count/taxonomy opens the ticket list for that view with a per-view AI 2-liner + fix suggestion. The drawer keeps the pill.

**Dual-click rule (all heroes):** **Count → in-app drill**, **Open in JIRA ↗ → exact JQL** — never both external.

See [Oncalls requirements](../pages/Oncalls-requirements.md), [Oncalls data-layer](../pages/Oncalls-data-layer.md), and [API — OnCalls](../api/jira.md#oncalls) for JQL contracts, gap rules, report email, and config.

## CFD / CFI V2

**Who:** Team Executive / VP, TPM, Director, QA Lead  
**Route:** `/cfdcfi` (V2) — legacy tabbed view at `/cfdcfi-legacy`

VP-first CFD/CFI dashboard — one timeframe pill controls every number so you can skim *what's hot, too-long, boomerang risk, and what to fix*.

**Timeframe pills (global)**

Pick a pill at the top (sticky): `7d` · `15d` · `1M` · `1Q` · `2Q` · `1Y` · `18M` · `Overall`. Every hero, health strip, breakdown, boomerang, pulse, and AI concern recomputes for that window. `Overall` shows all closed history (no date clause). The drawer inherits the pill — it never resets.

**What you see**

1. **AI Concern** (~100w: Quantitative 40–45w + Qualitative 45–50w + Hotspot 50–60w + 2-line chase) — fuses open/aged/MTTR/net/aged-share + boomerang rate + hotspot top-2 components (Upgrade etc.) + TH/test-escape themes from the top-5 stack sample. Auto-generates after metrics load; regenerates on pill/hero/chip/view. **Regenerate AI Concern** refreshes.
2. **Hero row (5):** `Open now` · `Aged >Nd` · `P0 open` · `P1 open` · `Closed in window` — each shows count + explain + **Open in JIRA ↗** (exact JQL). Clicking a count opens the in-app drill.
3. **Health row (4):** `MTTR median` · `MTTR p90` · `Throughput` (+net) · `Aged share`.
4. **Chip filter row:** `Filter:` + chips for component / fixVersion (release) / age bucket / test-escape / TH linkage / boomerang — single-active; clicking narrows the drawer; **Clear** resets.
5. **Breakdowns (6):** `By Component` · `By FixVersion` · `Age Buckets` (0-7/8-30/31-90/90+) · `Test Escape` · `Root Cause` · `Linkage` (TH linked / TechPubs). Each has count + JQL; click to drill.
6. **Boomerang card:** deferred→scope rate (`CFD/CFI ∩ ndb-*-deferred` / deferred total ×100) + `deferredTotal` + by-component / by-fixVersion; drill shows deferred keys.
7. **Pulse graph:** weekly Created→Resolved for the pill window (`Overall` → default 2Q); same shared `KpiPulseBand` as OnCalls.
8. **Drill drawer:** per-view AI 2-liner + fix suggestion; inherits timeframe + chip filter.

**Dual-click (all heroes):** **Count → in-app drill**, **Open in JIRA ↗ → exact JQL** — never both external.

See [CFD/CFI feature](../pages/cfdcfi/feature.md) · [CfdCfi requirements](../pages/CfdCfi-requirements.md) · [CfdCfi data-layer](../pages/CfdCfi-data-layer.md) · [API — CFD/CFI V2](../api/cfdcfi.md). Legacy `/cfdcfi-legacy` keeps the tabbed pulse comparison.

## Release Quality / Quality Loop

**Who:** Director, VP/SVP, TPM, RM  
**Route:** `/release-quality` (canonical) — aliases `/quality-loop`, `/engineering-release-quality`

The Quality Loop closes the circle: **Shipped → Field → OnCall+TH → Became CFD/CFI → Critical → Back in product**. A VP must answer in ≤10s: *Did what we shipped come back, how much became real defects, did we close the loop?*

**At a glance — period pills + picker (global)**

Pick a pill at top (`Overall` default → 12 months + FY quarters + FY years via `getPeriodPills()`), or use **Month/Quarter/Year** picker + **Go** for arbitrary `YYYY-MM` / `FYyy-Qn` / `FYyy` (CY `Jan-Dec` vs FY `Aug-Jul` both work — FY27 = Aug 2026–Jul 2027). Every hero, trend/burndown, cohort strip, scorecard, and storyLine recomputes. `Overall` = all shipped GA ≤ today, no PS fence.

**What you see**

1. **StoryLine** — one sentence: `Aug 2026: 1 release(s) shipped at 95% QI. Customers opened 102 support cases … 3 critical open. 12 fixes shipped.` — window label + 6-stage rollup.
2. **6-stage loop (hero)** — `Shipped` (GA + QI via TCMS `fetchReleaseQI`, future GA hidden) · `Field` (Salesforce manual month-end override + linked proxy) · `OnCall+TH` (in/resolved/open at PE) · `Became CFD/CFI` (conversion% of resolved) · `Critical` (Top CFD/CFI open) · `Back in product` (fixedShipped via `fixVersion in releasedVersions(ERA)` vs outstanding). Each shows value + status dot (healthy/monitoring/off_track/track_trend via `monitoringBandPct 25`) + **Open in JIRA ↗** (exact JQL, no raw JQL on page).
3. **Trend vs Burndown** — period → `trend[]` (`cameIn/fixedShipped/outstanding` per month + GA diamonds) click diamond → drill; release `?release=NDB-2.10` → `burndown[]` from GA month with running `open`.
4. **Releases strip** — last 12–20 GA cards (`release, gaDate, qi, leaked, fixedShipped, fixedIn`) — click → `?release=`; picker also sets it.
5. **Scorecard 9 rows** — `Support Cases / Tech Help / OnCall / Total Unresolved CFDs / Top CFDs / Total CFIs / Top CFIs / Last Release QI / Field Escalations` — always month-level at `PE` (even in release scope).
6. **SvpPulse stats-first (new):** 5 quiet cards beneath old loop — `Shipped / Field Cases / Became CFD/CFI / Critical Open / Back in Product` — same `GET /api/quality-loop` payload, no new JQL. Click → expand panel with version breakdown + JIRA links + fixedIn split; Esc closes; one panel at a time.
7. **Serviceability Dashboard — static image:** under stats find `Serviceability Dashboard — static image as of Dec 3, 2026` `<img src="/assets/serviceability-ndb.png">` 852K PNG from `~/Downloads/Serviceability-NDB.png` (not live Salesforce). Fallback `Open in Salesforce ↗` from `qualityLoopConfig.salesforceDashboardUrl` + manual `PUT /api/quality-loop/manual/:month` input (month-end value overrides linked proxy).
8. **Highlights + Confluence:** edit Highlights → `PUT /api/quality-loop/manual/:month {highlight}`; **Publish to Confluence** → `GET /api/quality-loop/preview` → `POST /api/quality-loop/publish` → `Monthly Update - August 2026` in `NE` parent `586783938` (`spaceKey NE`, title `Monthly Update - {Month YYYY}` / `Quarterly Update - {FY Qn}`) — blocked in `release=` scope and `Overall`/`Year`.

**Dual-click (all stages):** **Count/breakdown → in-app `StageDrill` drawer**, **Open in JIRA ↗ → exact JQL** — never both external.

See [QualityLoop requirements](../pages/QualityLoop-requirements.md) · [QualityLoop data-layer](../pages/QualityLoop-data-layer.md) · [API — Quality Loop](../api/quality-loop.md).

## Dependency View
**Who:** FEAT owner, TPM
**Steps:** Open Dependency View → select release → review blockers.
**Tips:** Links show upstream/downstream tickets.

## KPI Pulse
**Who:** TPM, Director
**Steps:** Open KPIs → last 2 quarters strip → toggle cumulative / point-in-time.
**Tips:** Compare trend vs snapshot.

## Tips & FAQ

- Missing tab? Check permissions in [ADMIN_GUIDE.md](./ADMIN_GUIDE.md).
- Need to convert a spreadsheet for bin-packing? See [Bin-Packing CSV Converter](#bin-packing-csv-converter) and the detailed [CSV Converter Guide](../product/CSV_CONVERTER_GUIDE.md).
- Commit scope labels (deferred/mustfix/wishlist…) come from central taxonomy in `jiraFieldsConfig.json` — contact admin to change, don't edit JQL inline (`client/src/utils/jiraFields` + fieldConfig).
- Caveats? See [KNOWN_ISSUES.md](../known-issues/KNOWN_ISSUES.md).
