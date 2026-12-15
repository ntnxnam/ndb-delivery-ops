# Agent pack

Portable source of truth for the product’s agent cookbook (D38).

This directory is **not** a Cursor feature. Cursor, the delivery-ops web
runtime, MCP, and any future host are **adapters**. Lift-and-shift means
copying or pointing a new host at this pack and implementing one adapter.
Do not fork skills per surface.

## Layout

| Path | Cookbook ingredient | What it is |
|---|---|---|
| `identity/` | orchestrator + specialists | Roles, boundaries, bootstrap |
| `skills/` | SOPs | Isolated, repeatable skills |
| `workflows/` | process graphs | Multi-step playbooks that chain skills |
| `rules/{personal,builder,product}/` | constitution | Harness-neutral `.md` rules (single home) |
| `context/` | reference | Audience, calendars, velocity, JQL patterns — load on demand |
| `memory/` | schema | Session / user / org memory contract |
| `manifest.json` | registry | Capability type, tool class, owner, paths |
| `adapters/` | host notes | How Cursor / web / a future host consume this pack |

## Rules

Canonical rules are `.md` files with frontmatter (`id`, `scope`, `apply`,
optional `globs`). Scopes:

| Scope | Ships with web agent? | Examples |
|---|---|---|
| `product` | yes (`constitutionalRules`) | output-trust, product-agnostic, release-health |
| `builder` | no (dev-time) | architecture, docs-gates, ui, jql-change-approval |
| `personal` | no (cross-repo habits) | conduct, react-effects |

Generate host adapters:

```bash
node scripts/sync-agent-rules.mjs          # .cursor/rules, CLAUDE.md, AGENTS.md index
node scripts/sync-agent-rules.mjs --check  # CI drift check
node scripts/sync-agent-rules.mjs --user   # also write ~/.cursor/rules from personal/
```

Never hand-edit `.cursor/rules/*.mdc` or `CLAUDE.md`.

## Capability types (Stage 6)

| Type | Meaning |
|---|---|
| `deterministic` | Job / policy / JQL / sync. No model. |
| `generative` | One-shot bounded LLM with evals. |
| `agent` | Goal + tool loop until done. |
| `agentic` | Orchestrator + specialists + HITL. |

## Tool classes (Stage 13)

| Class | Policy |
|---|---|
| `read` | Auto; cite source |
| `draft` | Auto; human sends |
| `mutate` | HITL, dry-run, rollback |

## How a host loads the pack

```ts
import { loadAgentPack } from '@portfolio-delivery-ops/shared';

const pack = loadAgentPack();
pack.identity.orchestrator.body;
pack.skills.get('team-exec-status-answer');
pack.constitutionalRules.map((r) => r.body);
```

`AGENT_PACK_ROOT` overrides the default repo-relative path.
