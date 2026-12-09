# EXECUTION_PROMPT — Mark NDB-2.12 Released (Lighthouse SoT)

**Date:** 2026-12-09
**Branch:** `chore/release-ndb-2.12-mark-released`
**Owner:** namratha.singh (allowlist `releaseVersionsEmailSenders` + `releaseConfigAllowedUsers`)
**Model:** muse-spark-816b
**Source-of-truth:** `SESSION_MASTER_HANDOVER.md` (2026-12-09) + `apps/delivery-ops/server/config/releaseVersionsEmailConfig.json` (NDB-2.11 precedent `308340b`) + live JIRA `GET /rest/api/2/project/ERA/versions`
**Product-agnostic:** NDB is one tenant via `teamBoardConfig.json` (D1, D43)

---

## 1. Goal

**One truth: `NDB-2.12` is done — everywhere agrees, no manual defaults.**

- **Business (Portfolio Manager / Team Exec / TPM):** Gantt, Project Status, KPIs, past-release reports, exec chat “how’s NDB-2.12?” all show **Shipped 2026-12-09** (GA solid), no active PG/CG countdown, no open-must-fix carry. Planning automatically rolls to `NDB-3.0` — users don’t pick a dead default.
- **Technical (SoT, D1/D13):** Lighthouse `releaseGateDates["NDB-2.12"].released=true` is single source; `_jira` mirror `ERA released:true` syncs JIRA; defaults are **derived** via `pickNextUpcomingGaVersion → persistDefaultReleaseVersion` (not hardcoded), so next one-dot unreleased wins. Task closes only when file-proof shows `released:true` everywhere with audit `releasedAt/By + syncedAt`.

---

## 2. Objective

Mark `NDB-2.12` as **Released today (2026-12-09)** in the single lighthouse SoT so every consumer (Project Status, Release Gantt, gateTimeline, email, MCP `get_release_versions`) sees `released:true` without duplicating logic or hardcoding defaults. Conclude with file-proven evidence, not claims.

**Canonical SoT:** `apps/delivery-ops/server/config/releaseVersionsEmailConfig.json:releaseGateDates["NDB-2.12"]` — all server services read it (`releaseGateDateResolver`, `releaseFinalizeService`, `releaseDataService`, `gateTimelineService`). JIRA is secondary truth via `GET /project/ERA/versions`; `_jira` meta is a synced mirror.

---

## 3. Required Change (minimal)

Edit **one file only**:

**`apps/delivery-ops/server/config/releaseVersionsEmailConfig.json`**

```json
"NDB-2.12": {
  // ... existing gates: conceptCommit1, conceptCommit2, ecDate, ccm1Gate, commitGate1/2, promotionGate1/2, ga1/2/3 (ga3=2026-12-09 solid, reason="RM-approved slip ...")
  "devDRIs": ["akshay.chandak"],
  "qaDRIs": ["saurabh.srivastava"],
  "released": true,
  "releasedAt": "2026-12-09T15:53:40.017Z", // ISO now, date part must be 2026-12-09
  "releasedBy": "namratha.singh",
  "_jira": {
    "name": "NDB-2.12",
    "projectKey": "ERA",
    "released": true,
    "syncedAt": "2026-12-09T15:53:40.017Z"
  }
}
```

Precedent: `NDB-2.11` same shape at `308340b` (`releasedAt:2026-11-20T04:05:06.256Z`, `projectKey:ERA`). Preserve order: gates → devDRIs → qaDRIs → released fields → `_jira`. Do not touch `NDB-2.10`, `NDB-2.10.1`, `NDB-2.11`, `NDB-3.0`, patch releases.

**No other JSON manual edits.** In particular do **not** edit:

- `releaseVersionsColumnsConfig.json:defaultReleaseVersion` (currently `NDB-2.12`)
- `teamBoardConfig.json:teams[ndb].defaultReleaseVersion / defaultRelease` (currently `NDB-2.12`)

Rationale: default is **derived** (see §4 Guardrails).

---

## 4. Acceptance Criteria (all must pass, file-proven)

- [ ] **AC1 — Lighthouse SoT released:** `node -e "JSON.parse(fs.readFileSync('apps/delivery-ops/server/config/releaseVersionsEmailConfig.json')).releaseGateDates['NDB-2.12'].released===true"` → true. `releasedAt` ISO date part `2026-12-09`, `releasedBy` non-empty, `_jira.released===true`, `_jira.projectKey==="ERA"`, `_jira.syncedAt===releasedAt`.
- [ ] **AC2 — GA date preserved:** `ga3.date==="2026-12-09"` `style==="solid"` `color==="#28a745"` unchanged; `ga1`/`ga2` still dotted old dates. `devDRIs`/`qaDRIs` unchanged.
- [ ] **AC3 — One-file diff:** `git diff --stat` shows exactly `1 file changed` (`releaseVersionsEmailConfig.json`), `+11 -2` (released block + newline at EOF). No `teamBoardConfig.json` or `releaseVersionsColumnsConfig.json` in diff.
- [ ] **AC4 — JSON valid:** `node -e "JSON.parse(fs.readFileSync('apps/delivery-ops/server/config/releaseVersionsEmailConfig.json','utf8'))" ` exits 0. `git diff` shows no `localhost` (`grep -r localhost` 0 hits, per `no-localhost.mdc`).
- [ ] **AC5 — Precedent parity:** `NDB-2.11` still `released:true` `releasedAt:2026-11-20T04:05:06.256Z` (not overwritten). `diff` shows only `NDB-2.12` block added.
- [ ] **AC6 — Default logic untouched (guardrail proof):** `grep -n "defaultReleaseVersion" apps/delivery-ops/server/services/releaseDataService.js` shows `persistDefaultReleaseVersion` still guards `isOneDotRelease` (`releaseDataService.js:41`) and is called via `pickNextUpcomingGaVersion` (`releaseDataService.js:114,141` → `teamScope.js:106`). No manual default edit in this PR.
- [ ] **AC7 — JIRA parity documented:** Either (a) live `PUT /rest/api/2/version/{id} {released:true,releaseDate:"2026-12-09"}` via `POST /api/config/releases/NDB-2.12/mark-released` with Bearer PAT succeeded and `GET /project/ERA/versions` shows `released:true` for `NDB-2.12`, or (b) explicitly logged as `pending JIRA PAT - lighthouse repair only` with `jiraResults` note and `_jira.syncedAt` still set. Do not claim JIRA released without `curl -H "Authorization: Bearer $JIRA_PAT"` evidence.

Evidence files to generate in `/tmp/delivery-ops-verify/`:

- `release-2.12-mark.json` — `{"lighthouse": {"released":true,"releasedAt":"...","_jira.released":true}, "ga3":"2026-12-09", "jiraLive": {"ERA":true}|"pending"}`
- `release-diff.txt` — `git diff apps/delivery-ops/server/config/releaseVersionsEmailConfig.json`
- `jira-versions.json` — `GET /project/ERA/versions` filtered to `NDB-2.12` (or `pending` marker if no PAT)

---

## 5. Guardrails (must not violate)

1. **Derived default — do not hardcode:** Never set `defaultReleaseVersion`/`defaultRelease` to `NDB-3.0` manually. `releaseDataService.persistDefaultReleaseVersion` (`isOneDotRelease` gate) + `teamScope.pickNextUpcomingGaVersion` auto-advances default to next one-dot unreleased (`NDB-3.0`, GA `2027-05-15`) on next authenticated `listOpenReleaseVersions` call after JIRA `released:true`. Manual bump would be overwritten and violates D1 product-agnostic derived config.

2. **Single SoT:** All consumers must read `releaseGateDates` via `releaseGateDateResolver`/`gateTimelineService`, not duplicate gate dates. Do not add a new `status: shipped` field (D13 proposed `status: planning|active|shipped|archived` never landed — current SoT is `released:boolean`).

3. **Idempotent / append-only:** `markReleased` must 409 if `existing.released` already true (`releaseFinalizeService.js:33`). Do not re-run on already-released `NDB-2.11`.

4. **Preserve other releases:** Do not reorder `releaseGateDates` keys; do not change `NDB-3.0` CG/PG slip reasons. Keep `sprintDates` array untouched.

5. **Product-agnostic (D1, no-hardcoding.mdc):** No literal `NDB-` prefix in service code; use `teamBoardConfig.releasePrefix` / `getProductPrefixes(teamId)` for JQL. This prompt's `NDB-2.12` literal is allowed only in config JSON and verification scripts.

6. **Auth & audit:** `releaseFinalizeService.isAuthorized` checks `allowedUsers.json:releaseConfigAllowedUsers|adminUsers|superAdminUsers`. `releasedBy` must be real username, not `unknown`. Keep `releasedAt` as ISO UTC, not local `2026-12-09T21:22 IST`.

7. **No unsolicited send:** `markReleased` email to `ndb-tpms@nutanix.com` + `versionDRIs` is separate from dense email. Do not auto-send leadership digest; announcement is preview→edit→send via `POST /api/config/releases/:version/announcement-send`.

---

## 6. Execution Steps (execute, not plan)

1. `git checkout -b chore/release-ndb-2.12-mark-released`
2. `node - <<'JS'` — load JSON, inject `released/releasedAt/releasedBy/_jira` as in §2, preserve key order, `JSON.stringify(json,null,2)+"\n"` write.
3. `node -e "JSON.parse(fs.readFileSync('apps/delivery-ops/server/config/releaseVersionsEmailConfig.json'))"` — must pass.
4. `git diff --stat` — expect 1 file.
5. If `JIRA_PAT` set: `curl -s -H "Authorization: Bearer $JIRA_PAT" https://jira.nutanix.com/rest/api/2/project/ERA/versions | jq '.[] | select(.name=="NDB-2.12") | {released,releaseDate}'` — record as `jira-versions.json`; optionally `POST /api/config/releases/NDB-2.12/mark-released` to sync JIRA + move open `fixVersion="NDB-2.12" AND status NOT IN (Done,Complete,Closed,Cancelled,Fixed)` tickets to `master`.
6. Generate `/tmp/delivery-ops-verify/release-2.12-mark.json` + `release-diff.txt`.
7. Do **not** edit `teamBoardConfig.json` or `releaseVersionsColumnsConfig.json` — verify they remain `NDB-2.12` and will auto-bump on next JIRA fetch.

---

## 7. Documentation to Conclude Task

1. **This file:** `EXECUTION_PROMPT_RELEASE_NDB_2_12.md` (you are reading it) — checked in at repo root.
2. **Code:** One commit `chore(release): mark NDB-2.12 released 2026-12-09` with body `SoT releaseGateDates released:true + _jira mirror; defaults derived via pickNextUpcomingGaVersion -> NDB-3.0 on next JIRA sync`.
3. **`SESSION_MASTER_HANDOVER.md`:** Append entry under `## Releases` — `NDB-2.12 released 2026-12-09T15:53:40Z by namratha.singh (lighthouse SoT); JIRA sync pending/complete; defaults still NDB-2.12 until live versions refresh`.
4. **`docs/release-notes/RELEASE_NOTES.md`:** Add `### NDB-2.12 — 2026-12-09` line (if release-notes surface exists) or `docs/guides/ADMIN_GUIDE.md` release lifecycle note.
5. **Evidence:** `/tmp/delivery-ops-verify/VALIDATION-RELEASE-2.12.md` checklist linking AC1-AC7 to file outputs (do not claim JIRA released without `jira-versions.json`).

Close only when AC1-AC5 file-proven; AC6 diff-proven; AC7 documented as complete or pending with next step.

---

## 8. Validation Command

```bash
node -e "const j=JSON.parse(require('fs').readFileSync('apps/delivery-ops/server/config/releaseVersionsEmailConfig.json','utf8')); const r=j.releaseGateDates['NDB-2.12']; console.log(r.released===true && r._jira.released===true && r.ga3.date==='2026-12-09' ? 'AC1-2 PASS' : 'FAIL', r)"
git diff --stat | grep -q "1 file changed" && echo "AC3 PASS" || echo "AC3 FAIL"
node -e "JSON.parse(require('fs').readFileSync('apps/delivery-ops/server/config/releaseVersionsEmailConfig.json','utf8')); console.log('AC4 JSON valid PASS')"
grep -q '"released": true' apps/delivery-ops/server/config/releaseVersionsEmailConfig.json && echo "AC5 NDB-2.12 released PASS"
grep -q "persistDefaultReleaseVersion" apps/delivery-ops/server/services/releaseDataService.js && echo "AC6 guardrail PASS"
```

All must exit 0 before merging to `main` and handing back to user.

