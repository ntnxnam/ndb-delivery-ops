# B3 — JQL Builders + Auth Role Constants: Overlap Report (no merge)

> Queue item B3 — report the overlap only. No code changes. Behaviour unchanged.

## Part 1 — JQL builders

### The builders

| # | File (lines) | Export | Purpose | Trigger |
|---|---|---|---|---|
| 1 | `shared/src/services/payloadJqlService.ts` (586) | `getComponentQueries`, `buildEngineeringPayloadJql`, `buildReleasePayloadJql`, `getWishlistQuery`, `getMovedOutQuery`, `getLongTermProjectsQuery`, `chunkKeys`, `jqlEpicsByParentKeys` + 6 constants | **Release payload** — 6-bucket fixVersion-anchored JQL (top_level_projects → direct_tickets) + Group 2 moved-out + Group 3 long-term + wishlist/deferred/extension sidecars. Byte-equivalent to legacy `payload_jql.py`; SoT for dataset assembly + fetchReleaseData + releaseOutstandingDeferral. | server `fetchReleaseData`, `releaseDatasetService`, `releaseOutstandingDeferralService`, `outstandingWorkbenchService` |
| 2 | `shared/src/services/jqlBuilder.ts` (175) | `buildClosedJql`, `buildTouchedJql`, `buildWorkloggedJql`, `buildReleaseFeatureJql`, `buildReleaseCommitJql`, `buildKpiClosedJql`, `buildFeatureSummaryJql`, `stripDoneFromBaseFilter` | **Report/KPI** — product-agnostic JQL for TPM reports, KPIs, Gantt, crystal-ball. Time-window (closed/touched/worklogged) + release commit/feature + KPI closed. Correctly uses `issuetype` never `type=` and escapes `"` via `esc()`. | `mcp/lighthouse` `buildJql` tool, TPM reports, KPI services, `teamOverallReport` |
| 3 | `apps/delivery-ops/client/src/jira/services/jqlBuilder.js` (320) | `JqlBuilder` class (`where/and/or/project/status/assignee/fixVersion/labels/dateRange/orderBy/formatCondition/formatValue/build`) + `jqlTemplates` (projectIssues/releaseIssues/myOpenIssues/recentlyUpdated/labeledIssues/sprintIssues/overdueIssues) + `jqlValidators` (isValidJql/isExpensiveJql/getComplexityScore) | **Generic fluent builder** — chainable `project = X AND fixVersion = Y ORDER BY` helper + 8 canned templates + validation heuristics. Originally for ad-hoc JIRA explorer / my-work dashboard. | `client/src/jira/index.js` re-export, legacy dashboard widgets; **no server usage** |
| 4 | `apps/delivery-ops/client/src/utils/jqlTemplates.js` (107) + `apps/delivery-ops/server/utils/jqlTemplates.js` (76) | `generateFilterChain(version, excludeVersion)` → 5 ordered filters (Get{ver}FeaturesAndInitiatives → {ver}-All) + `releaseProjectsForTeam` / `getReleaseProjectsFromTeam` + `RELEASE_PROJECTS=undefined` (removed) | **Saved-filter chain** — creates the 5 JIRA saved filters that implement the release hierarchy via `portfolioChildrenOf` / `issuesInEpics` / `subtasksOf` / `filter in ()`. Client creates them (Create/Rename tabs), server renames/cleans them. Explicit "Keep in sync" mirror. | `client ReleaseSetup/CreateRelease/RenameRelease`, `server jiraFilterService.renameReleaseCascade` |
| 5 | `apps/delivery-ops/server/utils/jqlFieldValidator.js` (165) | `filterValidFieldValues`, `filterValidPrimaryComponents`, `sanitizeBaseFilterJql`, `BLACKLISTED_PRIMARY_VALUES` | **Field-value validator** — probe JQL (`field in (values)`) to drop invalid `"primary component"` options before saving team baseFilter; runtime sanitize fallback for `jira.searchCount` 400s. | `server teamConfig` baseFilter save, `outstandingWorkbenchService` |
| 6 | `apps/delivery-ops/server/routes/jqlBuilder.js` (57) | `POST /api/jql-builder/preview`, `GET /corpus`, `POST /test` | **TPM JQL Builder API** — wraps `plaintextToJqlService` (natural-language → JQL) + corpus of per-team `kpiConfig`/`teamBoardConfig` examples + live `searchCount` test via PAT. Not a JQL builder itself, but a route that *uses* builders. | `client/components/tpm/JqlBuilder.js` (TPM Pulse) |

### Overlap matrix — JQL

#### 1. Identical inline primitives (copy-pasted, drift risk low but real)

| Primitive | (1) payloadJqlService | (2) jqlBuilder.ts | (3) client jqlBuilder.js | (4) jqlTemplates | (5) fieldValidator | Divergence |
|---|---|---|---|---|---|---|
| `quote/escape` | `q(v)` = wrap `"` if `\s`, `qInner(v)` = wrap `'` inside `"` | `esc(v)` = `replace(/"/g,'\\"')` | `formatValue` + `needsQuotes` + `isDateString` (quoting + date detection) | no escape (interpolates `${v}` raw) | manual `"${v.replace(/\\/…` quoting | Three different quoting strategies for same JQL string literal concern. (1) handles `Era Future` multi-word correctly via single-quote inner; (2) handles `"` escaping; (3) handles dates/`currentUser()`/spaces. No shared helper. |
| `fixVersion =` anchor | `fixVersion = ${q(release)}` (6 bucket variants) | `fixVersion = "${esc(release)}"` | `fixVersion` via `where('fixVersion','=')` | `fixVersion in (${v})` (saved filter) | not in validator | Same field, 4 spellings; (4) uses `in` not `=` because filter chain collects multiple versions; (1)/(2) use `=` for single release. Intentional semantic difference — not a dedupe target. |
| `status not in (Cancelled)` | `status not in (Cancelled, Backlog)` per bucket | not in (2) — uses `statusCategory = Done` | `status NOT IN (Done,Closed,Resolved)` in templates | `status != Cancelled` in root filter | not in validator | Three status vocabularies: `statusCategory` vs `status`; (1) uses `Cancelled, Backlog`, (3) uses `Done/Closed/Resolved`, (4) uses `!= Cancelled`. Domain-correct per context — keep separate. |
| `project = ERA` / releaseProjects | `options.projectKey` (explicit, D1 — `throw if missing`, no hardcode) | no project filter (wraps `baseFilter` only) | `project(projectKey)` method | `releaseProjectsForTeam(selectedTeam)` → `primary+companions` (throw if missing) | not in validator | (1) and (4) both enforce D1 per-product project resolution — correctly converged after A9/A12. No remaining overlap to dedupe. |
| `issueType` vs `type` | `issueType in (Feature, Initiative)` (correct) | `issuetype in (Feature, Initiative)` + normalizes `type=`→`issuetype=` with warning | `issuetype not in (Sub-task)` | `type in (Initiative, Feature)` in filter 1 (legacy JIRA `type` alias, still valid in saved filters) | not in validator | (2) explicitly warns on `type=` misuse; (4) intentionally keeps `type` for saved-filter compat (JIRA accepts both). Not a bug. |
| `Epic Link` / `Parent Link` hierarchy | `issuesInEpics` + `portfolioChildrenOf` (click-through) + `jqlEpicsByParentKeys` (`"Parent Link" in (...)`) + `jqlWorkByEpicKeys` (`"Epic Link" in (...)`) | not in (2) — no hierarchy | not in (3) | `portfolioChildrenOf("filter = …")` + `issuesInEpics` + `subtasksOf` + `"Parent Link" IS EMPTY` | not in validator | Hierarchy traversal appears only in (1) and (4); indexed `Parent Link`/`Epic Link` fetch was added in (1) as FETCH_STRATEGY `indexed-parent-epic-v1` to replace ScriptRunner at fetch time while keep click-through JQL nested. Correct split — keep separate. |
| `chunkKeys` / IN-clause batching | `chunkKeys(keys, 75)` + `JQL_IN_CHUNK_SIZE=75` | not in (2) | not in (3) | not in (4) | not in validator | Only (1) needs chunking (500-key `key in (...)` would hit URL limit). `routes/feature.js` chunk 80-key OR is the same pattern — correctly in (1)'s domain; no other builder needs it. |
| `wrapTeamScope` / baseFilter wrapping | `wrapTeamScope(baseFilter, raw[bucket])` in `getComponentQueries(…, baseFilter)` | `stripDoneFromBaseFilter` + `(${base}) AND …` in every `build*Jql` | `(${base}) AND …` implicit via `conditions.join(' AND ')` | `filter in (…)` composition | not in validator | (1) and (2) both wrap `baseFilter` but with different semantics: (1) scopes payload to team, (2) scopes report window to team and strips `statusCategory != Done`. Both correct, not duplicate. |

#### 2. Structural overlap (same shape, different wiring)

* **Quoting vs validation**: (5) `filterValidFieldValues` probes JIRA with `${field} in ("a","b")` using same quoting as (1)'s `q`/`qInner` — if quoting diverges, probe will 400 differently than real query. Today both quote identically for safe values; whitespace/multi-word handling matches. Keep as is but note coupling.
* **Saved-filter chain vs payload buckets**: (4) defines 5 filters that *encode the same hierarchy* as (1)'s 6 buckets, but at JIRA filter-definition time (persistent saved filters queried as `filter = "NDB-3.0-All"`), while (1) defines transient search JQL executed directly. They must answer same question ("what is in NDB-3.0?") via different mechanisms — payload buckets are the newer SoT for dataset assembly; the saved-filter chain is kept for JIRA UI navigation and legacy `filter="NDB-3.0-All"` references in (2)'s `buildKpiClosedJql` / `buildFeatureSummaryJql`. Intentional dual read path — keep both, document linkage (already done via comments referencing `payload_jql.py` trunk).
* **Fluent builder vs functional builders**: (3) `JqlBuilder.where().and().or().build()` is a generic string assembler; (2) `buildClosedJql(params)` is a domain-specific function with fixed semantics (`updated >= start AND updated <= end`, `statusCategory = Done`). (3) could theoretically render (2)'s output but would add indirection without value — (2) is declarative and testable against frozen JQL snapshots (`shared/tests/jqlBuilder.test.mjs`).

#### 3. No overlap (correctly separate concerns)

* **Wishlist/deferred/extension labels** (`labels = "ndb-3.0-wishlist"`) exist only in (1) via `deriveReleaseSuffix` + `getWishlistQuery` etc. No other builder touches label-taxonomy sidecars.
* **Moved-out** (`fixVersion was X AND fixVersion not in (X)`) only in (1) — changelog scan, intentionally not in report/KPI JQL.
* **KPI closed** (`filter="X-All" AND (kpiBaseQuery) AND status = Closed AND ("Integrated Version" = X OR fixVersion = X)`) only in (2) — bridges saved-filter world and direct field world.
* **Corpus / plaintext→JQL** (6) is not a builder but a UI for TPMs; it consumes (1)/(2) outputs, does not duplicate them.

### Recommendation — JQL (no merge)

Per queue rule, **do not merge**. If merged later, the only low-risk extraction is leaf primitives — not whole builders:

1. **Keep five builders separate.** They serve different consumers/audit surfaces: (1) is the release payload SoT for dataset jobs, (2) is the report/KPI SoT for MCP + TPM dashboards, (4) is the JIRA saved-filter DDL, (3) is a legacy generic explorer, (5) is a runtime hygiene net. Merging would tangle independent lifecycles and `HOLD A15-A29` product-specific branching.
2. **Extract leaf helpers if touched for other reasons** (opportunistic, not a dedicated PR):
   * `q` / `qInner` / `esc` → `shared/src/utils/jqlQuote.ts` (wrap `"` if whitespace, `'` if inside `"`, escape `"`). (1) and (2) should import same helper; (4) should adopt it instead of raw `${v}`.
   * `extractPrimaryValuesFromJql` / `containsBlacklistedPrimaryInJql` (already 2 places in `jqlFieldValidator.js` vs `outstandingWorkbenchService`) → keep as is until outstandingWorkbench split (C4) lands; then move to `shared/src/utils/jqlParse.ts`.
   * Do NOT extract a shared `buildJql(union)` — (1)'s 6-bucket OR-union and (2)'s time-window JQL have different nullability, ordering, and `extras` semantics; a shared union helper would hide bugs.
3. **Verification if extracted**: `npm --workspace @portfolio-delivery-ops/shared run test` must stay 45 pass (includes `jqlBuilder.test.mjs` golden snapshots); `npm --workspace ndb-status-sender run test` baseline 7/49 598 pass unchanged; `check:compile` PASS (hardcoding allowlist has `jqlTemplates.js` `type in (…)` and `hardcoded jira base` entries — do not add new literals).

---

## Part 2 — Auth role constants

### The implementations

| # | File (lines) | Export | Purpose | Trigger |
|---|---|---|---|---|
| 1 | `apps/delivery-ops/server/services/authService.js` (430) | `checkFeatureAccess(username, feature, options)`, `checkUserRole`, `getAllowlist`, `getEnvironmentAccess`, `checkKpiAdminForTeam`, `checkTeamManagementAdmin`, `getUserPermissions`, `normalizeToUsername`, `isInList` | **Server RBAC SoT** — 4-tier model: Super Admin (`superAdminUsers`), Admin (`adminUsers`), Users (any authenticated), Special Users (`specialAccess` per-feature allowlists). 15 features in `switch(feature)` (`releaseVersions`, `sprintReport`, `kpiEdit`, `teamAdminStrict`, `execAudience`, `dateMover`, etc.). Env-gated modes `all/allowlist/none` per feature. Backed by `allowedUsers.json` via `teamConfig.ALLOWED_USERS_PATH`. | Every server route via `requireAuth(feature)` middleware; login flow |
| 2 | `apps/delivery-ops/server/routes/auth.js` (412) | `POST /api/auth/login` (JIRA `myself` + `transformLegacyPermissions`), `LEGACY_PERMISSION_MAPPING` (10 keys), VooDoo API key CRUD | **Login transform** — validates JIRA PAT, extracts username, maps `allowedUsers.json` legacy arrays → `permissions[]` + `roles[]` via 10-key `LEGACY_PERMISSION_MAPPING` → returns to client. Also grants default open permissions (`release_versions_view`, `kpi_view`, etc.) to all authenticated users. | `client AuthService.login()` / `autoLogin()` |
| 3 | `apps/delivery-ops/client/src/auth/constants/permissions.js` (84) | `PERMISSIONS` (16 values), `TAB_PERMISSIONS` (25 routes), `LEGACY_PERMISSION_MAPPING` (10 keys) | **Client permission constants** — defines permission strings, maps routes→required permissions for sidebar/route guards, and maps legacy server keys → new permission strings (kept in sync with server via comment). | `Sidebar.js`, `routeConfig.js`, `usePermissions.js`, `ProtectedRoute` |
| 4 | `apps/delivery-ops/client/src/auth/constants/roles.js` (66) | `ROLES` (8 values: SUPER_ADMIN, ADMIN, RELEASE_MANAGER, EMAIL_SENDER, VIEWER, SPRINT_MANAGER, KPI_MANAGER, TEAM_EXEC), `ROLE_PERMISSIONS` (role→permission map) | **Client role matrix** — 8 roles each with 3–9 permissions. Used to derive permissions from roles and vice versa (permissionService). | `permissionService.js`, `usePermissions` |
| 5 | `apps/delivery-ops/client/src/auth/services/permissionService.js` (123) | `transformLegacyPermissions`, `hasPermission`, `hasAnyPermission`, `hasAllPermissions`, `normalizeUsername` | **Client permission logic** — duplicates server's `transformLegacyPermissions` for local cache, plus `hasPermission` (direct or via ROLE_PERMISSIONS lookup) → drives `hasAnyPermission`/`hasAllPermissions` for UI gating. | `AuthContext`, `usePermissions`, `ProtectedRoute` |
| 6 | `apps/delivery-ops/client/src/auth/services/authService.js` (349) | `login`, `autoLogin`, `testConnectionAndRefreshPermissions`, `checkAuth`, `getCachedPermissions`, `normalizeUsername`, `clearAuth`, `migrateV1Credentials` | **Client auth flow** — POSTs to `POST /api/auth/login`, caches `userPermissions`/`userRoles`/`permissionsCacheTime` in localStorage (24h), migrates v1 keys, normalizes `user@nutanix.com` → `user`. | Login page, App mount, AuthContext |
| 7 | `apps/delivery-ops/server/middleware/authMiddleware.js` (42) | `requireAuth(feature, options)` | Thin wrapper: `getUsernameFromRequest(req)` → `checkFeatureAccess(username, feature)` → 400/403 or `next()`. | Every protected server route |
| 8 | `shared/src/connectors/auth.ts` (37) | `envAuthProvider()`, `gleanAuthProvider()`, `loomAuthProvider` (deprecated) | **Connector credentials** — supplies `jiraPat`/`confluencePat`/`githubToken` from `process.env` for Jira/Confluence/GitHub connectors. **Not RBAC** — name collision only. | `shared/connectors/jira.ts`, MCP servers |

### Overlap matrix — Auth

#### 1. Identical inline primitives (copy-pasted, drift risk is medium)

| Primitive | (1) server authService | (2) server auth route | (3)/(4) client constants | (5) client permissionService | (6) client authService | Divergence |
|---|---|---|---|---|---|---|
| `normalizeToUsername` / `normalizeUsername` | `normalizeToUsername(input)` — trim/lowercase/strip `@domain` | same inline `replace(/@.*$/, '')` | not in constants | `normalizeUsername(input)` — same | `normalizeUsername(input)` — same | Three identical implementations of `user@domain → user`. (1) adds circular-dependency comment; (5)/(6) duplicate it. Low drift risk (pure function) but 3 copies. |
| `isInList` / membership check | `isInList(username, list)` — normalize each entry then `includes` | inline `map(lowercase).includes` | not in constants | `normalizedUsers.includes` | not in (6) (delegates to server) | Same normalized membership check, 2 spellings. (1) is canonical with `normalizeToUsername` helper; (2)/(5) inline it. |
| `LEGACY_PERMISSION_MAPPING` | not in (1) (uses `getAllowlist(legacyKey, specialKey)` per call) | 10-key map `allowedUsers → [release_versions_view, release_trends_view]` etc. | 10-key map identical (comment "Keep in sync with server/routes/auth.js") | reads map from (3) | not in (6) | **True duplication** — same 10 keys with same permission strings in (2) and (3), documented "Keep in sync". Already drifted once: (2) gives `allowedUsers → [release_versions_view, release_trends_view]` (2 perms), (3) gives `[release_versions_view, release_trends_view]` — currently in sync, but (2) defaults-open adds `email_send_release`/`ai_insights_view` etc. for all auth'd users while (3) expects same defaults via `TAB_PERMISSIONS['/']=[]`. Divergence is intentional (server grants, client gates) but fragile. |
| `ROLES` / role→permission | not in (1) — server has no ROLES concept; tiers are `isSuperAdmin/isAdmin/isUser/specialAccess` booleans | `roles.add('super_admin')` / `admin` / `release_manager` etc. derived from permissions | `ROLES` 8 values + `ROLE_PERMISSIONS` 8×3–9 | `ROLE_PERMISSIONS[role]?.includes(permission)` lookup + same `roles.add` derivation | caches `roles[]` from server | **Parallel role models** — server tiers (2 booleans + 7 specialAccess booleans) vs client 8 ROLE_PERMISSIONS matrix. They overlap conceptually (`superAdminUsers` ↔ `SUPER_ADMIN = Object.values(PERMISSIONS)`, `adminUsers` ↔ `ADMIN` 9 perms) but semantics differ: server's `ROLE_PERMISSIONS` is not a source of truth there — server enforces `switch(feature)` directly, client enforces `TAB_PERMISSIONS[route]` + `hasPermission`. The two models must agree via `transformLegacyPermissions` mapping but are not mechanically linked. |
| `transformLegacyPermissions` | not in (1) (uses `checkFeatureAccess` switch) | `transformLegacyPermissions(serverData, username)` — 40-line mapping + defaults-open grants | not in (3) | `transformLegacyPermissions(serverData, _username)` — same logic, reads `isSuperAdmin` boolean vs (2)'s `superAdminUsers` array | not in (6) (calls server) | Two copies of same function with subtle divergence: (2) checks `serverData.superAdminUsers` array, (5) checks `serverData.isSuperAdmin` boolean (expects server already resolved). (5) is marked "for local cache" — correct split, but drift risk if default-open permission set changes (7 perms added in (2) at `permissions.add('email_send_release')…` block — (5) does NOT replicate that block, so client-local transform would yield fewer permissions if ever called again. Currently `permissionService.getUserPermissions` is deprecated/no-op, so not live — but dead code still carries risk. |
| `getEnvironmentAccess` / page access modes | `getEnvironmentAccess(feature)` — reads `process.env.RELEASE_VERSIONS_PAGE_ACCESS` → `all/allowlist/none` | not in (2) | not in (3) | not in (5) | not in (6) | Only on server. Client has no env-gating concept — correctly separate (client cannot enforce `none` mode, server returns 403). |
| `checkFeatureAccess` switch (15 features) | 15-case switch (`releaseVersions`, `releaseVersionsEmail`, `kpiEdit`, `execAudience`, `dateMover`, etc.) | not in (2) (only login) | not in (3) — `TAB_PERMISSIONS` 25 routes is the client analog | `hasPermission(userPermissions, userRoles, permission)` generic check | not in (6) | **No duplication** — server enforces feature strings, client enforces route permissions. They are different granularities: server `kpiAdmin` checks `checkKpiAdminForTeam(username, teamId)` per-team allowlist `kpiAdminUsers[teamId]`; client `KPI_MANAGE` checks `ROLES.KPI_MANAGER` global. Team-scoped vs global is intentional — do not unify. |
| `AuthContext` / credentials | not in (1) | not in (2) | not in (3) | not in (5) | `localStorage username/userEmail/jiraToken/userPermissions/userRoles` | (8) `shared/connectors/auth.ts` `AuthContext { jiraPat, githubToken … }` is **unrelated** — supplies connector PATs from env, not user RBAC. Name collision only — keep separate. |

#### 2. Structural overlap (same shape, different wiring)

* **Defaults-open grant**: (2) grants 7 permissions to every authenticated user (`email_send_release`, `release_versions_view`, `release_trends_view`, `sprint_reports_view`, `kpi_view`, `email_history_view`, `ai_insights_view`, `crystal_ball_access`, `kpi_manage`). (1) grants `kpiView` → `isUser` (any auth'd), `emailHistory` → `isUser` (any auth'd). Same intent, different mechanism: (2) materializes defaults at login, (1) checks `isUser` at request time. They agree today but could drift if one adds/removes a default — keep aligned via review, not code share (client defaults are in login response, server defaults are in `checkFeatureAccess` switch).
* **Sidebar/route gating**: (3) `TAB_PERMISSIONS['/release-setup'] = [RELEASE_SETUP_MANAGE]` + (7) `requireAuth('releaseSetup')` are meant to be the same check on two tiers (client hides nav, server rejects request). They use different strings (`release_setup_manage` vs `releaseSetup`) — mapping is via convention, not code. Divergence is medium risk: a new route could add client `TAB_PERMISSIONS` without server `requireAuth` and appear to work (200) when it should 403, or vice versa. Keep both but add a cross-check (see recommendation).
* **Team-scoped admin**: (1) `checkKpiAdminForTeam(teamId)` (`kpiAdminUsers[teamId]`) + `checkTeamManagementAdmin(teamId)` (`productAdminUsers[teamId]`) are server-only team-scoped checks. Client has no team-scoped permission concept — `TEAM_EXEC` is global. This is intentional: team admin is enforced server-side at `POST /api/admin/*`; client just shows/hides Team Management link via `TEAM_MANAGEMENT`. Do not add client team-scoped RBAC.

#### 3. No overlap (correctly separate concerns)

* **VooDoo API key** (`encryptAPIKey`/`decryptAPIKey`/`userProfiles/*.json`) in (2) is unrelated to RBAC — key storage for external API, not permission.
* **Tempo/worklog JQL** vs auth — no crossing.
* **Connector `envAuthProvider`** (8) supplies `JIRA_PAT` for MCP + shared connectors — env-driven, no user/permissions; correctly separate from (1)'s per-user `allowedUsers.json`.

### Recommendation — Auth (no merge)

Per queue rule, **do not merge**. If merged later, the only low-risk extraction is leaf primitives — not whole RBAC models:

1. **Keep two RBAC tiers separate.** Server is the enforcement SoT (`checkFeatureAccess` switch + per-team `kpiAdminUsers[teamId]`); client is the display SoT (`TAB_PERMISSIONS` + `ROLES`). Merging into a shared `roles.ts` would couple server allowlist shape (`allowedUsers.json` `superAdminUsers`/`specialAccess`/`kpiAdminUsers[teamId]`) to client `ROLE_PERMISSIONS` matrix — server cannot adopt client's 8-role model without migrating `allowedUsers.json` for every product, and client cannot adopt server's env-gated `all/allowlist/none` without exposing env secrets.
2. **Extract leaf helpers if touched for other reasons** (opportunistic, not a dedicated PR):
   * `normalizeToUsername` → `shared/src/utils/normalizeUsername.ts` (1 line; 3 copies today in (1)/(5)/(6)).
   * `LEGACY_PERMISSION_MAPPING` → single source in `shared/src/domain/rbac.ts` (already D41 SoT candidate) — both (2) and (3) should import it. Today they are "Keep in sync" duplicates; a shared import would make drift a compile error.
   * Do NOT extract `transformLegacyPermissions` — (2) and (5) have intentionally diverged signatures (`superAdminUsers[]` vs `isSuperAdmin` boolean) for login vs cache; merging would hide that difference.
3. **Add a cross-check instead of merging**: a `scripts/check-rbac.js` guard that asserts every `TAB_PERMISSIONS` route maps to a `checkFeatureAccess` feature (and vice versa) would catch the client-hide-without-server-enforce divergence. Suggested for BOW (not this PR).
4. **Verification if extracted**: `check:compile` PASS; `shared 45 pass / ndb 7/49 598 pass` baseline unchanged; login still returns `permissions[]` + `roles[]` + `isSuperAdmin` (contract with `client/auth/services/authService.js` cache).

---

## What is NOT duplicated

* The sanitizer (`emailHtmlSanitize`) and `emailFormatter` (Quill/Wiki/ADF → HTML) are single-sourced — no duplicate parsers in other parts of the codebase (see B2 report).
* `plaintextToJqlService` (natural-language → JQL) is single-sourced in `server/services/plaintextToJqlService.js` — no duplicate NL→JQL parser in shared/client.

## Verification

* `npm run check:compile` — PASS (181+109+212) expected; no code changed.
* `shared 45 pass / ndb 7/49 598 pass` baseline — not re-run (report only, no code); re-run if any leaf extraction lands.
* Golden snapshot `shared/tests/jqlBuilder.test.mjs` frozen JQL strings would catch quoting drift if `q`/`esc` are unified.

## Files audited

* JQL: `shared/src/services/payloadJqlService.ts`, `shared/src/services/jqlBuilder.ts`, `client/src/jira/services/jqlBuilder.js`, `client/src/utils/jqlTemplates.js`, `server/utils/jqlTemplates.js`, `server/utils/jqlFieldValidator.js`, `server/routes/jqlBuilder.js`, `server/services/jiraFilterService.js`, `server/services/plaintextToJqlService.js`, `shared/tests/jqlBuilder.test.mjs`
* Auth: `server/services/authService.js`, `server/routes/auth.js`, `server/middleware/authMiddleware.js`, `client/src/auth/constants/permissions.js`, `client/src/auth/constants/roles.js`, `client/src/auth/services/permissionService.js`, `client/src/auth/services/authService.js`, `shared/src/connectors/auth.ts`
* Config: `server/config/allowedUsers.json` (via `teamConfig.ALLOWED_USERS_PATH`), `server/utils/teamConfig.js`
* Docs: `docs/refactor-queue.md` (B3), `docs/architecture/email-renderers-overlap.md` (B2 pattern), `CONSOLIDATION.md` #1
