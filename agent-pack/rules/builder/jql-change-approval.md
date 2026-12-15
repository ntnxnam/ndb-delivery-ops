---
id: jql-change-approval
scope: builder
apply: globs
globs:
  - "**/payloadJql*"
  - "**/jiraQuery*"
  - "**/jqlTemplates*"
  - "**/velocityService*"
  - "**/landingForecast*"
  - "**/ticketFetch*"
  - "**/releaseDataset*"
  - "**/outstanding*"
  - "apps/delivery-ops/server/**"
  - "shared/src/services/**"
description: Never modify JQL strings or builders without explicit user approval
---

# JQL edits require approval

Do **not** modify any JQL string, JQL builder, or JQL-producing function
without first proposing the change and getting explicit approval.

## Counts as a change
- Adding / removing / reordering clauses
- Changing operators (`=` → `in`, `was` → `=`)
- Renaming custom field IDs in JQL
- Adding JQL functions (`portfolioChildrenOf`, `issuesInEpics`, …)
- Composing new `extras` onto an existing builder
- Inline fragments in components, hooks, or scripts

Applies to `shared/src/services/*`, `apps/delivery-ops/server/**`, and any
client JQL helpers.

## Does not count
- A brand-new unused builder, proposed in the same response
- Logging / metrics around an existing call
- Types that do not change emitted JQL
- Pure formatting (whitespace, comments)

## How to propose
1. Show current vs proposed JQL side-by-side
2. Explain each added/removed clause and why
3. State expected impact on counts (up / down / unknown)
4. Wait for approval before editing
5. After approval, show the diff and the JIRA click-through JQL

## Recovery
If a JQL was edited without approval and the user objects: offer to revert
immediately; do not chain more changes onto the unwanted edit.
