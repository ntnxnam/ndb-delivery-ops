# Release payload — five components

Every release analysis covers these five logical components. Prefer the
builders in `shared/src/services/payloadJqlService.ts` (and related) over
hand-rolled strings. Any change to emitted JQL needs approval under
`rules/builder/jql-change-approval.md`.

1. **Top-level projects** — Feature / Initiative / Epic / X-FEAT / Capability
   tagged to the release, excluding Cancelled/Backlog.
2. **Portfolio children** — `portfolioChildrenOf` the top-level set.
3. **Epic children** — `issuesInEpics` of epics under portfolio children.
4. **Standalone epics** — Epic + fixVersion + empty Parent Link.
5. **Direct release tickets** — non-hierarchy types tagged via fixVersion /
   was / affectedVersion, with empty Epic link.

## Fetch vs filter scope

"Fetch the full dataset, filter in the UI" applies to the **dataset-sync
pipeline** only. Runtime pages and agent queries may use scoped JQL
(including required exclusions such as long-term-funded labels). Do not
weaken those exclusions without approval.

## Click-through
Every displayed count must be verifiable. When an in-app drill exists,
count → panel and a separate control opens JIRA (see `rules/builder/ui.md`).
