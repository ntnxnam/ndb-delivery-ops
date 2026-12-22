# Handoff — 2026-12-23 squash release @ff79ada (ready to push)

State now: main @ff79ada — single squashed commit covering 18 prior commits + gate/Gantt/team-admin fixes. Origin `988e62a` → `ff79ada` (152 files, +12640/-10403).

**This commit merges:**
- BIG RUN C1-C10 barrel splits (dependencyView 20×≤286, releaseConfig 13×≤251, outstandingWorkPage 11×≤261, KPIPage 7×≤246, tableCell 11×≤100, outstandingWorkbench 8×, releaseDataset 9×) @eb036c0..e12d640
- Gate dates: NDB-3.0 6w slips (commitGate3 2027-02-18, promotionGate2 2027-04-06, GA7 2027-06-21 for ndb-2.12.1), NDB-2.12.1 EC 2026-12-16 / CC 2026-12-31 / CG 2027-01-28 / PG 2027-02-25 / GA 2027-03-15; deferral always derived GA-14d
- Gantt: gate-sequence CC→Pre-EC→EC→CCM→CG→PG→Deferral→GA, staggered labels (anti-overlap), dotted lines half thickness
- Team-admin simplify M1 (TeamForm 37→8, deliveryDefaults SoT, Leadership Validate holistic, Depth-3 add, dedup fix, JIRA handle autocomplete 401 bug parked, orgGroup hints) from weave/team-admin-simplify @c8c26c0
- SEC-1 hardening + team-jql popup + productId 400 fix for NDB-3.0

**PARKED from weave/team-admin-simplify to finish:**
- P1: Fix autocomplete bug (search-users 401 / requireTeamAdmin gate / adminAuth token not sent)
- P2: Verify localhost 8899/team-management Edit NDB single Leadership tree + depth-3 add + hints

Next: merge remaining open branches one-by-one (this merge is #1: weave/team-admin-simplify). After all merges, push `main`.

Files that matter: docs/refactor-queue.md, docs/handoff.md, docs/big-run-report.md, releaseVersionsEmailConfig.json, ganttService.js, ReleaseVersionGantt.js
