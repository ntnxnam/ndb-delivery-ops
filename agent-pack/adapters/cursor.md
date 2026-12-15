# Adapter — Cursor / Grok Build

Cursor is a **builder and one chat surface**, not the home of the cookbook.

`.cursor/agents`, `.cursor/skills`, and `.cursor/workflows` are directory
symlinks into this pack. `.cursor/rules/*.mdc` files are **generated** from
`agent-pack/rules/` by `scripts/sync-agent-rules.mjs` — never hand-edited,
never symlinked into the pack.

When adding a skill, agent, workflow, or rule: create it under `agent-pack/`,
register skills/workflows in `manifest.json`, then run:

```bash
node scripts/sync-agent-rules.mjs
```

For personal rules to apply in other repos:

```bash
node scripts/sync-agent-rules.mjs --user
```

MCP registration (`.cursor/mcp.json`) is host config, not cookbook.
