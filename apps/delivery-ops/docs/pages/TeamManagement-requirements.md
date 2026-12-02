# Team Management — Requirements

**Route**: `/team-management` (`/admin` redirects here)
**Component**: `AdminPanel` with `OrgView` and `TeamForm`
**Permission**: view — any authenticated user; edit — super admin or product admin (`productAdminUsers[teamId]`)
**Audience**: `tpm` (admin config) with a read-only `director`/`vp`-style org view via the role lens

---

## Purpose

The Team Management page has two modes: a read-only org view that answers "who owns what" and a team editor for admins. The org view shows charters, directors and team contacts per product. The team editor uses a guided flow with automatic filter correction so admins no longer hand-debug JQL.

---

## Audiences

| Audience | Need |
|----------|------|
| TPM / RM | Configure team scope, sprint calendar, contacts |
| Director / SVP | See org chart: charters, teams and contacts |
| Viewer | Read-only org and team list |

---

## User Stories

| ID | Story |
|----|-------|
| TM-01 | As an admin, I can add or edit a team by typing name and base filter; the filter is auto-corrected if it uses Primary Component values that don't exist. |
| TM-02 | As an admin, I see a plain-language notice when the filter is rewritten and can view the original. |
| TM-03 | As any user, I can view the org chart grouped by charter with team contacts. |
| TM-04 | As an admin, I can mark a link as dotted and optionally include its teams in a rollup JQL. |
| TM-05 | As a product admin, I can edit only my own product's teams. |
| TM-06 | As a super admin, I can appoint product admins per team. |

---

## UI Behaviour

- Tabs: **Org** (default, all users) and **Teams** (admin-only, hidden for viewers).
- Org tab: one column per charter; team chips with contacts; dotted links shown dashed.
- Filter notice: single line under base filter input with "Original" toggle.
- Product admins box (super admin only): comma-separated usernames per team.

---

## Permissions

| Role | Capability |
|------|------------|
| Super admin | Edit all teams, org data, appoint product admins |
| Product admin (`productAdminUsers[teamId]`) | Edit own product's teams and org |
| Viewer | Read-only org and team list |

---

## Edge Cases

| Case | Behaviour |
|------|-----------|
| Saved filter reference with invalid Primary Component | Warn-only, do not rewrite |
| Clause with `!=` / `not in` containing invalid name | Mark unrewritable, do not rewrite |
| Solid link cycle | Reject with 400 Cycle in solid links |
| includeInRollup without dotted | Reject with 400 |
| Product with no SVP | Empty state message |
| Same team via solid + dotted | Dedupe — appears once |

---

## Acceptance Criteria

- [ ] A team with invalid Primary Component saves with rewritten `component in (...)` and both base filter + sprint scope tests pass.
- [ ] Saved-filter case shows notice and is not modified.
- [ ] Solid cycle is rejected; dotted not included unless includeInRollup.
- [ ] Three roles behave as specified.
- [ ] Org tab answers "who owns team X" within 10 seconds.
