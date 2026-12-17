# Loom Context — Architecture

5-layer: Connectors → Domain Models → Services → API+MCP → UI & AI Surfaces.
Fixed ports: React 8899, Express 8001. Single React runtime.
Shared kernel: `shared/` (5 connectors D3). Product packs: `agent-pack/lighthouse/` + `agent-pack/loom/`.

## Resumption — Checkpoint & Continue (R-E03)

**Checkpoint = plan + worktree.** Every weave writes `~/.opencode/plan/weave-<slug>.md` (GOAL/DONE WHEN/KPIs/files/risks + Status) and a worktree `../ndb-delivery-ops-<slug>` via `weave.mdc` Stage 0. `docs/plans/weave-<slug>.md` is the in-repo mirror for harness switches (see `weave.mdc` § Resumption).

**On pause / context exhaustion:** Commit worktree (`git add -A && git commit -m "WIP: paused at <stage>"`), append to plan `Status: paused at <stage> — resume with \`weave <slug> resume\``, reply continuation line verbatim.

**Resume:** `weave <slug> resume` (or `/weave resume <slug>`) — loom loads plan, `cd` to worktree, continues from Fix/QA as per Status. Skips Discovery. First action cites plan Status.

**Exact continuation line (user-facing):**
```
Run: /weave <slug> resume — worktree at ../ndb-delivery-ops-<slug> continues from <stage> stage.
Checkpoint: ~/.opencode/plan/weave-<slug>.md + docs/plans/weave-<slug>.md
```

**Handover durability:** Every user correction appended verbatim to `docs/handoff.md` (was `SESSION_MASTER_HANDOVER.md`) §Feedback — the only in-repo verbatim trail surviving harness switches. Next weave's Discovery reads handover + `docs/ai-audit/LEARNINGS.md` when the task needs it.

See `agent-pack/loom/context/goal-kpi-card.md` for card shape, `agent-pack/loom/rules/weave.mdc` Stage 0 Shape Check and § Resumption appendix.
