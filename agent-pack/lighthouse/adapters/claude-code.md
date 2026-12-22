# Adapter — Claude Code

Claude Code is a **host**, not the cookbook home (D38).

## Skills discovery

Project-level: `.claude/skills/` is generated (git-ignored) by
`agent-pack/harness/install.sh --harness claude` — one symlink per skill folder
from `agent-pack/{shared,lighthouse,loom}/skills`.

When adding a skill: create it under the owning pack's `skills/`, register in
`manifest.json`, and re-run `install.sh`. Do not author a Claude-only long-form
copy under `.claude/`.

## Load order

1. Point at this pack (`AGENT_PACK_ROOT` or repo-relative `agent-pack/`).
2. Prefer `loadAgentPack()` when the Node shared package is available.
3. Otherwise read `manifest.json` + skill paths directly.
4. Constitutional product rules: `agent-pack/lighthouse/rules/` (not builder-only
   `.cursor/rules/` unless the session is editing this repo).

## Builder pipeline skills

`multi-model-review` and `exec-perspective` live in the pack. Map "spawn
readonly subagent" to Claude Code's parallel agent / Task equivalent.
Keep Fix as a separate user-approved step.
