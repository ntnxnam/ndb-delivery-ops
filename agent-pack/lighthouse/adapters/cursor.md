# Adapter — Cursor

Cursor is a **builder and one chat surface**, not the home of the cookbook.

`.cursor/agents` and `.cursor/workflows` are directory symlinks into this
pack. Constitutional rules under `.cursor/rules/` that belong to the product
agent are file symlinks. Builder-only rules remain real files in `.cursor/rules/`.

Hosts discover skills only at `<host>/skills/<name>/SKILL.md`.
`agent-pack/harness/install.sh --harness <host>` generates that directory
(git-ignored) with one symlink per skill folder from
`agent-pack/shared/skills`, `agent-pack/lighthouse/skills` and
`agent-pack/loom/skills`. Alias symlinks and folders without `SKILL.md` are
skipped; a name that exists in two packs fails the install.

| Host | Generated skills dir | Command |
|---|---|---|
| Cursor | `.cursor/skills/` | `install.sh --harness cursor` |
| Claude Code | `.claude/skills/` | `install.sh --harness claude` |
| Codex | `.codex/skills/` | `install.sh --harness codex` |
| Agents (generic) | `.agents/skills/` | `install.sh --harness agents` |

When adding a skill, agent, workflow, **context**, or **prompt**: create it
under `agent-pack/`, register it in `manifest.json`, and re-run `install.sh`
to expose new skills to every host. Never create a Cursor-only long-form copy.

`.cursor/context/` holds short stubs pointing at `agent-pack/lighthouse/context/`.

MCP registration (`.cursor/mcp.json`) is host config, not cookbook. A
lifted host registers the same MCP servers (`mcp/lighthouse` + `mcp/loom`) with its own config.
