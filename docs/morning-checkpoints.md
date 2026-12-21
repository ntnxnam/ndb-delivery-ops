# Morning Checkpoints — BIG RUN (C3→C10)

## SEC-1 Hardening (before D1) — checkpoint (do at http://localhost:8899, server 8001)
1. Admin preview bypass: as namratha.singh, POST /api/email/send with previewOnly:true → 200 (preview allowed)
2. Non-admin block: Bearer bharath-token + x-username:namratha.singh (forged) + x-team-id:ndb, POST /api/email/send → 403; without Authorization → 400 JIRA user email required
3. TeamForm persists: /admin → edit NDB → Access panel emailSenders add bharath → save → refresh still there → clear → only admins can send
4. AI gated: bharath POST /api/ai/chat → 403; admin → 200; rate-limit 429 after burst
5. Forged admin route: PUT /api/admin/teams/ndb with bharath-token + x-username:namratha.singh → 403; admin-token → 200

## C-group — batch at C10 (test-at-end) — 2026-12-21 verified (check:compile PASS, no localhost pause per BIG RUN)
1. http://localhost:8899 loads, no console errors — verify DependencyViewPage, ReleaseConfigPage, ReleaseOutstandingWorkPage, KPIPage render via barrel shims
2. AI exec summary / release summary / SosTier still generate (if PAT: /api/ai/* 200)
3. check:compile PASS ✓ (190 allowlisted + 109 exempt + 212 pending, MAX 190)
4. grep require.*naiService / dependencyViewService / releaseOutstandingDeferralService still resolves (barrel re-exports) — plus DependencyViewPage/ReleaseConfigPage/KPIPage shims resolve
5. ndb-status-sender tests 7 failed suites / 49 failed tests == baseline (619 passed), shared 2/2 PASS

## S-group — after S4
1. /team-exec, /release-quality, /dependency-view, /admin each load under own folder route
2. No duplicate /pages files, only /pages/<page>/ + /shared/
3. check:compile PASS

## G-group — after G2
1. docs/guides/SETUP.md install/run/env matches DEVELOPER_GUIDE.md
2. docs/guides/USER_GUIDE.md product-agnostic, linked from AGENTS.md table
3. check:compile PASS

