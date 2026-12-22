# Handoff — 2026-12-22 team-admin-simplify milestone (PARKED: autocomplete bug)

State now: worktree `weave/team-admin-simplify` @ `c8c26c0` (7 commits ahead of main `e12d640`). No push to prod yet — local `ndb-delivery-ops` synced via rsync for localhost only, `8001` PID 38384 ok, `8899` hot-reload.

**Milestone — Team Admin Simplify M1 (local):**
- 37→8 TeamForm: 5 core rows (Name/Code, Project Shared vs Custom + ERA,NDBECO, Components, Board+S1 warn-not-block, Release Primary) + Leadership single table + Sub-teams SWE/TL/QA + Advanced collapsed — `42a0938`
- deliveryDefaults.json SoT (companions 6+7+10, capacity gates 4/tshirt 7/roles 2/fy8/reserve20) + teamConfig loadDeliveryDefaults + teamAdminService normalizeSubTeams + capacityStore deriveRoster — `42a0938`
- Leadership Validate holistic: path-key, aggregated badge, auto-blur 600ms, 401→Login again, a11y — `5b79806`
- Depth 3 Add under Naveen: nested Add report at any level — `2fd6a06`
- Duplicate fix: AdminPanel Edit now single LeadershipTree (removed second TeamOrg tree below Save changes + deduped OrgView) — `2085902` — screenshots Edit NDB duplicate gone
- JIRA handle autocomplete: GET+POST /api/admin/search-users → GET /rest/api/2/user/search, dropdown 8, keyboard, auto-fill displayName — `486b8ab` — **BUG: not working locally** (search-users returns 401/No matches, likely requireTeamAdmin gate + adminAuth token not sent / import path; needs triage)
- OrgGroup required clarify: path-aware error + client hint Name looks like group? + swap hint for Team-AdilGul-Rather-Org — `c8c26c0`

Checks: `check:hardcoding PASS` (190 allowlisted, deliveryDefaults excluded), `check:no-localhost PASS` after copy, `check:compile` server canary PASS (tsc missing pre-existing). JQL unchanged (buildBaseJqlFromTeam untouched).

**Local main (NDB-Ops-Tools/ndb-delivery-ops) — NOT pushed:** rsync’d TeamForm/LeadershipTree/LeaderNodeForm/JiraHandleAutocomplete/PersonCard + server deliveryDefaults/teamConfig/teamAdminService/capacityStore/admin.js + check-hardcoding exclude; `git status` shows M + ?? deliveryDefaults/JiraHandleAutocomplete; no `git push` done per request. Restarted 8001 via `nohup node apps/delivery-ops/server/index.js` — health ok 2026-12-22T13:34:38Z.

**PARKED — to resume:**
- P1: Fix autocomplete bug — verify adminAuth token sent (localStorage jiraToken), requireTeamAdmin vs requireSuperAdmin for search-users, network 401 triage, add error in dropdown (Login again / No permission), ensure ≥1 char debounce works; repro: type “ramesh” in Leadership JIRA handle → should list Ramesh Velureunni.
- P2: Verify localhost checkpoint 8899/team-management Edit NDB: one Leadership tree only, Depth 3 Add under Naveen creates grandchild, orgGroup hint shows for empty/Adil swap, Advanced collapsed, companions Standard chips.
- P3: Merge weave/team-admin-simplify → main when P1/P2 pass; then push tag.

Next: fix P1, test P2, then `git tag team-admin-simplify-m1 && git push origin weave/team-admin-simplify --tags`.

Files that matter: `apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js`, `LeadershipTree.js`, `LeaderNodeForm.js`, `JiraHandleAutocomplete.js`, `AdminPanel.js`, `TeamOrg/PersonCard.js`, `server/routes/admin.js`, `server/utils/leadershipTree.js`, `server/utils/teamConfig.js`, `server/config/deliveryDefaults.json`, `docs/plans/weave-team-admin-simplify-2026-12-22.md`, `agent-pack/loom/identity/specialists/team-simplify-agent.md`
