# Handoff — lighthouse-capacity / feature/capacity-planning — 2026-12-21 spec done (no push)

State now: worktree ../lighthouse-capacity @e591fed (main) → branch feature/capacity-planning (from main), isolated from main's refactor queue. .gitignore += _inputs/ (git-ignored names), docs/specs/capacity-planning.md 42 lines (read-only workbook analysis, no names), docs/prompts/capacity-frontier-prompt.md detailed prompt; check:compile untouched, no code yet.
Next: Step 2 — settle 8 open questions → docs/specs/capacity-decisions.md (≤80 lines), then build behind flag in client/src/pages/capacity-planning/ + server/routes/capacity* + server/data/capacity/*.json (runtime, not repo) + Admin config if needed. Commit per step, ≤3 items/session then /handoff, never push/deploy unless user says.
Files that matter:
- docs/specs/capacity-planning.md (workbook → entities/features/overlap/data-source/pages/MVP/questions)
- docs/prompts/capacity-frontier-prompt.md (FY Aug–Jul H2 now, EC/CC/CG/PG/KTLO glossary)
- .gitignore (_inputs/) + _inputs/*.xlsx (local only, not committed)
- apps/bin-packing/js/{xlsx-parser,staff-parser,sizing,bin-packing}.js (reuse candidates)
