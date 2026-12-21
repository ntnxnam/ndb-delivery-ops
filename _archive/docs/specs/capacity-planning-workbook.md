# Capacity Planning — Workbook Spec (read-only)

Source: `CY'26 H2 Capacity Planning Workbook (1).xlsx` (~772KB, 22 sheets). Inspected via `openpyxl` (data_only True/False); no personal names copied — roles only.

## 1. Sheets
- **Workstreams**: Lookup tables. Col A = workstream names (E-W, Type1 carried-over, Type2 new, Eng-initiative, CFD/CFI, Tech Debt…); Col C = component list; Col G/H/I = T-shirt → weeks (XS ≤1, S 1-3, M 3-5, L 5-8, XL 8-13, XXL 13-26, XXXL 26-52); Col Q/Y = release targets; Col M/O/Q/U/X = sprint dates via `X_date-7*Y_weeks`.
- **Capacity**: Global math + roll-up. R1/W1 = EC/CC/PG dates; R5/W5 = `NETWORKDAYS(EC,PG)` (115 total/205 E2E); CC days `NETWORKDAYS(CC_start,CC)` (50/101/150); R10 = CC_days − (Hack+Hols+Vac)/2; R11 = total_days − (Hack+Hols+Vac); row14 = investment-profile bucket labels; R16:AH16 = per-team `SUMIF(INDIRECT(team!O:O)=bucket, team!P:P)`; row4 per-team bandwidth = `(SWEs×80% + TLs×40%)×working_days`.
- **LEGEND**: Conditional logic for deficits (actual < effort, CC effort > dev BW, date breach when TechDesign/CC > release target).
- **AllSheetNames**: Index of sheet names; C = `MATCH("Commit Status (Calculated)", team!6:6)`.
- **QA** (19 rows) + **15 team sheets** (8-38 rows each; NDB-US 38, GUI 33 largest): header row6 A:AW = Key/Type/Summary/Scope/Commit/(calc)/Release/Component/Workstream/dates/T-shirt/PersonWeeks/SWEs_allocated/FEAT-manager-role/Opex/flags(FMEA/Guardrail/Flag)/AF=dev BW till CC / AG=total BW / AH:AN effort buckets / AO=SumEffort / AQ:AV = UX/UI/Docs/Legal/Sec/Others / AW=Comments. Merged headers for headcount.
- **3.0-Consolidated**: `VSTACK`+`HSTACK` of all team sheets rows (A7:V1010 + Source Sheet) filtered non-empty; adds K = T-shirt calc, L = QA need-by.
- **Code-Complete-Date**: `MAP/LAMBDA` over consolidated: per-key max CC date, long-pole flag.

Key formulas (plain): `Bandwidth = (SWEs×SWE% + TLs×TL%)×NETWORKDAYS`; `SumEffort = SUM(7 buckets) × (1+Buffer%)`; `Commit=Commit` if no date breach and effort ≤ bandwidth else `No Commit — <reason>`; `T-shirt = PersonWeeks→ Workstreams table`; `QA-need = CC_date − offset(T-shirt)`.

## 2. Entities
Team, Person (SWE/TL/manager roles), Project (Jira Key, type Epic/Initiative/Bug/PM-Ask/OnCall, summary, scope, workstream, component, release train), Allocation (SWEs allocated, 7 effort buckets, buffer, opex, flags, FEAT manager), TimePeriod (EC/CC/PG + hack/hols/vac), T-shirt sizing, CommitStatus (manual vs calculated), Dependency (AW comments, not structured), CapacityProfile (Reserve/Planned buckets).

## 3. Salient features (ranked)
1. Bandwidth vs effort commit gate (dev-BW ≤ CC vs total ≤ PG). 2. Date-breach flag (tech-design/CC/end > release). 3. What-if headcount (SWEs/TLs/% sliders → bandwidth). 4. Effort decomposition (7 buckets + buffer). 5. T-shirt ↔ person-weeks translation. 6. Portfolio roll-up (Capacity + Consolidated). 7. Per-team autonomy (1 sheet per component). 8. Reserve/Planned split for KTLO.

## 4. Overlap with `apps/bin-packing`
- **Reuse**: XLSX parser (`xlsx-parser.js` with merges), T-shirt→months (`sizing.js`), CSV/XLSX upload (`upload.js`), multi-release bar (`releases.js`), Gantt (`gantt.js`), dependency ranking (`ranking.js`), pack-with-capacity (`bin-packing.js`).
- **Replace**: Bin-packing's single global FTE/Capacity% and sequential-vs-parallel toggle → per-team headcount/% and per-release NETWORKDAYS dates; its CSV `sizing` column → workbook's AH:AN breakdown.
- **Missing in bin-packing**: 7-bucket effort + buffer, date-breach logic, Commit Status calc, QA need-by, consolidated roll-up, investment-profile buckets, flags/opex, per-team bandwidth till CC vs till PG, deficit heatmap.

## 5. Data source per field
- **Manual (team input)**: Headcounts (AH4/AI4), Capacity% (AJ3/AK3), T-shirt or PersonWeeks, SWEs allocated, AH:AN buckets + buffer%, workstream/component, tech-design/CC/end dates, opex, flags, QA row manual effort.
- **Jira-live (proposed)**: `key`, `summary`, `issuetype`, `status`, `fixVersion`→Targeted Release, `components`→Component, `assignee`→FEAT manager role, `priority`, `labels` (NDB-EW etc). JQL per release e.g. `project=ERA AND fixVersion in ("NDB-3.0","NDB-2.12")`.
- **Derived (formula)**: Working days, bandwidth (AF/AG), SumEffort (AO), Commit Status calc (H), T-shirt calc (U), QA need-by, Capacity SUMIF roll-ups, deficits via conditional formatting.

## 6. Proposed Lighthouse page(s) — product-agnostic
- **Views**: (a) Capacity Dashboard (team × release matrix: bandwidth bar vs stacked effort by bucket; red = deficit/date-breach). (b) Team Editor (editable grid like workbook per team, with headcount sliders). (c) Consolidated Portfolio (filter by release/workstream/component/commit). (d) Timeline (Gantt from CC dates, reuses bin-packing gantt). Charts: burn-up, deficit waterfall, T-shirt distribution.
- **Actions**: Import workbook/XLSX (reuses parser), edit allocations, what-if FTE/%, recalc commit, push FixVersion via Jira connector, export XLSX/CSV.
- **Config**: Per-team defaults (SWE/TL counts, %, working-days offsets, T-shirt thresholds, release dates) via admin UI → persisted to `apps/delivery-ops/server/data/capacity/*.json` (gitignored, runtime only). No hardcoded NDB values.

## 7. MVP vs later
- **MVP**: Import existing workbook → editable team grids → live bandwidth/effort/commit math → consolidated + capacity dashboard (read-only KPIs) reusing bin-packing Gantt. Store in `server/data`.
- **Later**: Jira sync (auto-pull keys/summary/fixVersion), scenario compare (duplicate release), skill-aware allocation, history/snapshots, export to workbook shape, cross-release capacity planning (2.12→3.0 spillover), API for TPM checks.

## 8. Open questions
1. Canonical JQL for 2.12 vs 3.0 scope? 2. Keep dual BW (till CC vs till PG) or single PG? 3. Authoritative T-shirt weeks — workbook table or team override? 4. Buffer semantics (included vs add-on %)? 5. QA capacity model (SWE count vs QA sheet manual effort)? 6. Reserve % policy global or per-team? 7. Persist location — reuse `server/data` or new plugin dir? 8. Keep per-team sheets or single DB with team filter?
