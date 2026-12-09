#!/usr/bin/env bash
set -euo pipefail
# worktree-retire — safe-retirement rules enforcement (A4)
# Never deletes without explicit checks: dirty, ahead of base, open PR, unmerged commits.
# Usage: bash scripts/loom/worktree/worktree-retire.sh --dry-run [--branch <name>] [--path <worktree-path>]
#        bash scripts/loom/worktree/worktree-retire.sh --retire <worktree-path> [--force]  (requires explicit --force for dirty/ahead)
# Default is dry-run inventory of retirement candidates; no auto-delete.

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$ROOT"

MODE="dry-run"
TARGET=""
FORCE=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) MODE="dry-run"; shift ;;
    --retire) MODE="retire"; TARGET="$2"; shift 2 ;;
    --path) TARGET="$2"; shift 2 ;;
    --branch) TARGET_BRANCH="$2"; shift 2 ;;
    --force) FORCE=1; shift ;;
    --help) echo "Usage: $0 --dry-run [--branch <name>] [--path <path>]"; echo "       $0 --retire <worktree-path> [--force]"; echo "Safe-retirement: never auto-delete dirty/ahead/open-PR without --force + user confirmation."; exit 0 ;;
    *) echo "Unknown arg: $1"; exit 1 ;;
  esac
done

if [ "$MODE" == "dry-run" ]; then
  echo "== worktree-retire: safe-retirement dry-run (no deletion) =="
  echo "Rule contract (agent-pack/loom/rules/worktree-lifecycle.mdc):"
  echo "  1) Never rm -rf a worktree — use git worktree remove (or opencode worktree_remove if tool-created)."
  echo "  2) Never --force delete if: dirty, ahead of base, open PR, or unmerged commits — require explicit user ok."
  echo "  3) Prunable = git reports prunable (stale path) — safe to prune via git worktree prune (no --force)."
  echo "  4) Active = recent commit (<30d) or OPEN PR or dirty — not a retirement candidate."
  echo "  5) Stale = >60d no commit, no PR, behind base — candidate for archival discussion, not auto-delete."
  echo ""

  # List prunable candidates
  echo "▶ git worktree prune --dry-run (prunable = stale path, safe to prune):"
  if git worktree prune --dry-run -v 2>&1 | grep -q .; then
    git worktree prune --dry-run -v 2>&1 || true
  else
    echo "  (no prunable worktrees — nothing to prune)"
  fi
  echo ""

  # List unmerged branches that would be unsafe to force-delete
  echo "▶ branch safety check (ahead of base / open PR / dirty):"
  for wt in $(git worktree list --porcelain | grep "^worktree " | cut -d' ' -f2); do
    BRANCH=$(git -C "$wt" branch --show-current 2>/dev/null || echo "(detached)")
    DIRTY=""
    if git -C "$wt" status --porcelain 2>/dev/null | grep -q .; then DIRTY="dirty"; fi
    AHEAD="?"
    if [ -n "$BRANCH" ] && [ "$BRANCH" != "(detached)" ] && git rev-parse --verify "$BRANCH" >/dev/null 2>&1 && git rev-parse --verify origin/main >/dev/null 2>&1; then
      AHEAD=$(git rev-list --count origin/main.."$BRANCH" 2>/dev/null || echo "?")
    fi
    PR=""
    if command -v gh >/dev/null 2>&1 && [ -n "$BRANCH" ] && [ "$BRANCH" != "(detached)" ]; then
      PR_NUM=$(gh pr list --state open --head "$BRANCH" --json number --jq '.[0].number' 2>/dev/null || echo "")
      if [ -n "$PR_NUM" ]; then PR="open PR #$PR_NUM"; fi
    fi
    # Classify
    CLASS="candidate (no PR, not dirty, not ahead — verify before retire)"
    if [ -n "$DIRTY" ]; then CLASS="BLOCKED: dirty — require clean or --force + ok";
    elif [ -n "$PR" ]; then CLASS="BLOCKED: $PR — do not retire while OPEN";
    elif [ "$AHEAD" != "0" ] && [ "$AHEAD" != "?" ] && [ "$AHEAD" != "" ]; then CLASS="BLOCKED: ahead $AHEAD of base — unmerged commits";
    fi
    echo "  $wt ($BRANCH) — $CLASS"
  done
  echo ""
  echo "worktree-retire dry-run PASS — no deletion performed."
  echo "To retire a safe candidate: git worktree remove <path>  (or tools.opencode.worktree_remove for tool-created)"
  echo "Force path requires: $0 --retire <path> --force  (only after user ok + checks above PASS)"
  exit 0
fi

# Retire mode — enforce checks
if [ -z "$TARGET" ]; then echo "--retire requires <worktree-path>"; exit 1; fi
if [ ! -d "$TARGET" ]; then echo "worktree path not found: $TARGET"; exit 1; fi

echo "== worktree-retire: retiring $TARGET (force=$FORCE) =="
BRANCH=$(git -C "$TARGET" branch --show-current 2>/dev/null || echo "(detached)")
DIRTY=0
if git -C "$TARGET" status --porcelain 2>/dev/null | grep -q .; then DIRTY=1; fi
if [ "$DIRTY" -eq 1 ] && [ "$FORCE" -eq 0 ]; then
  echo "BLOCKED: worktree dirty — commit or stash first, or re-run with --force after user ok"
  exit 1
fi
if command -v gh >/dev/null 2>&1 && [ -n "$BRANCH" ] && [ "$BRANCH" != "(detached)" ]; then
  PR_NUM=$(gh pr list --state open --head "$BRANCH" --json number --jq '.[0].number' 2>/dev/null || echo "")
  if [ -n "$PR_NUM" ] && [ "$FORCE" -eq 0 ]; then
    echo "BLOCKED: open PR #$PR_NUM on $BRANCH — close/merge PR first, or --force after ok"
    exit 1
  fi
fi
AHEAD=0
if [ -n "$BRANCH" ] && [ "$BRANCH" != "(detached)" ] && git rev-parse --verify "$BRANCH" >/dev/null 2>&1; then
  AHEAD=$(git rev-list --count origin/main.."$BRANCH" 2>/dev/null || echo "0")
  if [ "$AHEAD" != "0" ] && [ "$FORCE" -eq 0 ]; then
    echo "BLOCKED: branch $BRANCH ahead $AHEAD of origin/main — unmerged commits; re-run with --force after ok"
    exit 1
  fi
fi

echo "Checks PASS — removing worktree via git worktree remove"
# Use git worktree remove; opencode tool variant is for tool-created worktrees (manual fallback)
if [ "$FORCE" -eq 1 ]; then
  git worktree remove --force "$TARGET" && echo "worktree-retire PASS (forced)"
else
  git worktree remove "$TARGET" && echo "worktree-retire PASS"
fi
