#!/usr/bin/env bash
set -euo pipefail
HARNESS="${1:-}"
if [[ "$HARNESS" == "--harness" ]]; then HARNESS="${2:-}"; fi
if [[ -z "$HARNESS" ]]; then echo "Usage: $0 --harness opencode|cursor|claude|codex|all"; exit 1; fi
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
install_one() {
  local h="$1"
  case "$h" in
    cursor)
      mkdir -p "$REPO_ROOT/.cursor"
      # -n: replace an existing dir symlink instead of descending into it
      ln -sfn ../agent-pack/lighthouse/identity "$REPO_ROOT/.cursor/agents"
      ln -sfn ../agent-pack/lighthouse/skills "$REPO_ROOT/.cursor/skills"
      ln -sfn ../agent-pack/lighthouse/workflows "$REPO_ROOT/.cursor/workflows"
      ln -sfn ../agent-pack/lighthouse/rules "$REPO_ROOT/.cursor/rules"
      ln -sfn ../agent-pack/lighthouse/context "$REPO_ROOT/.cursor/context"
      ln -sfn ../agent-pack/harness/mcp.json "$REPO_ROOT/.cursor/mcp.json"
      ln -sfn ../agent-pack/loom/rules "$REPO_ROOT/.cursor/loom-rules"
      ln -sfn ../agent-pack/loom/skills "$REPO_ROOT/.cursor/loom-skills"
      echo "cursor: agents/skills/workflows/rules/context/mcp.json + loom-rules/loom-skills linked" ;;
    opencode) mkdir -p "$REPO_ROOT/.opencode"; echo "opencode: uses AGENT_PACK_ROOT directly" ;;
    claude)
      mkdir -p "$REPO_ROOT/.claude"
      ln -sfn ../agent-pack/lighthouse/skills "$REPO_ROOT/.claude/skills"
      ln -sfn ../agent-pack/loom/skills "$REPO_ROOT/.claude/loom-skills"
      echo "claude: product + builder skills linked" ;;
    codex)
      mkdir -p "$REPO_ROOT/.codex"
      ln -sfn ../agent-pack/lighthouse/skills "$REPO_ROOT/.codex/skills"
      ln -sfn ../agent-pack/loom/skills "$REPO_ROOT/.codex/loom-skills"
      echo "codex: product + builder skills linked" ;;
    agents)
      mkdir -p "$REPO_ROOT/.agents"
      ln -sfn ../agent-pack/lighthouse/skills "$REPO_ROOT/.agents/skills"
      ln -sfn ../agent-pack/loom/skills "$REPO_ROOT/.agents/loom-skills"
      echo "agents: product + builder skills linked" ;;
    *) echo "$h: packs at agent-pack/lighthouse + agent-pack/loom" ;;
  esac
}
if [[ "$HARNESS" == "all" ]]; then for h in opencode cursor claude codex; do install_one "$h"; done; else install_one "$HARNESS"; fi
echo "Done. SoT is agent-pack/ (D38)."
