# LOOM — Intention Recovery (D1-D46, historical evidence)

**Date:** 2026-12-09
**Scope:** Recover what Loom was intended to become, from primary sources only. Do not treat assistant claims as intentions.
**Primary sources:** `DECISIONS.md` (D0-D46), `ARCHITECTURE.md`, `AGENTS.md`, `agent-pack/loom/identity/loom.md`, `agent-pack/loom/rules/weave.mdc`, `agent-pack/loom/skills/weave/SKILL.md`, `agent-pack/loom/context/*.md`, `agent-pack/harness/*`, `SESSION_MASTER_HANDOVER.md`, `EXECUTION_PROMPT.md`, `docs/ai-audit/LEARNINGS.md`, `docs/architecture/CONSOLIDATION.md`, git log (main + feat branches).

## 1. Naming & tenancy intention (D44, D45)

Loom is **not a feature of Lighthouse** — it is the builder harness that ships Lighthouse. D44 explicitly splits tenancy:

| Tenancy | Pack | MCP bin | Tools | Audience |
|---|---|---|---|---|
| Lighthouse | `agent-pack/lighthouse/` | `lighthouse-mcp` | 8 shared + 2 product-only (D44) | Portfolio Manager surfaces |
| Loom | `agent-pack/loom/` | `loom-mcp` | 8 shared only | Weaver / feature work |

Shared tool source in `mcp/shared/` (deduplicated, D44). Umbrella `agent-pack/manifest.json` is now deprecated shim → per-tenancy `manifest.json` (D45: npm scope `@portfolio-delivery-ops`).

Loom's own descriptor (`agent-pack/loom/identity/loom.md`): *"thinker + top manager — max-thinking brain that owns Discovery, decides decomposition, and delegates to Weave orchestrator."* Lighthouse's `ops-assistant` answers ad-hoc portfolio questions; **Loom ships code** (`agent-pack/loom/identity/loom.md:11`).

> Traceability: D44 § Loom vs Lighthouse tenancy (2026-10-20, git `c558261`), D45 npm scope, `agent-pack/loom/manifest.json` v3.0.0 orchestrator=loom.

## 2. Original Loom responsibilities (from weave.mdc + loom.md + harness)

Loom was intended to own, end-to-end for a user feature request:

1. **Discovery / requirements** — `pm-lead` + `goal-agent` produce a *Goal Contract* (SMART, testable AC) via `agent-pack/loom/context/story-loop-pattern.md` + `entity-drilldown-contract.md`. One-shot: *"never ask twice, never leave an open loop"* (`loom.md: Principles`).
2. **Planning** — write `/Users/namratha.singh/.opencode/plan/weave-<slug>.md` (goal → KPIs → files → risks) before any code.
3. **Architecture / decomposition** — `arch-lead` decides holistic vs isolated, layer sequencing per 5-layer stack (Connectors→Domain→Services→API+MCP→UI&AI, `ARCHITECTURE.md`).
4. **Parallel execution** — `frontend-dev` (L5), `backend-dev` (L3/L4/L2), `connector-dev` (L1) can be delegated within one pipeline run when a feature touches multiple layers (loom.md: Layer ownership table).
5. **Testing & quality gates** — Compile Gate (`check-compile.sh` / `npm run check:compile` — zero TS errors, waivable never), QA stage, JIRA query check, API Data Gate (`api-data-gate.mdc`), Link Integrity Gate (`no-broken-links.mdc`), Mock-first Gate (0.5, `weave-continuous-improvement.mdc` §1), AI Audit Gate (8.5, `ai-audit-docs.mdc`).
6. **UX validation** — UX stage owns *Final Acceptance* at 8.6: *"QA owning UX acceptance at the end to catch post-Fix regressions"* (weave SKILL.md). Must test embed fallback (`embed-fallback.mdc`), story-loop pattern, drill-down contract.
7. **Agent selection & delegation** — Loom itself decides specialist per layer; users never address specialists by name (D16 pattern, mirrored in loom.md).
8. **Integration** — `merge-lead` enforces `merge-rebase-policy.mdc`, `gerrit-push-for-review.mdc` (`refs/for/<branch>`), `port-and-env-contracts.mdc` (fixed ports 8899/8001, `no-localhost.mdc`, `no-hardcoding.mdc`).
9. **Independent validation** — multi-model-review skill (`agent-pack/loom/skills/review/SKILL.md`) + exec-perspective (`skills/exec/SKILL.md`) are *advisory* — they never replace pipeline stages (AGENTS.md § When you start a task).
10. **Knowledge persistence** — `docs/ai-audit/LEARNINGS.md` (36 cross-page anti-repeat entries, 2026-12-08) + per-page `ai-audit-docs/<Page>/INDEX.md` + ephemeral journals `ai-audit-docs/YYYY-MM-DD__kebab__weave-<slug>.md` (learn→incorporate→delete, `ai-audit-docs.mdc` §7). Weave Retro (8.9) must ship ≥1 concrete improvement.
11. **Harness portability** — *"Harness-agnostic execution — Opencode, Cursor, Claude Code, Codex via `agent-pack/harness/` adapters (`loadAgentPack('loom')` is entry point on every host)"* (loom.md: Principles). `agent-pack/harness/{cursor,claude,codex,opencode}.json` registers packs + MCP bins.
12. **Credential & permission mgmt** — product `mutate` (Jira/Confluence writes) stays HITL-queued while D26 open (D26: *Action-level authorization — who may execute after approval is locked 2026-10-05*). Builder mutations (git/fs) always allowed (loom.md: Product mutate vs builder mutations). `RELEASE_VERSIONS_EMAIL_ACCESS=allowlist` (`server/.env.example`), `allowedUsers.json`.
13. **Context & session management** — Stage 0 worktree isolation: *"One tab = one feature/bugfix = one isolated branch+worktree"* (`weave.mdc` Stage 0). Session recovery via worktree + plan file, not via loading full history. LEARNINGS + ai-audit are the durable memory; chat history is not re-loaded.
14. **User communication** — three UI checkpoints (*after layout, after interactions, before Merge* — `weave-continuous-improvement.mdc` §2) with URL+screenshot+question. Exec sign-off is *high-level first, then drill-down* (`exec-perspective`).

## 3. What Loom was NOT intended to own

- Be Lighthouse's runtime: Lighthouse owns Jira/Confluence product writes, release health, velocity, TPM reports. Loom never bypasses D26's HITL for product writes (loom.md: explicit banner).
- Be a mailbox LLM: D39 reserves `POST /api/ai/chat` → `shared/agentRuntime` (perceive+tool loop) for Lighthouse chat; Loom's agent surface is the IDE/harness weave invocation (`/weave`), not web chat.
- Own product roadmap: Lighthouse roadmap lives in `PM_TPM_AGENT_HOLISTIC_GOALS`, `THEMES_ROADMAP.md`; Loom is the *how*, not the *what*.
- Provide vector-store memory: Lighthouse memory is JSON files under `AGENT_RUNTIME_DIR` (`.cache/agent-runtime`) per D42; Loom's memory is LEARNINGS + per-page INDEX, not embeddings.

## 4. Evolution & deprecations

- Phase A (2026-05-20, commit `54bb48a`) rebuilt only the AI layer (rules/audience/orchestrator/specialists/skills) — Loom did not exist as a pack yet.
- D38 (portable agent pack) made Cursor one adapter — canonical paths `agent-pack/lighthouse/...` via `loadAgentPack()` (shared/src/agentPack/loadAgentPack.ts).
- D44 (2026-10-20) split packs: `lighthouse` vs `loom`, `mcp/lighthouse` vs `mcp/loom` bins unique (`check-mcp-bins-unique.js`), tenancy-aware `scripts/lighthouse|loom/checks/*`.
- Umbrella `agent-pack/manifest.json` deprecated → `agent-pack/lighthouse/manifest.json` + `agent-pack/loom/manifest.json`.
- Weave pipeline grew from 5 stages (`multi-agent-delivery-pipeline.mdc`) to 13 gates (Dev→Impact Scout→Compile Gate→Review→QA→UX→PM→Exec→JIRA→Fix→Doc→Final Acceptance→API Data Gate→Merge + Mock-first + Link Integrity + AI Audit).

## 5. Boundaries as intended

```
User ask ("weave X")
  → Loom (thinker, loom.md) → Weave orchestrator (skills/weave/SKILL.md) → weave.mdc pipeline
    → delegates to frontend/backend/connector-dev, arch-lead, pm-lead/goal-agent, merge-lead
    → writes to git worktree, validates via checks, merges to base
    → persists learnings to LEARNINGS.md / rule patches, deletes ephemeral journals

Lighthouse operation (separate):
  User in web chat /status page
  → ops-assistant (lighthouse/identity/ops-assistant.md) → lighthouse specialists → lighthouse skills
    → reads via connectors (shared/connectors/*) → calls services (shared/services/* or server/services/*)
    → reads/drafts via MCP tools; mutate HITL-queued (D26)
```

Harnesses (Cursor/Claude/Codex/OpenCode) are *adapters* — they load the same pack via `loadAgentPack('loom'|'lighthouse')` and register the same MCP bins via `agent-pack/harness/mcp.json`. No host is the source of truth.

## 6. Coverage register (intention sources)

| Source | Inspected | Accessible | Notes |
|---|---|---|---|
| DECISIONS.md D1-D46 | yes | yes | Locked decisions, including D24/D26 out-of-order 2026-10-05 |
| ARCHITECTURE.md + docs/technical/ARCHITECTURE.md | yes | yes | 5-layer model, service inventory |
| AGENTS.md (project) + ~/.cursor/AGENTS.md (user) | partial | partial | User-level file not in repo; read via shell; audience.md read |
| agent-pack/loom/** (identity, rules, skills, context, manifest, memory schema) | yes | yes | Loom v3.0.0 |
| agent-pack/lighthouse/** (identity, skills, rules, prompts, workflows) | yes | yes | Lighthouse v3.0.0, 7 specialists, ~28 skills |
| agent-pack/harness/* (mcp.json, cursor/claude/codex/opencode.json, install.sh) | yes | yes | Dual MCP registration verified |
| SESSION_MASTER_HANDOVER.md + EXECUTION_PROMPT.md | yes | yes | feat/dense-release-email rollover 2026-12-09 |
| docs/ai-audit/LEARNINGS.md (590 sessions, 36 entries) | yes | yes | Cross-page durable memory |
| docs/architecture/CONSOLIDATION.md + THEMES_ROADMAP.md | yes (head) | yes | Per-capability port tracker #1-21 |
| .cursor/*, .claude/*, .opencode/* harness configs | yes | partial | .claude/settings.json absent; .opencode has worktree state |
| Historical Cursor/Claude/OpenCode session transcripts | no | **inaccessible** | No transcript export found in repo; `.cursor/projects`, `~/.claude/projects` not in repo; Opencode plan dir `/Users/namratha.singh/.opencode/plan/` not inspected (outside repo sandbox may exist) |
| Archived tarballs `~/NDB-Ops-Tools/_archive/` (17 projects) | no | **out of sandbox** | Referenced in D0.4; not inspected |
| Live JIRA/Confluence/Glean runtime | no | **requires PAT** | Not probed; inspection is read-only file audit |

Conflicting requirements: D38 (pack portable) vs legacy `.cursor/*` symlinks still present — harness install regenerates adapters, but some rules remain builder-only in `.cursor/rules/` (per AGENTS.md:88) without pack mirror. D44 tenancy vs older docs still referencing `mcp-server` singular — historical shorthand, not a conflict.
