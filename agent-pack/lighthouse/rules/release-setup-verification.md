---
id: release-setup-verification
scope: product
apply: agent
description: Release Setup must verify companion tickets via JIRA before claiming missing — never confidently wrong
---

# Release Setup verification — do not be confidently wrong

> Scope: `POST /api/jira/check-companion-tickets` + `checkFilterExists` + `checkVersionExists`. Prevents false “Missing” / “Already exists” claims that caused NDB-2.12.1 filter + LBDR [Security] bracket incidents (2026-12-16/17).

## Hard rule

Before stating a ticket/filter/version is **missing** or **already exists**, cite a live JIRA response:

- `GET /rest/api/2/search?jql=project=X AND labels="ndb-*.release-companion"` via `JiraConnector.searchAll` (Loom `get_release_status` pattern) **or** direct `curl -H "Authorization: Bearer $JIRA_PAT" https://jira.nutanix.com/rest/api/2/search`
- `GET /rest/api/2/project/{key}/versions` for fixVersion
- `GET /rest/api/2/filter/favourite` for filters (DC 10.x — `/filter/search` is 404)

No claim without `cites: [jql]` or `cites: [jira: /rest/api/2/search total=…]`. If JQL 400s (e.g. `summary~"[Security]"` brackets), fall back to `labels=` + `fixVersion=` and mark `confidence: low` until second query succeeds.

## Companion ticket contract (canonical)

- Desired set: `apps/delivery-ops/server/config/companionTicketsConfig.json` → `buildDesiredTickets(version)` adds `releaseCompanionLabel = version.toLowerCase() + "-release-companion"`
- Existing check (any release): single JQL `project=X AND (labels in ("{label}") OR summary~"{summary}" OR fixVersion="{version}")` with bracket-safe split; OR hits exact-matched in code
- Mismatch highlight: if `exists:true` but `fixVersions` missing `version` or `labels` missing expected → `mismatches:["fixVersion","label","summary"]` + `hasMismatches:true` → orange `#fd7e14`/`#fff8f0` + `Mismatched fields:` banner
- Dupe highlight (any release): if `exactMatches.length>1` for same `project+summary+label+fixVersion` → `hasDupes:true, dupes:[{issueKey,status,fixVersions,labels,summary,created}], keeper:oldest` → red `#dc3545`/`#fde8e8` + `⚠ Dupe ×N` badge + keeper/other list + `Action: Close {others} as Duplicate (link to {keeper}) — HITL approval required`

## Never do

- Return `MISSING` from a 404 `/filter/search` without trying `favourite`.
- Claim `LBDR-OS-OOB missing` without running `labels=ndb-2.12.1-release-companion` search via Loom/JiraConnector first.
- Invent filter names or counts — every chip count must have `cited.jql`.

## Enforcement

- Client `CreateRelease.js` cards already enforce: `t.mismatches`/`hasMismatches` → orange mismatch banner; `t.exists` only if JIRA returned key.
- Pre-check-in: `grep -r "Missing" apps/delivery-ops/client/src/components/ReleaseSetup/` must pair with `check-companion-tickets` response in `server.log`.
- Code review must run `POST /api/jira/check-companion-tickets` for touched version and paste `total=` in PR.
