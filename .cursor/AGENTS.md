# .cursor — Cursor adapter (generated)

Source of truth is `agent-pack/` (D38).

- Skills: `agent-pack/{shared,lighthouse,loom}/skills/`, one link each in `.cursor/skills/`
- Rules: `agent-pack/lighthouse/rules/` + `agent-pack/loom/rules/`
- Context: `agent-pack/lighthouse/context/`
- MCP: `agent-pack/harness/mcp.json` -> `mcp-lighthouse` (prod) + `mcp-loom` (builder)

Run `agent-pack/harness/install.sh --harness cursor` to regenerate.
