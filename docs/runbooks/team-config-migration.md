# Runbook — Team Config Migration to External Paths

**Purpose:** Move the 3 runtime config files out of the deploy folder so future `deploy-to-production.sh` runs never overwrite prod edits. Current server path is `SERVER_PATH=/var/www/html/ndb-delivery-ops` (default in `apps/delivery-ops/scripts/deploy-to-production.sh`). External path is a sibling directory **outside** that folder.

**Files (10 runtime-written configs + data):** `teamBoardConfig.json`, `kpiConfig.json`, `allowedUsers.json`, `releaseVersionsEmailConfig.json`, `releaseVersionsColumnsConfig.json`, `releaseVersionsCCConfig.json`, `dependencyViewConfig.json`, `schedules.json`, `teamOrgConfig.json`, `JIRA-fields-history-for-sos.json` — all under `apps/delivery-ops/server/config/` (plus `server/data/*` for emailHistory/scheduledEmails/statusSnapshots/quality-loop). All are auto-excluded from deploys (`zip -x` + `rsync --exclude` + backup in both `deploy-to-production.sh` and `lib/deploy.sh`) and support external paths via env vars.

**Prereqs:** SSH access to prod (`santhosh.s@santhosh-s-1.umsvm.nutanix.com` or your `PRODUCTION_SERVER`), `node` on prod (already installed for delivery-ops).

> **NEVER** run deploy scripts, `scp` from local, or `ssh` during token-diet tasks — this runbook is for Namratha (prod owner) only. Token-diet branch `token-diet-step3` must NOT be deployed until this runbook is done.

> **Critical ordering constraint:** The server currently runs old code that only partly honours the env paths (`TEAM_BOARD_CONFIG_PATH` is honoured; `KPI_CONFIG_PATH`/`ALLOWED_USERS_PATH` are not fully honoured until `token-diet-step3` is deployed). Env vars **must go live together with deploying `token-diet-step3`**, never before. Adding them early would point old code at external files it does not fully read, breaking prod.

---

## 0. Local — merge token-diet-step3 to main + manual smoke test

Do this on your **laptop** before touching prod:

```bash
# On laptop, from repo root:
git checkout main && git pull
git merge token-diet-step3 --no-ff -m "merge: token-diet-step3 — external config + declutter"
git push origin main

# Manual smoke test of main pages (local dev on 8899/8001):
npm run delivery-ops:dev
# Open http://localhost:8899 and verify:
# - Admin → Teams list shows all teams (ndb, prism-infra, ncn, cerebro-dr)
# - Any page that reads teamBoardConfig (e.g. Team Overall Report, Sprint Performance)
# - KPI route: /api/jira/kpi?teamId=ndb returns 200
# - Protected route respects allowedUsers (login with allowed user succeeds)
```

Only proceed to server steps if smoke test passes.

---

## 1. Server prep — dirs, seed, dry-run, apply

On the **prod server**:

### 1a. Create external config directory (outside deploy folder)

```bash
ssh $PRODUCTION_SERVER   # e.g. santhosh.s@santhosh-s-1.umsvm.nutanix.com
echo $SERVER_PATH        # should be /var/www/html/ndb-delivery-ops if default

# External dir — sibling of SERVER_PATH, NOT inside it:
sudo mkdir -p /opt/ndb-delivery-ops-config
sudo chown $(whoami) /opt/ndb-delivery-ops-config
ls -ld /opt/ndb-delivery-ops-config /var/www/html/ndb-delivery-ops
```

> Alt: if `/opt` is not writable, use `${SERVER_PATH}_config` → `/var/www/html/ndb-delivery-ops-config` (also outside deploy folder). Pick one and use it consistently below.

### 1b. Seed external directory from current server files (authoritative)

Server files are the source of truth for live teams/users. Copy them out **before** any repo merge:

```bash
# From prod, still SSHed in:
cp -a /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/config/teamBoardConfig.json /opt/ndb-delivery-ops-config/
cp -a /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/config/kpiConfig.json /opt/ndb-delivery-ops-config/
cp -a /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/config/allowedUsers.json /opt/ndb-delivery-ops-config/

ls -lh /opt/ndb-delivery-ops-config/
# expect 3 files, same sizes as server originals
```

Verify external copies are valid JSON:

```bash
node -e "for(const f of ['teamBoardConfig','kpiConfig','allowedUsers']) require('/opt/ndb-delivery-ops-config/'+f+'.json'); console.log('JSON OK')"
```

### 1c. Get repo files onto server (prefer scp) + dry-run

Prefer `scp` from laptop (no `git clone` on prod). On **laptop**:

```bash
scp apps/delivery-ops/server/config/teamBoardConfig.json $PRODUCTION_SERVER:/tmp/repo-teamBoardConfig.json
scp apps/delivery-ops/server/config/kpiConfig.json $PRODUCTION_SERVER:/tmp/repo-kpiConfig.json
scp apps/delivery-ops/server/config/allowedUsers.json $PRODUCTION_SERVER:/tmp/repo-allowedUsers.json
scp scripts/migrate-team-config.js $PRODUCTION_SERVER:/tmp/migrate-team-config.js
```

On **prod** (where `migrate-team-config.js` is now in `/tmp`):

```bash
# teamBoardConfig — per-team merge, server wins, repo fills missing keys:
node /tmp/migrate-team-config.js \
  --repo /tmp/repo-teamBoardConfig.json \
  --server /opt/ndb-delivery-ops-config/teamBoardConfig.json

# Expected: lists each team (ndb, prism-infra, ncn, cerebro-dr),
# shows keys only in repo that will be added (e.g. releaseProjects etc.)
# Summary: N missing key(s), M new team(s).

# kpiConfig — server wins entirely:
node /tmp/migrate-team-config.js \
  --repo /tmp/repo-kpiConfig.json \
  --server /opt/ndb-delivery-ops-config/kpiConfig.json

# allowedUsers — server wins entirely:
node /tmp/migrate-team-config.js \
  --repo /tmp/repo-allowedUsers.json \
  --server /opt/ndb-delivery-ops-config/allowedUsers.json
```

**All 3 should report dry-run only.** If `teamBoardConfig` shows missing keys, those are the per-product fields that will be backfilled. `kpiConfig`/`allowedUsers` should say server wins — no merge.

### 1d. Apply (with backup)

Only after dry-run looks correct:

```bash
node /tmp/migrate-team-config.js \
  --repo /tmp/repo-teamBoardConfig.json \
  --server /opt/ndb-delivery-ops-config/teamBoardConfig.json --apply

# Check backup was created next to the server file:
ls -lh /opt/ndb-delivery-ops-config/teamBoardConfig.json.backup_*

node /tmp/migrate-team-config.js \
  --repo /tmp/repo-kpiConfig.json \
  --server /opt/ndb-delivery-ops-config/kpiConfig.json --apply

node /tmp/migrate-team-config.js \
  --repo /tmp/repo-allowedUsers.json \
  --server /opt/ndb-delivery-ops-config/allowedUsers.json --apply

# Verify external files still valid JSON:
node -e "for(const f of ['teamBoardConfig','kpiConfig','allowedUsers']) console.log(f, JSON.parse(require('fs').readFileSync('/opt/ndb-delivery-ops-config/'+f+'.json','utf8')).teams ? 'teams OK' : 'keys OK')"
```

`--apply` backs up the existing **target** (default = `--server`) to `*.backup_<ISO-timestamp>` before writing. For `teamBoardConfig`, server values win; only keys missing on server are added. For `kpiConfig`/`allowedUsers`, server wins entirely — file is kept as-is unless missing.

> **Do NOT add env vars or restart yet** — old code is still running (see ordering constraint above). External files are now seeded and merged but not yet live.

---

## 2. Freeze admin edits

Announce a short freeze — no Admin UI edits to teams/users/KPIs until deploy is done. This prevents edits landing in the old in-tree files between seed and deploy.

---

## 3. Re-seed + re-apply just before deploy

Right before the deploy window, re-sync any edits that slipped in during the freeze setup:

```bash
# On prod:
cp -a /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/config/teamBoardConfig.json /opt/ndb-delivery-ops-config/teamBoardConfig.json.pre-deploy
cp -a /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/config/kpiConfig.json /opt/ndb-delivery-ops-config/kpiConfig.json.pre-deploy
cp -a /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/config/allowedUsers.json /opt/ndb-delivery-ops-config/allowedUsers.json.pre-deploy

# Re-apply merge (same scp'd repo files from step 1c; re-scp if main moved):
node /tmp/migrate-team-config.js --repo /tmp/repo-teamBoardConfig.json --server /opt/ndb-delivery-ops-config/teamBoardConfig.json --apply
node /tmp/migrate-team-config.js --repo /tmp/repo-kpiConfig.json --server /opt/ndb-delivery-ops-config/kpiConfig.json --apply
node /tmp/migrate-team-config.js --repo /tmp/repo-allowedUsers.json --server /opt/ndb-delivery-ops-config/allowedUsers.json --apply

node -e "for(const f of ['teamBoardConfig','kpiConfig','allowedUsers']) require('/opt/ndb-delivery-ops-config/'+f+'.json'); console.log('JSON OK')"
```

---

## 4. Add env lines to server/.env, then deploy with the updated deploy script

Env vars and new code must go live **together** (atomic deploy). Do this in one sequence:

### 4a. Add env lines on prod

Edit the **server's** `.env` (not repo `.env.example`) on prod:

```bash
ssh $PRODUCTION_SERVER
cat /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/.env
# Add these 3 lines (values must match the external dir from step 1a):
```

Add to `/var/www/html/ndb-delivery-ops/apps/delivery-ops/server/.env` (all 10 + data):

```
TEAM_BOARD_CONFIG_PATH=/opt/ndb-delivery-ops-config/teamBoardConfig.json
KPI_CONFIG_PATH=/opt/ndb-delivery-ops-config/kpiConfig.json
ALLOWED_USERS_PATH=/opt/ndb-delivery-ops-config/allowedUsers.json
RELEASE_VERSIONS_EMAIL_CONFIG_PATH=/opt/ndb-delivery-ops-config/releaseVersionsEmailConfig.json
RELEASE_VERSIONS_COLUMNS_CONFIG_PATH=/opt/ndb-delivery-ops-config/releaseVersionsColumnsConfig.json
RELEASE_VERSIONS_CC_CONFIG_PATH=/opt/ndb-delivery-ops-config/releaseVersionsCCConfig.json
DEPENDENCY_VIEW_CONFIG_PATH=/opt/ndb-delivery-ops-config/dependencyViewConfig.json
SCHEDULES_CONFIG_PATH=/opt/ndb-delivery-ops-config/schedules.json
TEAM_ORG_CONFIG_PATH=/opt/ndb-delivery-ops-config/teamOrgConfig.json
JIRA_FIELDS_HISTORY_SOS_PATH=/opt/ndb-delivery-ops-config/JIRA-fields-history-for-sos.json
QUALITY_LOOP_DB_PATH=/opt/ndb-delivery-ops-config/quality-loop.json
# server/data/* (emailHistory, scheduledEmails, statusSnapshots, fieldHistory) stay in DATA_DIR; if externalized set via symlink or DATA_DIR env
```

Verify `.env` has no duplicates:

```bash
grep -E "TEAM_BOARD_CONFIG_PATH|KPI_CONFIG_PATH|ALLOWED_USERS_PATH|RELEASE_VERSIONS|DEPENDENCY_VIEW|SCHEDULES_CONFIG|TEAM_ORG_CONFIG|JIRA_FIELDS_HISTORY|QUALITY_LOOP_DB" /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/.env
```

> `teamConfig.js` in `token-diet-step3` honours all 3 env vars (with fallback to `ALLOWED_USERS_CONFIG_PATH` for backwards compat). Local dev keeps default `apps/delivery-ops/server/config/*.json` when env is unset.

### 4b. Deploy from laptop with the updated deploy script

From your **laptop** (repo on `main` after step 0):

```bash
# Laptop command — the updated deploy script excludes the 3 config files from zip/rsync
# and backs up server copies + .env to ${SERVER_PATH}_backups/backup_<timestamp>/:
apps/delivery-ops/scripts/deploy-to-production.sh
# or: bash apps/delivery-ops/scripts/deploy-to-production.sh
```

What the deploy does (for reference — both `apps/delivery-ops/scripts/deploy-to-production.sh` and `scripts/lib/deploy.sh` now handle it):
- `zip -x` + `rsync --exclude` for all 3 config files
- `cp -a` backup of server’s copies (plus `server/.env`) to `${SERVER_PATH}_backups/backup_<timestamp>/` before syncing
- Next deploy will preserve `/opt/...` files (they’re outside `SERVER_PATH`) and not overwrite old in-tree copies

---

## 5. Verify

On prod:

```bash
pm2 restart delivery-ops
pm2 logs delivery-ops --lines 50   # watch for "teamBoardConfig load failed" — should be none
sleep 5 && curl -s http://localhost:8001/api/health | head

# Confirm deploy backup includes .env + 3 configs:
ls -lh /var/www/html/ndb-delivery-ops_backups/backup_*/ | head
```

In browser (or via curl with auth):
- Open Admin page → Teams list should show all teams, per-team fields present (`releaseProjects`, `gapProjectPrefixes`, `suggestedComponents`, `dedicatedComponents`)
- Verify a protected route still respects `allowedUsers` (login with a known allowed user succeeds, unknown fails per `RBAC_GUIDE`)
- Hit a KPI route (e.g. `/api/jira/kpi?teamId=ndb`) to confirm `kpiConfig` still loads

**Live config proof — edit a test team in the UI → reload 3 pages that read team config → change visible:**

```bash
# In browser:
# 1. Admin → edit a test team (e.g. add a dummy entry to suggestedComponents or change team display name) → Save
# 2. Reload 3 pages that read teamBoardConfig — e.g.:
#    - Team Overall Report (team picker should reflect the change)
#    - Sprint Performance (team filter should reflect the change)
#    - Admin → Teams list (should show the edited value)
# 3. Confirm the change is visible on all 3 pages
# 4. Revert the test edit → Save → reload again to confirm revert is visible
```

If any page shows stale/missing teams or empty configs, check `TEAM_BOARD_CONFIG_PATH` in `.env` and that the external file is readable by the `pm2` user (`ls -l /opt/ndb-delivery-ops-config/`).

Confirm future deploys are safe: external files are outside `SERVER_PATH` so `rsync` will not touch them.

---

## 5b. Post-migration checklist — existing-key changes dropped by server-wins (f30fe57..HEAD)

`scripts/migrate-team-config.js` is server-wins: it only adds keys missing on the server, never overwrites an existing key. Any repo-side edit to a key that already existed in the server's `teamBoardConfig.json` at `f30fe57` will be **dropped**. The dry-run now prints these as `WARN` lines — apply them manually via Admin UI after migration.

`git diff f30fe57..HEAD -- apps/delivery-ops/server/config/teamBoardConfig.json` (per-team, only keys that already existed):

| team | key | old → new | action |
|------|-----|-----------|--------|
| ndb | companionDisciplines | 5 entries → 6 entries (added `OSS` `OSS / Third-party` `GA`) | set via Admin UI: `ndb companionDisciplines = [...existing 5, {"projectKey":"OSS","label":"OSS / Third-party","hardGate":"GA"}]` |
| _top | _description | unicode dash normalisation (`—`, `…`) | no action (cosmetic) |

All other per-team changes in `f30fe57..HEAD` are **new keys** (`releaseProjects`, `gapProjectPrefixes`, `suggestedComponents`, `dedicatedComponents` for `ndb`, `prism-infra`, `ncn`, `cerebro-dr`) — those **will be added** by the migration (no manual step).

Verify after migration:

```bash
# On prod, after --apply, dry-run should WARN about the dropped key if server still at f30fe57:
node /tmp/migrate-team-config.js --repo /tmp/repo-teamBoardConfig.json --server /opt/ndb-delivery-ops-config/teamBoardConfig.json
# expect: WARN: team "ndb" key "companionDisciplines" changed ... will be DROPPED

# After manual Admin UI edit (add OSS), re-run dry-run — WARN should disappear.
```

---

## 5c. SEC-1 — default-deny for email send + AI (per-team allowlists)

**What changed:** All email-send surfaces (`/api/email/send`, `/send-release-versions`, `/send-dense-release-versions`, `/send-sos`, `/send-generic-reminder`, `/schedules POST/PUT/DELETE`) and all AI surfaces (`/api/ai/*`, `/api/ai/chat`, `crystal-ball`) now require **isAdmin OR per-team allowlist**. Preview (`previewOnly` / `POST /api/email/preview`) stays open. `RELEASE_VERSIONS_EMAIL_ACCESS` env is ignored — missing → deny. Per-team lists are `teams[].emailSenders` and `teams[].aiUsers` in `teamBoardConfig.json`; empty list → admins only. Client buttons hide unless server grants `email_send_release` / `crystal_ball_access` / `kpi_manage` (no longer default-open).

**Migration seed:** On first deploy of SEC-1, each team's `emailSenders` is seeded from the legacy `allowedUsers.json:releaseVersionsEmailSenders` (`namratha.singh`, `sneha.kulkarni`). `aiUsers` starts empty (admins only). Verify after `--apply`:

```bash
node -e "const c=require('/opt/ndb-delivery-ops-config/teamBoardConfig.json'); for(const t of c.teams) console.log(t.id, 'emailSenders', t.emailSenders, 'aiUsers', t.aiUsers)"
# expect: ndb, prism-infra, ncn, cerebro-dr each have emailSenders 2 entries (namratha.singh, sneha.kulkarni) and aiUsers []
```

If a team was created after migration, its lists start empty → admins only until an admin adds users.

**Post-migration Admin UI:** `Admin → Teams → Edit team → Access — Email Senders & AI Users` — add usernames (handles without `@nutanix.com`) and Save. Changes are per-team, persisted via `teamAdminService` to `teamBoardConfig.json` (honours `TEAM_BOARD_CONFIG_PATH`). Verify:

```bash
# Non-admin (not in list) must get 403 on send; admin preview must succeed:
curl -s -H "X-Username: bharath" -H "Authorization: Bearer $JIRA_TOKEN" -H "Content-Type: application/json" \
  -d '{"previewOnly":false,"subject":"test","htmlBody":"<p>hi</p>","releases":["NDB-1.0"],"tableHTML":"<table></table>"}' \
  http://localhost:8001/api/email/send-sos | grep -q 403 && echo "403 OK for non-sender" || echo "FAIL: non-sender should be 403"
# Admin preview (should be 200 with preview html):
curl -s -H "X-Username: namratha.singh" -H "Authorization: Bearer $JIRA_TOKEN" -d '{"previewOnly":true,"subject":"t","htmlBody":"<p>hi</p>","releases":["NDB-1.0"]}' http://localhost:8001/api/email/send-sos | grep -q preview && echo "preview OK for admin"
```

In the UI: log in as non-admin (e.g. `bharath`) → Release Versions / SoS send buttons hidden, direct `POST /api/email/send` returns `403 {error: "You are not authorized..."}`; log in as `namratha.singh` (admin) → buttons visible, preview returns HTML.

**Rate limit:** AI endpoints share `aiLimiter` 20 req / 15 min per user|IP (prod) vs 100 dev, via `security.js`. Clients seeing `429 {success:false,error:"Too many requests"}` should wait.

---

## 6. Rollback

If anything is wrong after deploy/restart, rollback **code and env together** (they must stay in sync):

```bash
# On prod:
# 1. Restore code from the deploy backup (created by deploy-to-production.sh):
ls -lt /var/www/html/ndb-delivery-ops_backups/
# The prior backup dir is the one before the latest:
# e.g. /var/www/html/ndb-delivery-ops_backups/backup_2026-12-18T00-00-00-000Z
# Redeploy that archive (or rsync it back to SERVER_PATH per deploy script's rollback notes)

# 2. Remove the 3 env lines added in step 4a (must be done together with code rollback):
ssh $PRODUCTION_SERVER
sed -i.bak '/TEAM_BOARD_CONFIG_PATH/d; /KPI_CONFIG_PATH/d; /ALLOWED_USERS_PATH/d; /RELEASE_VERSIONS/d; /DEPENDENCY_VIEW/d; /SCHEDULES_CONFIG/d; /TEAM_ORG_CONFIG/d; /JIRA_FIELDS_HISTORY/d; /QUALITY_LOOP_DB/d' /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/.env
grep -E "TEAM_BOARD_CONFIG_PATH|KPI_CONFIG_PATH|ALLOWED_USERS_PATH" /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/.env || echo "env lines removed OK"

# 3. If external files were corrupted, restore their backups (co-located with target):
ls -lt /opt/ndb-delivery-ops-config/*.backup_*
cp -a /opt/ndb-delivery-ops-config/teamBoardConfig.json.backup_2026-12-18T00-00-00-000Z \
      /opt/ndb-delivery-ops-config/teamBoardConfig.json

pm2 restart delivery-ops
pm2 logs delivery-ops --lines 50
```

Code rollback alone without removing env lines (or vice versa) would leave old code reading external paths it does not fully honour — always do both together.

---

## Checklist

- [ ] 0 — `token-diet-step3` merged to `main` + local smoke test of main pages passed
- [ ] 1 — `/opt/ndb-delivery-ops-config/` created outside `SERVER_PATH`; 3 files seeded and JSON-validated; dry-run + `--apply` done (backups verified)
- [ ] 2 — Admin edits frozen
- [ ] 3 — Re-seed + re-apply done just before deploy
- [ ] 4 — `server/.env` has `TEAM_BOARD_CONFIG_PATH`, `KPI_CONFIG_PATH`, `ALLOWED_USERS_PATH` pointing outside; deploy run from laptop with updated script
- [ ] 5 — `pm2 restart` + health + Admin page + KPI route + live edit test (edit test team → 3 pages show change → revert) verified; future-deploy safety confirmed
- [ ] 6 — Rollback path known (code backup + remove env lines together; `.backup_*` next to target)
