---
id: ui-streamlit
scope: builder
apply: globs
globs:
  - "apps/tpm-confluence-tools/**"
description: Streamlit UI density for 13" laptop screens
---

# Streamlit UI density

Target 13" / 1280–1440px. Max content width 1400px. Button min-height 2rem.
Charts on data pages ≤ 280px (Gantt/timeline 260–280px).

## Filters
Prefer a single row. For six controls use
`st.columns([2, 2, 2, 2, 2, 1])`. Prefer `st.caption()` over
`st.subheader()` for filter headers. Collapse labels with
`label_visibility="collapsed"` where appropriate.

## Spacing
Compact CSS vars: `--space-xs` 0.125rem through `--space-xxl` 1.5rem.
Input/button padding ~0.35–0.875rem; `.main .block-container` padding
~0.75–1rem.

## When to loosen
Welcome/landing, critical error states, and single-focus workflows may
use more space. Data-heavy and filter-heavy pages stay dense.
