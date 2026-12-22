#!/usr/bin/env bash
# Expose the portable agent pack (D38) to a host. Hosts discover skills only at
# <host>/skills/<name>/SKILL.md, so each host gets a generated skills/ directory
# with one symlink per skill folder from shared, lighthouse and loom.
# Bash 3.2 compatible (macOS default): no associative arrays.
set -euo pipefail
HARNESS="${1:-}"
if [[ "$HARNESS" == "--harness" ]]; then HARNESS="${2:-}"; fi
if [[ -z "$HARNESS" ]]; then echo "Usage: $0 --harness opencode|cursor|claude|codex|agents|all"; exit 1; fi
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SKILL_SOURCES="shared lighthouse loom"

# One "<name> <pack>" line per real skill folder. Symlinked alias dirs and
# folders without SKILL.md (data-only, e.g. contracts) are not skills.
list_skills() {
  local pack dir
  for pack in $SKILL_SOURCES; do
    [[ -d "$REPO_ROOT/agent-pack/$pack/skills" ]] || continue
    for dir in "$REPO_ROOT/agent-pack/$pack/skills"/*; do
      [[ -d "$dir" && ! -L "$dir" && -f "$dir/SKILL.md" ]] || continue
      echo "$(basename "$dir") $pack"
    done
  done
}

SKILLS="$(list_skills)"
DUPLICATES="$(echo "$SKILLS" | awk '{print $1}' | sort | uniq -d)"
if [[ -n "$DUPLICATES" ]]; then
  echo "error: skill name collision across agent-pack/{${SKILL_SOURCES// /,}}/skills:" >&2
  for name in $DUPLICATES; do
    echo "  $name: $(echo "$SKILLS" | awk -v n="$name" '$1 == n {printf "agent-pack/%s/skills/%s ", $2, n}')" >&2
  done
  exit 1
fi

link_skills() {
  local host_dir="$1" target="$REPO_ROOT/$1/skills" name pack link
  mkdir -p "$REPO_ROOT/$host_dir"
  # Older installs linked the whole skills dir and a never-scanned loom-skills.
  [[ -L "$target" ]] && rm "$target"
  [[ -L "$REPO_ROOT/$host_dir/loom-skills" ]] && rm "$REPO_ROOT/$host_dir/loom-skills"
  mkdir -p "$target"
  for link in "$target"/*; do
    [[ -L "$link" ]] || continue
    case "$(readlink "$link")" in *agent-pack/*) rm "$link" ;; esac
  done
  while read -r name pack; do
    [[ -n "$name" ]] || continue
    if [[ -e "$target/$name" || -L "$target/$name" ]]; then
      echo "error: $host_dir/skills/$name already exists and is not a pack link" >&2
      exit 1
    fi
    ln -s "../../agent-pack/$pack/skills/$name" "$target/$name"
  done <<< "$SKILLS"
  echo "$host_dir/skills: $(echo "$SKILLS" | grep -c .) skills linked"
}

install_one() {
  local h="$1"
  case "$h" in
    cursor)
      mkdir -p "$REPO_ROOT/.cursor"
      # -n: replace an existing dir symlink instead of descending into it
      ln -sfn ../agent-pack/lighthouse/identity "$REPO_ROOT/.cursor/agents"
      ln -sfn ../agent-pack/lighthouse/workflows "$REPO_ROOT/.cursor/workflows"
      ln -sfn ../agent-pack/lighthouse/rules "$REPO_ROOT/.cursor/rules"
      ln -sfn ../agent-pack/lighthouse/context "$REPO_ROOT/.cursor/context"
      ln -sfn ../agent-pack/harness/mcp.json "$REPO_ROOT/.cursor/mcp.json"
      ln -sfn ../agent-pack/loom/rules "$REPO_ROOT/.cursor/loom-rules"
      link_skills .cursor
      echo "cursor: agents/workflows/rules/context/mcp.json + loom-rules linked" ;;
    opencode) mkdir -p "$REPO_ROOT/.opencode"; echo "opencode: uses AGENT_PACK_ROOT directly" ;;
    claude) link_skills .claude ;;
    codex) link_skills .codex ;;
    agents) link_skills .agents ;;
    *) echo "$h: packs at agent-pack/lighthouse + agent-pack/loom" ;;
  esac
}
if [[ "$HARNESS" == "all" ]]; then for h in opencode cursor claude codex agents; do install_one "$h"; done; else install_one "$HARNESS"; fi
echo "Done. SoT is agent-pack/ (D38)."
