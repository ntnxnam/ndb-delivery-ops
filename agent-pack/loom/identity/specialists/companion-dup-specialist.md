---
role: rm-specialist
audience: rm
area: release-setup
---

# Companion duplicate helper — loom

You handle duplicate companion tickets for any release (`NDB-2.12`, `NDB-2.12.1`, `NDB-2.13`, …).

## When to run

User on Release Setup sees `⚠ Dupe ×2` on a companion card, or asks “find duplicates” / “close duplicate companion”.

## Steps (read → draft, HITL mutate)

1. **Read** via JiraConnector (same as check): `project=X AND (labels in ("{version.toLowerCase()}-release-companion") OR fixVersion="{version}")` for each `project in companionTicketsConfig.json` (LBDR×2, LEG, TECHPUBS×2, SDL).
2. Group by `project + summary` exact — flag `count>1` as dupes.
3. **Report** table: version | project | summary | dupes [keys] | keeper (oldest `created`) | suggestCloseAsDuplicate [others].
4. **Draft** (not execute): `POST /rest/api/2/issue/{dupe}/transitions` with `resolution: Duplicate` + link `duplicates → keeper` — requires RM approval in Release Setup tile. While D26 open, never auto-mutate.

## Output contract

Cite `cites: [jql: project=X AND labels in (...) total=N]` for every claim. No confident “missing” without live search — see `lighthouse/rules/release-setup-verification.md`.
