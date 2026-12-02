# My Work Dashboard — Requirements

**Route:** `/my-work` (open to all authenticated users, `TAB_PERMISSIONS['/my-work']=[]`)
**Audience:** portfolio_mgr default; persons Ashish/Bharat/Shyam are examples only.

## Goal
Any logged-in user sees all unfinished work (`statusCategory != Done`) — role cards, then every team KPI in setup order, then 3 release buckets. Every count opens in-app DrillModal; separate "Open in JIRA" opens exact JQL.

## Leadership tree (Phase 1)
Admin defines `teams[].leadership { depth:1-3, root:{displayName, handle, orgGroup, responsibility, children[]}}` in Team Setup. Validated via `POST /api/admin/validate-leader`. Not used in team JQL.

## Role resolution
Tree-first → orgDirectory fallback (DirectReports → Manager, Org ≤70% → Leader) → IC. Header chip shows source.

## 8 pills (role-aware)
IC sees MINE only (Assignee, Reporter, QA, All my roles); Manager/Leader/Org-Leader see MY PEOPLE (My org, Dept, Components…) — membersOf sorted A→Z. JQL = `(team.baseFilter) AND (identity) AND statusCategory != Done ORDER BY updated DESC` for pills/status/KPI. Release buckets are cross-project: `((buildReleasePayloadJql(R1)) OR …) AND (identity) AND statusCategory != Done` (team baseFilter NOT anded per D36).

## Cards + By KPI + Current releases
Status cards (Open, In Progress, TBV, Overdue/Past due+Gate missed, Stale 14d), direct assignment warning for leaders; empty state role-aware ("not applicable for IC" vs "No open items"). By KPI: all kpiConfig team+standard sorted by order, IC sees top non-zero + Show all expando (zeros collapsed for scan), Manager+ sees zeros dimmed. Buckets Major/Minor/Maintenance/Patch from getActiveReleases+classifyRelease (3 buckets, <8s).

## Gates
Live searchCount == JIRA click-through, TBV (Resolved) not in Done verified, bucket <8s, compile/api-data/docs-verify PASS.
