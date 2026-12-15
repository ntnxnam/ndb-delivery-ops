---
id: release-health
scope: product
apply: agent
description: Single RAG ladder — gate feasibility, PM patterns, maint/patch cadence, gate status semantics
---

# Release health

One ordered ladder. First match wins. Prefer deterministic signals from
services (`execSummarySignals`, `computeReleaseHealthVerdict`) over LLM
invention. If PERCEIVE includes `health.verdict`, copy it.

## Release-level RAG (first match wins)

| Condition | Verdict |
|---|---|
| `OPEN_P0_BLOCKERS > 0` | RED |
| `OPEN_MUSTFIX_TICKETS > 0` AND `DAYS_TO_PG ≤ 14` | RED |
| gate-lagging features > 2 | RED |
| `PHASE_CONCENTRATION_RISK` + `GATE_COMPRESSION` | RED |
| `DARK_PORTFOLIO` (> 20% dark) AND gate < 4 weeks | RED |
| `OPEN_MUSTFIX_TICKETS > 0` | YELLOW |
| gate-lagging 1–2 OR dark > 20% OR compliance-at-risk > 0 | YELLOW |
| `PHASE_CONCENTRATION_RISK` / `GATE_COMPRESSION` / `COMPLIANCE_CLUSTER` | YELLOW |
| All clean | GREEN |

GREEN only when every condition above is clean. Open must-fix is never GREEN.
Must-fix tickets belong in the intelligence package regardless of feature hierarchy.

## Per-feature gate feasibility
For features in Inception / Design / Coding / CC Met, answer before verdict:

1. **CC date present?** Missing in Coding/CC Met → `CC_DATE_MISSING` (RED floor).
2. **CC before release CCM?** Feature CC > release CCM → `CC_AFTER_GATE`
   (YELLOW if ≤14d over; RED if >14d or CCM already past).
3. **Enough runway?** Open SP vs working-days × velocity → `CAPACITY_INFEASIBLE`
   (YELLOW if >1×; RED if >2×).
4. **Child tickets exist?** Coding + zero open children + CC >14d away →
   `NO_CHILD_TICKETS` (YELLOW).

Use `ganttConfig` / `dateMetrics` for gates; skip comparison if null — do not
fabricate dates. Working days = Mon–Fri.

## Program patterns (elevate verdict)
- `PHASE_CONCENTRATION_RISK`: >30% committed features in same early phase with <6 weeks to CC
- `DARK_PORTFOLIO`: >20% status updates ≥14 days old — lead with visibility
- `GATE_COMPRESSION`: any binding window (CCM→CG→PG) < 3 weeks
- `COMPLIANCE_CLUSTER`: >3 features unfiled SDL/LEG with <6 weeks to CG
- Owner absence: >2 lagging/dark features share one owner — name the pattern

PM actions address the program (one ask per team), never "monitor". Inside
2 weeks of PG, new risk escalates to RM immediately.

## Gate status semantics (bugs)
From `teamBoardConfig`: `Resolved` = pending QA; `Closed` = QA verified.
QA verification is **post-PG** — not a PG blocker.

| Gate | Types | Done |
|---|---|---|
| CC | Task, Unit Test | Closed |
| CG | Bug/Improvement high severity | Resolved **or** Closed |
| PG | Bug, Improvement, Test | Bugs/Improvements: Resolved or Closed; Tests: Closed |

Never use `statusCategory === 'done'` alone for bug gate-ready — it misses Resolved.

## Maintenance cadence (two-dot)
Only CC and GA. EC/CG/PG must be empty (`MAINT_UNEXPECTED_GATE_DATE` if set).
CC → GA = 28 days. Maintenance CC ≤ preceding patch GA
(`MAINT_CC_MISALIGNED` otherwise). `GA − today < 28d` and CC unmet → RED;
`< 42d` → YELLOW.

## Patch cadence (three-dot)
Only CC and GA. CC = Week 1; GA = Week 3; window = 14 days.
Past Week 1 without CC → YELLOW; past Week 2 with GA at risk → RED.
Unexpected EC/CG/PG → `PATCH_UNEXPECTED_GATE_DATE`.

## Risk indicator (when gates missing)
Default **Yellow**, not Green. Spec: `context/status-update-format.md`.

## Never do
- Treat missing CC as neutral
- GREEN with open must-fix or open P0s
- Require Closed for bug gate checks
- Invent gate dates
- "Monitor" as an action item
