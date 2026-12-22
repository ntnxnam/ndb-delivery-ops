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
| `rules/` | constitution | Runtime constraints the model cannot override |
| `context/` | domain + page briefs | Host-agnostic knowledge so leaving Cursor is not a rewrite |
| `prompts/` | LLM system prompts | Production + draft prompts; canonical copy for every generative surface |
| `memory/` | `memory.md` schema | Session / user / org memory contract (store is runtime) |
| `manifest.json` | registry | Capability type, tool class, owner, paths, context, prompts |
| `adapters/` | host notes | How Cursor / Claude Code / Codex / web consume this pack |

Start on a new host: `context/INDEX.md` → `prompts/INDEX.md` → identity.

## Rules

Canonical rules are `.md` files with frontmatter (`id`, `scope`, `apply`,
optional `globs`). The `.mdc` files beside them are loaded by the harness. Scopes:

| Scope | Location | Ships with web agent? | Examples |
|---|---|---|---|
| `product` | `lighthouse/rules/*.md` | yes (`constitutionalRules`) | output-trust, product-agnostic, release-health |
| `builder` | `loom/rules/*.md` | no (dev-time) | architecture, docs-gates, ui, jql-change-approval |
| `personal` | `shared/rules/*.md` | no (cross-repo habits) | conduct, react-effects |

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
import {
  createContextCatalog,
  extractSystemPromptBody,
  loadAgentPack,
  prepareExecution,
  renderGoalKpiCard,
  runVerificationPlan,
} from '@portfolio-delivery-ops/shared';

const pack = loadAgentPack('lighthouse'); // default; use 'loom' for builder
pack.identity.orchestrator.body;
pack.skills.get('team-exec-briefing'); // mode=status | report | briefing
pack.constitutionalRules.map((r) => r.body);
pack.context.get('sos-leader')?.body;
const sys = extractSystemPromptBody(pack.prompts.get('release-health-briefing')!);

// Harness-independent intake → context → verification plan.
const preparation = prepareExecution({
  message: 'Assess NDB-2.12 release gate health',
  productId: 'ndb',
  catalog: createContextCatalog(pack),
  allowedPacks: ['lighthouse'],
});
if (preparation.status === 'ready') {
  const card = renderGoalKpiCard(preparation);
  const gate = await runVerificationPlan(preparation.verification, {
    stage: 'pre-check-in',
    repoRoot: process.cwd(),
  });
  if (!gate.ok) throw new Error('Verification gate failed');
}
```

`AGENT_PACK_ROOT` overrides the default repo-relative path. The deprecated
`agent-pack/manifest.json` is a thin pointer to Lighthouse; do not add new
registries there.

**Prompt sync:** production prompt markdown under `prompts/production/` is the
portable source of truth. `apps/delivery-ops/server/services/naiService.js`
still embeds copies until runtime wiring uses `extractSystemPromptBody`.

## Skill evaluations

A skill folder may ship `evals/evals.json`, a JSON array of scenarios. Hosts
never load it.

```json
[
  {
    "id": "kebab-case-id",
    "skills": ["<skill-name>"],
    "query": "The user request, as typed",
    "files": ["reference/sample-input.csv"],
    "expected_behavior": ["One observable behaviour per item"]
  }
]
```

- `skills` must include the owning skill's folder name. `id`s are unique per file.
- `files` is optional; paths are relative to the skill folder and must exist.
  They are attached to the user message when the scenario runs.
- Each `expected_behavior` item is graded pass/fail on its own, so keep each
  one to a single checkable behaviour.

| Command | Calls models |
|---|---|
| `npm run eval:skills -- --lint [--require-min 3] [--require-all]` | No |
| `npm run eval:skills -- --model <alias\|id> [--skill <name>] [--pack <pack>] --dry-run` | No |
| `npm run eval:skills -- --model <alias\|id> [--skill <name>] [--pack <pack>] [--concurrency N]` | Yes |

Model runs need `npm --workspace @portfolio-delivery-ops/shared run build` and
the `NAI_*` configuration from `docs/technical/LLD-ai-layer.md` §7. Aliases
(`haiku`, `sonnet`, `opus`, `judge`) resolve through `NAI_MODEL_<ALIAS>` or
`modelAliases` in `apps/delivery-ops/server/config/aiConfig.json`; any other
value is sent as a model id. The skill under test gets its `SKILL.md` body and
description as the system prompt, plus the runtime's `read_skill_file` tool
scoped to its own folder. A judge model grades every expected behaviour
(`--judge`, default alias `judge`). Results go to
`reports/evals/<YYYY-MM-DD>-<model>.json` (gitignored); `--root <dir>` points
the runner at another agent-pack root.

Use `--lint --require-min 3` for per-PR checks; model runs stay out of per-PR
checks.

## What does **not** live here

Builder-only rules live in `loom/rules/` (`minimal-architecture`,
`api-docs-required`, `page-docs-required`, `documentation-consistency`,
`gerrit-push-for-review`). Those are for people writing code in this
repo. They do not ship with a lifted product agent (lighthouse).
