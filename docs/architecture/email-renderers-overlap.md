# B2 — Three Email HTML Renderers: Overlap Report (no merge)

> Queue item B2 — report the overlap only. No code changes. Behaviour unchanged.

## The three renderers

| # | File (lines) | Export | Purpose | Trigger |
|---|---|---|---|---|
| 1 | `apps/delivery-ops/server/services/statusEmailHtmlService.js` (655) | `buildStatusEmailHtml()` | **Status Sender** — full weekly/portfolio status email. Highlights & lowlights + AI risk summary + Risk context (RI/RA/PtG) + Gates-vs-Actuals chart + JIRA ticket table (Key/Summary/Status/FixVersion + 6 date cells + 4 link cells + Status Update) + Epics hierarchy + Issue-type×status bars + Sprint Gantt. | `POST /api/email/send` → `statusEmailSendService` → SMTP |
| 2 | `shared/src/services/denseReleaseEmailRenderer.ts` (596) + `apps/delivery-ops/server/utils/denseReleaseEmailHtml.js` (37 shim) | `buildDenseReleaseEmailHtml()` `buildSectionedDenseTables()` `getWhyLines()` | **Dense Release Email** — compact release-centric table. One row per project, 6 columns: Ticket/Summary · Status · Remaining gates (PG/CG/CC with movement `m / net / absolute`) · Outstanding (`Open · IP · Review`) · Risk/Recovery (RI dot + RA/PtG/SU checks) · AI assessment. Sectioned by RAG bucket (Green/Amber/Red/Not Set) with 640px centered email shell. | `POST /api/email/send-dense-release-versions` + MCP `render_dense_release_email` |
| 3 | `apps/delivery-ops/server/services/releaseAnnouncementService.js` (295) | `buildFallbackHtml()` `generateAnnouncementHtml()` | **Release Announcement** — GA announcement draft. Thematic bucket grouping (Security / Postgres Resilience / DBA Ops / SRE Experience) from JIRA `fixVersion` features + GA date + useful links + user guides. AI path via `naiService.generateReleaseAnnouncement`, deterministic fallback shaped to NDB-2.11 sample. | `releaseFinalizeService.markReleased()` → `sendAnnouncementDraft()` → SMTP |

Plus shared fragment helpers that both (1) and (2) consume:
- `server/utils/issueBreakdownEmailHtml.js` (93) — `renderIssueBreakdownEmailHtml` (Issue type × status bars)
- `server/utils/sprintGanttEmail.js` (151) — `renderSprintGanttEmailSection` + `renderAiRiskSummaryEmailSection` + `escapeHtml`
- `server/utils/emailHtmlSanitize.js` — `sanitizeEmailHtml` / `safeHttpUrl` (allowlist sanitizer, called by (1))
- `server/utils/emailFormatter.js` (334) — `formatContentForEmail` / `convertQuillHtmlToEmail` / `adfToHtml` (JIRA wiki / Quill / ADF → safe HTML, used by (1))

## Overlap matrix

### 1. Identical inline primitives (copy-pasted, drift risk is low but real)

| Primitive | (1) status | (2) dense | (3) announcement | Divergence |
|---|---|---|---|---|
| `escapeHtml` | local def `replace(&,<,>,")` | local def `replace(&,<,>,")` | local def `replace(&,<,>,",')` — extra `'` | Tiny: (3) escapes `'→&#39;'`, (1)/(2) don't. No bug today because no `'` in keys. |
| `safeHttpUrl` / `safeJiraKey` | imports `safeHttpUrl` + local `JIRA_KEY_RE` + `safeJiraKey` | local `ticketUrl()` + `JIRA_BASE='https://jira.nutanix.com'` | none (uses `encodeURIComponent` directly) | (1) has full allowlist sanitizer; (2) hardcodes `JIRA_BASE`; (3) does not validate URLs. |
| `getJiraBaseUrl()` | `getJiraBaseUrl()` from `server/utils/getJiraBaseUrl` (config-driven) | hard-coded `'https://jira.nutanix.com'` in `denseReleaseEmailRenderer.ts:28` | none | D1 violation: (2) bypasses `teamConfig` / `getJiraBaseUrl`. Hardcoding allowlist exempts it. |
| `JIRA key → link` | `${base}/browse/${encodeURIComponent(key)}` + `rel=noopener` | same | same (no `rel`) | Cosmetic. |
| `getFieldValue` / custom-field lookup | `require('../utils/jiraFieldsConfig').getFieldId/getFieldValue` (config-driven IDs) | local shim with hard-coded `customfield_23560/47780/55664/23073/45660/11067/35863/35864` + fallback scan | none | (2) duplicates `jiraFieldsConfig` map. Drift risk if field IDs rotate. |
| `getPriority` / status helpers | not in (1) (reads `jiraData.status` string) | `getPriority()` handles both `string` and `{name}` + `customfield_11065/10860` fallback | none | Only (2) needs it. |
| `RAG bucket` / risk color | `risk.color` passthrough from JIRA field | `RAG_COLORS_HEX` + `getRiskBucket()` normalizer (`Green→green`, `Yellow→amber`, etc.) | none | (2) is SoT for `RAG_COLORS`; (1) trusts JIRA's `color` string. `LEARNINGS.md` notes `RAG_COLORS` was previously duplicated across `ReleaseVersionTableCell` / `emailTableGenerator` / `sosEmailHtml` — same pattern. |
| Outer email shell | `<!DOCTYPE><html><head><style>…</style></head><body><div.email-container>` 100% + 1px border | `<!DOCTYPE><html><head><meta viewport><title></title></head><body><table 100% bg #f5f5f5><tr><td align=center><table 640px>` centered inner table | `<div max-width:700px margin:0 auto>` | Three different shells for the same concern (centering + viewport + font). None shared. |
| Table scaffolding | hand-rolled `<table border-collapse><thead><tbody><tr><td>` per section (6 sections) with `1px solid #1a1a1a` | `table-layout:fixed; border-collapse:collapse` + `ROLE presentation` + `cellpadding=0 cellspacing=0` (Outlook-safe) + per-bucket tables | `<h3>+<ul><li>` (no table) | No shared table helper. |
| Inline CSS tokens | `#1a1a1a` borders, `#fff3cd` "Not Set" bg, `#6c757d` muted, `#0065ff` links, `0.8125rem–0.9375rem` fonts | `#dee2e6` borders, `#f8f9fa` bg, `#495057` muted, `#0052cc` links, `10–12px` fonts | `#212529` text, `#ffc107` draft notice, `Arial` | Three overlapping but diverging design tokens. `THEMES_ROADMAP.md` debt: 2740 hex hits outside `tokens.css`. |
| Date formatting | `parseEmailDisplayDate` + `formatEmailGateDate` (`DD/Mon/YYYY`) handle `DD/Mon/YYYY` + `YYYY-MM-DD` + loose `Date` | `fmtDayMonth` (`D Mon`) + `fmtShortDate` handle `YYYY-MM-DD` only | `gaDate` passthrough string, `todayDate = ISO.slice(0,10)` | Two separate parsers for same JIRA date shapes. |
| Sanitization | `sanitizeEmailHtml()` + `safeHttpUrl()` + `formatContentForEmail()` per field | `escapeHtml()` only (no `sanitizeEmailHtml`) | `escapeHtml()` only | (1) is most hardened; (2)/(3) escape but don't allowlist tags. Acceptable because their inputs are structured JIRA fields, not Quill/ADF. |

### 2. Structural overlap (same shape, different wiring)

* **Per-ticket row**: (1) renders `Key | Issue Type | Summary | Status | Resolution | Assignee | QA | Due Date | FixVersion` (9-col epics table) + `Key | Summary | Status | FixVersion` (6-col ticket table). (2) renders `Ticket/Summary (key+summary+Assignee/TestLead/QA) | Status | Remaining gates | Outstanding | Risk/Recovery | AI`. Same source (`ProcessedTicket` / `jiraData.epics`), different column sets — no safe auto-merge.
* **Gate dates**: (1) = EC→CG/PG/GA full timeline paired bars (grey=Prescribed, blue=Actual) via `gateActualsUtils.buildGateVsActualRows`. (2) = per-ticket PG/CG/CC with movement `m / net / absolute` via `gateMovement.computeGateMovement`. Same gate fields, different aggregation level (release-level vs ticket-level). Helpers are already distinct and correct — keep separate.
* **AI section**: (1) `renderAiRiskSummaryEmailSection(aiSummary)` = boxed `aiSummary` string. (2) `execHtml` = `aiSummary` in left-border blue box + per-ticket `aiAssessments[key]` via `sanitizeAiAssessmentText`. Different granularity (summary string vs per-ticket map). No overlap to dedupe.
* **Risk fields**: (1) full `Risk context` 6-cell table (RI colored cell + RA + PtG). (2) compact `● Green + Assessment/Plan/Update ✓/—` per ticket. Same three custom fields (`riskIndicator`/`riskAssessment`/`pathToGreen`), different presentation — keep separate.

### 3. No overlap (correctly separate concerns)

* **Thematic bucketing** (`bucketFor()` keyword heuristics → Security / Postgres / DBA / SRE) exists only in (3). Not reusable.
* **Placeholder vs live data**: (3) fallback emits NDB-2.11 hard-coded placeholder bullets when `features.length===0`; (1)/(2) emit `No highlights` or error banner — intentional UX difference.
* **Draft notice** (yellow `DRAFT` banner with `AI generated vs fallback · N features · GA TBD`) only in (3).
* **Breakdown / Gantt fragments** (`issueBreakdownEmailHtml`, `sprintGanttEmail`) only in (1). Dense email intentionally omits them.

## What is NOT duplicated

* The sanitizer (`emailHtmlSanitize`) is single-sourced — (1) calls it, (2)/(3) don't need it (they never ingest Quill/ADF).
* `emailFormatter` (Quill/Wiki/ADF → HTML) is single-sourced — only (1) uses `formatContentForEmail`; no duplicate parser in (2)/(3).

## Recommendation (no merge — report only)

Per queue rule, **do not merge**. If merged later, the only low-risk extraction is leaf primitives — not whole renderers:

1. **Keep three renderers separate.** They serve different audiences/audit surfaces: (1) is the 3-tier weekly status for leadership+bundle (history + breakdown), (2) is the dense 1-page release snapshot for stand-up, (3) is the public GA celebration for customer channels. Merging would tangle independent lifecycles and `PARKED` product-specific branching (A15–A29).
2. **Extract leaf helpers if touched for other reasons** (opportunistic, not a dedicated PR):
   * `escapeHtml` → `shared/src/utils/escapeHtml.ts` (1 line; (3) variant includes `'` — adopt that).
   * `JIRA_BASE` / `getJiraBaseUrl()` → stop hard-coding `https://jira.nutanix.com` in (2); import config-driven getter (aligns with A12/A13 centralization, `getJiraBaseUrl` single source).
   * `getFieldValue` + field-ID map → reuse `shared/connectors/jiraFieldsConfig` instead of the 8-ID hard-coded map in (2).
   * `RAG_COLORS_HEX` / `getRiskBucket` → canonical in `shared/domain/riskIndicator.ts` (already D41 SoT) — (1) should stop trusting JIRA's `risk.color` string and use the same normalizer.
   * Outer email shell + table helper → do not extract now; design tokens are intentionally divergent (leadership status vs dense operational table vs marketing announcement). A premature shared shell would regress Outlook rendering tested per-variant.
3. **Verification if extracted**: fixture diff per LLD-email-pipeline: `scripts/loom/checks/check-rendered-output.sh` must `grep "Ticket / Summary"` + `grep "Remaining gates"` on canned `denseReleaseEmailRenderer` output (golden HTML snapshot). `check:compile` must stay PASS; `shared 45 pass / ndb 7/49` baseline unchanged.

## Files audited

* `apps/delivery-ops/server/services/statusEmailHtmlService.js`
* `shared/src/services/denseReleaseEmailRenderer.ts` + `apps/delivery-ops/server/utils/denseReleaseEmailHtml.js`
* `apps/delivery-ops/server/services/releaseAnnouncementService.js`
* Fragments: `server/utils/issueBreakdownEmailHtml.js`, `server/utils/sprintGanttEmail.js`, `server/utils/emailHtmlSanitize.js`, `server/utils/emailFormatter.js`, `server/utils/gateActualsUtils.js`, `shared/src/utils/gateMovement.ts`
* Config: `server/utils/jiraFieldsConfig.js`, `server/utils/getJiraBaseUrl.js`, `shared/domain/riskIndicator.ts`
* Docs: `docs/technical/LLD-email-pipeline.md`, `docs/architecture/CONSOLIDATION.md`, `docs/ai-audit/LEARNINGS.md`
