#!/usr/bin/env bash
set -euo pipefail
# worktree-inventory — A4 worktree lifecycle inventory (safe-retirement source)
# Read-only inventory: lists all worktrees with branch, base, last commit, ahead/behind, dirty, prunable, active/stale classification.
# No deletion, no force, no secret exposure. Run: bash scripts/loom/worktree/worktree-inventory.sh [--json]

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$ROOT"

JSON=0
if [[ "${1:-}" == "--json" ]]; then JSON=1; fi

if [ "$JSON" -eq 0 ]; then echo "== worktree-inventory: all worktrees + classification =="; fi

# Header for human mode
if [ "$JSON" -eq 0 ]; then
  echo "branch | worktree path | HEAD short | last commit age | dirty | base guess | ahead/behind base | gh PR | class"
  echo "-------|---------------|-----------|-----------------|-------|------------|-------------------|-------|------"
fi

# Collect git worktree list (porcelain for parsing)
# Format: worktree <path>, HEAD <sha>, branch refs/heads/<name> (or detached), plus prunable lines
PORCELAIN=$(git worktree list --porcelain 2>&1 || git worktree list 2>&1)

# Also get human list for display
HUMAN_LIST=$(git worktree list 2>&1 || echo "no worktrees")

if [ "$JSON" -eq 0 ]; then echo "$HUMAN_LIST"; echo ""; fi

# Per-worktree detail (human mode: iterate worktree list lines)
FAIL=0
COUNT=0
PRUNABLE_COUNT=0
ACTIVE_COUNT=0

# Use porcelain parsing
CURRENT_PATH=""
CURRENT_BRANCH=""
CURRENT_HEAD=""
while IFS= read -r line; do
  if [[ "$line" =~ ^worktree\ (.+) ]]; then
    CURRENT_PATH="${BASH_REMATCH[1]}"
    COUNT=$((COUNT+1))
  elif [[ "$line" =~ ^HEAD\ (.+) ]]; then
    CURRENT_HEAD="${BASH_REMATCH[1]}"
  elif [[ "$line" =~ ^branch\ refs/heads/(.+) ]]; then
    CURRENT_BRANCH="${BASH_REMATCH[1]}"
  elif [[ "$line" =~ ^branch\ \(detached\ HEAD\) ]]; then
    CURRENT_BRANCH="(detached HEAD)"
  elif [[ "$line" =~ ^prunable ]]; then
    PRUNABLE_COUNT=$((PRUNABLE_COUNT+1))
    if [ "$JSON" -eq 0 ]; then echo "  prunable: $CURRENT_PATH — $line"; fi
  elif [[ -z "$line" ]]; then
    # End of record — emit classification
    if [ -n "$CURRENT_PATH" ]; then
      # Derive age, dirty, base guess, ahead/behind
      SHORT_SHA="${CURRENT_HEAD:0:7}"
      AGE="unknown"
      if git -C "$CURRENT_PATH" log -1 --format=%ar 2>/dev/null | head -n1 >/tmp/wt-age 2>&1; then
        AGE=$(cat /tmp/wt-age 2>/dev/null | tr -d '\n' || echo "unknown")
      fi
      DIRTY="clean"
      if git -C "$CURRENT_PATH" status --porcelain 2>/dev/null | grep -q .; then DIRTY="dirty"; fi
      BASE_GUESS="origin/main"
      if [[ "$CURRENT_BRANCH" == fix/* ]] || [[ "$CURRENT_BRANCH" == weave/* ]]; then
        # Try to infer base from branch name or git log --first-parent
        BASE_GUESS="origin/main (or parent feature if fix/* off feat/*)"
      fi
      # ahead/behind vs origin/main (best-effort)
      AHEAD_BEHIND="n/a"
      if git rev-parse --verify origin/main >/dev/null 2>&1 && [ -n "$CURRENT_BRANCH" ] && [ "$CURRENT_BRANCH" != "(detached HEAD)" ]; then
        if git rev-parse --verify "$CURRENT_BRANCH" >/dev/null 2>&1; then
          AHEAD=$(git rev-list --count origin/main.."$CURRENT_BRANCH" 2>/dev/null || echo "?")
          BEHIND=$(git rev-list --count "$CURRENT_BRANCH"..origin/main 2>/dev/null || echo "?")
          AHEAD_BEHIND="ahead $AHEAD behind $BEHIND"
        fi
      fi
      # gh PR check (best-effort, no token needed for public)
      PR_STATUS="none"
      if command -v gh >/dev/null 2>&1 && [ -n "$CURRENT_BRANCH" ] && [ "$CURRENT_BRANCH" != "(detached HEAD)" ]; then
        PR_JSON=$(gh pr list --state open --head "$CURRENT_BRANCH" --json number,state --jq '.[0].number' 2>/dev/null || echo "")
        if [ -n "$PR_JSON" ]; then PR_STATUS="open #$PR_JSON"; fi
      fi
      # Classification: prunable / active / stale
      CLASS="active"
      if [[ "$line" == *"prunable"* ]]; then CLASS="prunable"
      elif [[ "$AGE" == *"months ago"* ]] || [[ "$AGE" == *"year ago"* ]]; then
        # Rough stale heuristic: >2 months
        CLASS="stale (archival candidate — not auto-deletable)"
      else
        ACTIVE_COUNT=$((ACTIVE_COUNT+1))
      fi
      if [ "$JSON" -eq 0 ]; then
        echo "  $CURRENT_BRANCH | $CURRENT_PATH | $SHORT_SHA | $AGE | $DIRTY | $BASE_GUESS | $AHEAD_BEHIND | $PR_STATUS | $CLASS"
      fi
    fi
    CURRENT_PATH=""; CURRENT_BRANCH=""; CURRENT_HEAD=""
  fi
done <<< "$PORCELAIN"

if [ "$JSON" -eq 0 ]; then
  echo ""
  echo "Summary: $COUNT worktrees total, $PRUNABLE_COUNT prunable, $ACTIVE_COUNT active (recent), rest stale/prunable candidates"
  echo "  Main checkout: $ROOT (feat/dense-release-email dirty preserved — do NOT retire)"
  echo "  Safe-retirement: never auto-delete active/OPEN PR/dirty/ahead branches — see agent-pack/loom/rules/worktree-lifecycle.mdc"
  echo "  Prunable only: git worktree prune --dry-run to preview, then prune (no --force on unmerged)"
  echo "worktree-inventory PASS"
else
  # JSON mode: emit structured summary
  echo "{\"count\": $COUNT, \"prunable\": $PRUNABLE_COUNT, \"active_approx\": $ACTIVE_COUNT, \"main\": \"$ROOT\"}"
fi
