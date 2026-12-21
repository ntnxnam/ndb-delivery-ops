# Audit — A2–A5 literal fallbacks removed + 240 → 181 allowlist pruning (2026-12-21)

## A2 — `customfield_*` fallback → `jiraFieldsConfig` (commit a268454 + 2f5efb3)

Before: `getFieldId('…') || 'customfield_10860'` pattern in app code.

Removed (no literal fallback, `requireFieldId` throws `TEAM_CONFIG_MISSING`):

| file:line | old | new |
|-----------|-----|-----|
| `apps/delivery-ops/server/routes/myWork.js:347` | `getFieldId('qaContact') \|\| 'customfield_10860'` | `requireFieldId('qaContact')` via `jiraFieldsConfig` |
| `apps/delivery-ops/server/services/myWorkJqlService.js:533-538` | `getFieldId('qaContact') \|\| 'customfield_10860'` etc. (6 fields) + fallback constants | `requireFieldId()` only; no literal |
| `apps/delivery-ops/server/services/myWorkJqlService.js:540-545` | `QA_CONTACT_FIELD = 'customfield_10860'` etc. fallback block | removed |

Central fallback is `shared` + `server/config/jiraFieldsConfig.json` only (scanned but `isConfigDir` exempt).

## A3 — `https://jira.nutanix.com` literal fallback → `getJiraBaseUrl()` (commit f102981 + 2f5efb3)

Before: `process.env.JIRA_BASE_URL || 'https://jira.nutanix.com'` (24 server files) / `DEFAULT_JIRA_BASE_URL = 'https://jira.nutanix.com'` (client/server config).

Removed — single source `server/utils/getJiraBaseUrl.js` (env → `jiraConfig.json` → throw, no literal):

| file:line | old | new |
|-----------|-----|-----|
| `apps/delivery-ops/server/config/api.js:10` | `cfg.jiraBaseUrl \|\| 'https://jira.nutanix.com'` | `getJiraBaseUrl()` |
| `apps/delivery-ops/server/services/cfdcfiService.js` etc. 24 files (see `git show 2f5efb3 --stat`) | `|| 'https://jira.nutanix.com'` / `= 'https://…'` | `getJiraBaseUrl()` import |
| `apps/delivery-ops/client/src/utils/jiraConfig.js:159` | `export const DEFAULT_JIRA_BASE_URL = 'https://jira.nutanix.com'` | `process.env.REACT_APP_JIRA_BASE_URL` throw if missing |
| `shared/src/connectors/env.ts:1048-1055` | `DEFAULT_BASE_URL = 'https://jira.nutanix.com'` | `loadEnv()` throws if `JIRA_BASE_URL` missing |

`nutanix.com` in `organizationConfig` remains allowed (out of scope per requirement).

## A4 — TCMS URL + `'NDB'` segment (commit f844236 + 2f5efb3)

Before: `DEFAULT_TCMS_BASE_URL = 'https://tcms.eng.nutanix.com'` + `'…/NDB/…'` segment literal.

Removed:

| file:line | old | new |
|-----------|-----|-----|
| `apps/delivery-ops/client/src/utils/tcmsConfig.js:218` | `DEFAULT_TCMS_BASE_URL = 'https://tcms.eng.nutanix.com'` | team-specific `getTcmsBaseUrl()` from `tcmsConfig.json` |
| `apps/delivery-ops/server/services/tcmsService.js:801` | `const TCMS_API_BASE = 'https://tcms.eng.nutanix.com'` | `getTcmsBaseUrl()` via `tcmsConfig` + `server/config/tcmsConfig.json` (`baseUrl` + `projectSegment:"NDB"` fallback, hide table if null) |
| `apps/delivery-ops/client/src/utils/tcmsUtils.js` / `tcmsConfig.js` | `/NDB/` path segment literal | `getTcmsSegment()` per-team, fallback to `tcmsConfig.json:projectSegment` |

`server/config/tcmsConfig.json` now holds `projectSegment:"NDB"` so tests retain NDB value without hardcoding.

## A5 — Internal VM URL (commit e094074 + 2f5efb3)

Before: `hoth.corp.nutanix.com` / VM hostname literal.

Removed:

| file:line | old | new |
|-----------|-----|-----|
| `apps/delivery-ops/client/src/layout/utils/sidebarNavConfig.js` | `url: 'https://hoth.corp.nutanix.com/…'` | `externalUrlsConfig.js` constant, `null` → hide nav item |
| `apps/delivery-ops/client/src/config/externalUrlsConfig.js:1` | hardcoded VM URL literal | config-driven URL (from `externalUrlsConfig`), hide when missing |
| `apps/delivery-ops/server/services/emailService.js`, `tcmsService.js`, `outstandingWorkbenchService.js` | `*.corp/eng/dev.nutanix.com` literal | `getJiraBaseUrl()`/`tcmsConfig` only |

## Allowlist grouping — 240 → 181 (59 pruned as stale)

`check-hardcoding.js` scans `apps/delivery-ops/client/src`, `server`, `shared/src`, `mcp` (excludes `/config/`, `__tests__`, `docs`). One entry = file + pattern, can cover many hits (593 total hits → 181 entries).

### Active (181) — kept, still match real code (display labels etc., grandfathered until B→D→C)

| category | count | e.g. file (pattern) |
|----------|-------|---------------------|
| nutanix.com hostname/email | 69 | `apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js` (`nutanix\.com`) |
| NDB literal | 67 | `apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js` (`\bNDB\b`) |
| ERA literal | 23 | `apps/delivery-ops/client/src/components/ComponentReport/HealthCard.jsx` (`\bERA\b`) |
| customfield_N | 14 | `apps/delivery-ops/client/src/components/DateMover/DateMoverForm.js` (`customfield_\d+`) |
| Era literal | 8 | `apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js` (`\bEra\b`) |

### Removed (59) — pruned, no longer match any hit (fallback code already centralized)

| category | count | e.g. removed |
|----------|-------|--------------|
| nutanix.com hostname/email | 25 | `KpiPulse/pulseLink.js`, `utils/jiraConfig.js`, `server/routes/jira/*`, `utils/emailFormatter.js`, `server/services/cfdcfi*` |
| ERA literal | 18 | `routes/myWork.js`, `services/componentReportService.js`, `utils/jqlTemplates.js`, `JIRA-fields-history-for-project-dates.json` |
| internal hostname (`*.corp/eng/dev.nutanix.com`) | 9 | `utils/tcmsConfig.js`, `services/emailService.js`, `services/outstandingWorkbenchService.js`, `services/tcmsService.js` |
| NDB literal | 5 | `utils/tcmsConfig.js`, `utils/previouslyLinkedDeps.js`, `components/Release/ChatbotPage.js` |
| customfield_N | 2 | `server/routes/myWork.js`, `server/services/myWorkJqlService.js` |

`MAX_ALLOWLIST` lowered `240 → 181` in `scripts/check-hardcoding.js`. `check-hardcoding: OK (181 allowlisted)`.

## teamBoardConfig.json f30fe57..HEAD — existing-key diff (server-wins drops)

Only one existing per-team key changed (5 → 6):

- `ndb companionDisciplines`: added `{"projectKey":"OSS","label":"OSS / Third-party","hardGate":"GA"}`

Post-migration: `set via Admin UI: ndb companionDisciplines = [...5 existing, OSS]` (see `docs/runbooks/team-config-migration.md §5b`). `migrate-team-config.js` now prints `WARN` for any such dropped key in dry-run.

All other changes are **new keys** (`releaseProjects`, `gapProjectPrefixes`, `suggestedComponents`, `dedicatedComponents` for ndb/prism-infra/ncn/cerebro-dr) — migration will add them automatically.
