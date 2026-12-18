# Runbook — Team Config Migration to External Paths

**Purpose:** Move the 3 runtime config files out of the deploy folder so future `deploy-to-production.sh` runs never overwrite prod edits. Current server path is `SERVER_PATH=/var/www/html/ndb-delivery-ops` (default in `apps/delivery-ops/scripts/deploy-to-production.sh`). External path is a sibling directory **outside** that folder.

**Files:** `teamBoardConfig.json`, `kpiConfig.json`, `allowedUsers.json` — all under `apps/delivery-ops/server/config/` in the repo.

**Prereqs:** SSH access to prod (`santhosh.s@santhosh-s-1.umsvm.nutanix.com` or your `PRODUCTION_SERVER`), repo checked out on prod or ability to `scp` the repo file, `node` on prod (already installed for delivery-ops).

> **NEVER** run deploy scripts, `scp` from local, or `ssh` during token-diet tasks — this runbook is for Namratha (prod owner) only. Token-diet branch `token-diet-step3` must NOT be deployed until this runbook is done.

---

## 1. Create external config directory (outside deploy folder)

On the **prod server**:

```bash
ssh $PRODUCTION_SERVER   # e.g. santhosh.s@santhosh-s-1.umsvm.nutanix.com
echo $SERVER_PATH        # should be /var/www/html/ndb-delivery-ops if default

# External dir — sibling of SERVER_PATH, NOT inside it:
sudo mkdir -p /opt/ndb-delivery-ops-config
sudo chown $(whoami) /opt/ndb-delivery-ops-config
ls -ld /opt/ndb-delivery-ops-config /var/www/html/ndb-delivery-ops
```

> Alt: if `/opt` is not writable, use `${SERVER_PATH}_config` → `/var/www/html/ndb-delivery-ops-config` (also outside deploy folder). Pick one and use it consistently below.

---

## 2. Seed external directory from current server files (authoritative)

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

---

## 3. Point the app at the external files via `server/.env`

Edit the **server’s** `.env` (not repo `.env.example`):

```bash
cat /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/.env
# Add or update these 3 lines (values must match the external dir from step 1):
```

Add to `/var/www/html/ndb-delivery-ops/apps/delivery-ops/server/.env`:

```
TEAM_BOARD_CONFIG_PATH=/opt/ndb-delivery-ops-config/teamBoardConfig.json
KPI_CONFIG_PATH=/opt/ndb-delivery-ops-config/kpiConfig.json
ALLOWED_USERS_PATH=/opt/ndb-delivery-ops-config/allowedUsers.json
```

> `TEAM_BOARD_CONFIG_PATH` already existed and is honoured via `server/utils/teamConfig.js`. `KPI_CONFIG_PATH` was already env-aware there; `ALLOWED_USERS_PATH` now also honoured (with fallback to `ALLOWED_USERS_CONFIG_PATH` for backwards compat). Local dev keeps default `apps/delivery-ops/server/config/*.json` when env is unset.

Verify `.env` has no duplicates:

```bash
grep -E "TEAM_BOARD_CONFIG_PATH|KPI_CONFIG_PATH|ALLOWED_USERS_PATH" /var/www/html/ndb-delivery-ops/apps/delivery-ops/server/.env
```

---

## 4. Get the repo file onto the server (for merge)

You need the repo’s `teamBoardConfig.json` (contains the per-product keys: `releaseProjects`, `gapProjectPrefixes`, `suggestedComponents`, `dedicatedComponents`) on the server to merge. Options:

**A) If repo is already on server** (deployed copy):

```bash
REPO_FILE=/var/www/html/ndb-delivery-ops/apps/delivery-ops/server/config/teamBoardConfig.json.repo
# But that path is now stale if external config is in use — instead fetch from git:
cd /tmp && git clone <repo-url> ndb-delivery-ops --branch token-diet-step3 --depth 1
REPO_FILE=/tmp/ndb-delivery-ops/apps/delivery-ops/server/config/teamBoardConfig.json
```

**B) From your Mac** (scp one file):

```bash
# On Mac:
scp apps/delivery-ops/server/config/teamBoardConfig.json $PRODUCTION_SERVER:/tmp/repo-teamBoardConfig.json
scp apps/delivery-ops/server/config/kpiConfig.json $PRODUCTION_SERVER:/tmp/repo-kpiConfig.json
scp apps/delivery-ops/server/config/allowedUsers.json $PRODUCTION_SERVER:/tmp/repo-allowedUsers.json
scp scripts/migrate-team-config.js $PRODUCTION_SERVER:/tmp/migrate-team-config.js
# On server, REPO_FILE=/tmp/repo-teamBoardConfig.json etc.
```

Use whatever matches your access; the merge script works with any two paths.

---

## 5. Dry-run the merge (no writes)

On prod (where `migrate-team-config.js` lives — copy it there if needed):

```bash
# teamBoardConfig — per-team merge, server wins, repo fills missing keys:
node /var/www/html/ndb-delivery-ops/scripts/migrate-team-config.js \
  --repo /tmp/ndb-delivery-ops/apps/delivery-ops/server/config/teamBoardConfig.json \
  --server /opt/ndb-delivery-ops-config/teamBoardConfig.json

# Expected: lists each team (ndb, prism-infra, ncn, cerebro-dr),
# shows keys only in repo that will be added (e.g. releaseProjects etc.)
# Summary: N missing key(s), M new team(s).

# kpiConfig — server wins entirely:
node /var/www/html/ndb-delivery-ops/scripts/migrate-team-config.js \
  --repo /tmp/ndb-delivery-ops/apps/delivery-ops/server/config/kpiConfig.json \
  --server /opt/ndb-delivery-ops-config/kpiConfig.json

# allowedUsers — server wins entirely:
node /var/www/html/ndb-delivery-ops/scripts/migrate-team-config.js \
  --repo /tmp/ndb-delivery-ops/apps/delivery-ops/server/config/allowedUsers.json \
  --server /opt/ndb-delivery-ops-config/allowedUsers.json
```

**All 3 should report dry-run only.** If `teamBoardConfig` shows missing keys, those are the per-product fields that will be backfilled. `kpiConfig`/`allowedUsers` should say server wins — no merge.

---

## 6. Apply (with backup)

Only after dry-run looks correct:

```bash
node /var/www/html/ndb-delivery-ops/scripts/migrate-team-config.js \
  --repo /tmp/ndb-delivery-ops/apps/delivery-ops/server/config/teamBoardConfig.json \
  --server /opt/ndb-delivery-ops-config/teamBoardConfig.json --apply

# Check backup was created next to the server file:
ls -lh /opt/ndb-delivery-ops-config/teamBoardConfig.json.backup_*

node /var/www/html/ndb-delivery-ops/scripts/migrate-team-config.js \
  --repo /tmp/ndb-delivery-ops/apps/delivery-ops/server/config/kpiConfig.json \
  --server /opt/ndb-delivery-ops-config/kpiConfig.json --apply

node /var/www/html/ndb-delivery-ops/scripts/migrate-team-config.js \
  --repo /tmp/ndb-delivery-ops/apps/delivery-ops/server/config/allowedUsers.json \
  --server /opt/ndb-delivery-ops-config/allowedUsers.json --apply

# Verify external files still valid JSON:
node -e "for(const f of ['teamBoardConfig','kpiConfig','allowedUsers']) console.log(f, JSON.parse(require('fs').readFileSync('/opt/ndb-delivery-ops-config/'+f+'.json','utf8')).teams ? 'teams OK' : 'keys OK')"
```

`--apply` backs up the existing **target** (default = `--server`) to `*.backup_<ISO-timestamp>` before writing. For `teamBoardConfig`, server values win; only keys missing on server are added. For `kpiConfig`/`allowedUsers`, server wins entirely — file is kept as-is unless missing.

---

## 7. Restart and verify

```bash
pm2 restart delivery-ops
pm2 logs delivery-ops --lines 50   # watch for "teamBoardConfig load failed" — should be none
sleep 5 && curl -s http://localhost:8001/api/health | head

# In browser (or via curl with auth):
# - Open Admin page → Teams list should show all teams, per-team fields present (releaseProjects, gapProjectPrefixes, etc.)
# - Verify a protected route still respects allowedUsers (login with a known allowed user succeeds, unknown fails per RBAC_GUIDE)
# - Hit a KPI route (e.g. /api/jira/kpi?teamId=ndb) to confirm kpiConfig still loads
```

If Admin page shows missing teams or empty configs, check `TEAM_BOARD_CONFIG_PATH` in `.env` and that the external file is readable by the `pm2` user (`ls -l /opt/ndb-delivery-ops-config/`).

---

## 8. Confirm future deploys are safe

Both deploy scripts now **exclude** the 3 config files from the zip and from `rsync`, and **back up** the server’s copies (plus `server/.env`) to `${SERVER_PATH}_backups/backup_<timestamp>/` before syncing — same as `.env` already was:

- `apps/delivery-ops/scripts/deploy-to-production.sh` — `zip -x` + `rsync --exclude` for all 3 + `cp -a` backup
- `apps/delivery-ops/scripts/lib/deploy.sh` — same (handles both `apps/delivery-ops/server/...` and `server/...` layouts)

Next deploy will preserve `/opt/...` files (they’re outside `SERVER_PATH`) and also not overwrite the old in-tree copies if they still exist.

---

## 9. Rollback

If anything is wrong after `--apply` or after restart:

```bash
# List backups (timestamped, co-located with the target):
ls -lt /opt/ndb-delivery-ops-config/*.backup_*

# Restore a specific backup (example):
cp -a /opt/ndb-delivery-ops-config/teamBoardConfig.json.backup_2026-12-18T00-00-00-000Z \
      /opt/ndb-delivery-ops-config/teamBoardConfig.json

pm2 restart delivery-ops
pm2 logs delivery-ops --lines 50
```

For code deploys, rollback is `ls -lt /var/www/html/ndb-delivery-ops_backups/` and redeploy the prior archive — `.env` and the 3 config backups are there too.

---

## Checklist

- [ ] `/opt/ndb-delivery-ops-config/` created outside `SERVER_PATH`
- [ ] 3 files copied from server to external dir and JSON-validated
- [ ] `server/.env` has `TEAM_BOARD_CONFIG_PATH`, `KPI_CONFIG_PATH`, `ALLOWED_USERS_PATH` pointing outside
- [ ] Dry-run for all 3 types reviewed
- [ ] `--apply` run, backups verified
- [ ] `pm2 restart` + health + Admin page + KPI route verified
- [ ] Next deploy will not overwrite (excludes + backup confirmed)
- [ ] Rollback path known (`.backup_*` next to target)
