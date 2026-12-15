---
id: ui
scope: builder
apply: globs
globs:
  - "**/client/src/**"
description: Visual storyteller UI, count vs JIRA proof clicks, density, no triple-RAG colouring
---

# UI

## Visual storyteller
Lead with the human question in plain language. Raw dumps only when asked
(JSON/CSV/debug). Prefer one primary visual; tables are drill-in. Plain
English labels. Ask: *Could a TPM skim this in 10 seconds and know the next action?*

## Count vs JIRA proof (dual click)
When a metric has an in-app drill **and** a JQL proof link:

| Control | Action |
|---|---|
| Count / number | Open the in-app drill / side panel |
| Open in JIRA ↗ | Open the exact JQL in JIRA (new tab) |

Never make both controls go external. When there is no in-app sample, the
count alone may be the JIRA link — do not also show a redundant "Open in
JIRA" on the same tile. Drawer headers keep a proof link even if the tile
already has one.

## Density (React)
Target 13" / 1280–1440px. Prefer single-row filters. Compact spacing.
Charts on data pages ≤ 280px. Button min-height 2rem.

## No triple RAG colouring
AI release briefing panels: neutral border (`#dee2e6`) and header
(`#f8f9fa`). The RAG badge appears **once**, inside the summary body at
`## Release Health: <VERDICT>`. Critical counts (P0s, must-fix) may use
coloured bold text in the stat line.

## Never do
- Full-viewport ticket grids as first paint
- Count and "Open in JIRA" both external
- RAG-coloured panel border + header + badge (three greens)
