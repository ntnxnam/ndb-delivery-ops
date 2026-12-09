#!/usr/bin/env bash
set -euo pipefail
# github-inventory — A5 GitHub alignment inventory (Q1 B + Q2 A aware)
# Read-only gh CLI + git state capture; prepares commit/PR plan without pushing.
# Run: bash scripts/loom/github/github-inventory.sh [--json]

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$ROOT"
JSON=0
[[ "${1:-}" == "--json" ]] && JSON=1

if [ "$JSON" -eq 0 ]; then echo "== github-inventory: gh CLI + git state (A5, Q1 B gate mapping) =="; fi

# 1. Git local state
if [ "$JSON" -eq 0 ]; then echo "▶ git local state"; fi
BRANCH=$(git branch --show-current 2>&1 || echo "unknown")
SHA_SHORT=$(git rev-parse --short HEAD 2>&1 || echo "unknown")
SHA_FULL=$(git rev-parse HEAD 2>&1 || echo "unknown")
STATUS_PORCELAIN=$(git status --porcelain 2>&1 | head -n 50 || echo "")
STATUS_SHORTSTAT=$(git diff --stat HEAD 2>&1 | tail -n 20 || echo "")
AHEAD_BEHIND="n/a"
if git rev-parse --verify origin/main >/dev/null 2>&1; then
  AHEAD=$(git rev-list --count origin/main..HEAD 2>/dev/null || echo "?")
  BEHIND=$(git rev-list --count HEAD..origin/main 2>/dev/null || echo "?")
  AHEAD_BEHIND="ahead $AHEAD behind $BEHIND origin/main"
fi

if [ "$JSON" -eq 0 ]; then
  echo "  branch: $BRANCH (Q1 B gate mapping: per-issue cf11067/35863/35864 via productService D34, not Versions API)"
  echo "  HEAD: $SHA_SHORT ($SHA_FULL)"
  echo "  $AHEAD_BEHIND"
  echo "  dirty files:"
  if [ -n "$STATUS_PORCELAIN" ]; then echo "$STATUS_PORCELAIN" | sed 's/^/    /'; else echo "    (clean)"; fi
  echo "  diff stat HEAD:"
  echo "$STATUS_SHORTSTAT" | sed 's/^/    /'
  echo ""
fi

# 2. Remote / divergence
if [ "$JSON" -eq 0 ]; then echo "▶ remote + divergence"; fi
REMOTE_URL=$(git remote get-url origin 2>&1 || echo "no origin")
REMOTE_HEAD=$(git ls-remote origin HEAD 2>&1 | cut -f1 | head -n1 || echo "unknown (offline or gh auth missing)")
if [ "$JSON" -eq 0 ]; then
  echo "  origin: $REMOTE_URL"
  echo "  origin HEAD (remote): ${REMOTE_HEAD:0:12} (via ls-remote, read-only)"
  if git rev-parse --verify origin/"$BRANCH" >/dev/null 2>&1; then
    REMOTE_BRANCH_SHA=$(git rev-parse --short origin/"$BRANCH" 2>&1 || echo "?")
    echo "  origin/$BRANCH exists: $REMOTE_BRANCH_SHA (branch already pushed — PR may exist)"
  else
    echo "  origin/$BRANCH does not exist yet (unpushed — PR will be new)"
  fi
  echo "  no force-push in any path (master constraint + worktree-lifecycle.mdc)"
  echo ""
fi

# 3. gh CLI — open PRs + branch PR status (read-only, no secret exposure)
if [ "$JSON" -eq 0 ]; then echo "▶ gh CLI inventory (read-only, no push)"; fi
if command -v gh >/dev/null 2>&1; then
  if [ "$JSON" -eq 0 ]; then echo "  gh version: $(gh --version 2>&1 | head -n1)"; fi
  # List open PRs for this repo (limit 10)
  OPEN_PRS=$(gh pr list --state open --limit 20 --json number,title,headRefName,state,isDraft,url --jq '.[] | "\(.number) \(.headRefName) \(.state) \(.url) \(.title)"' 2>&1 || echo "gh pr list failed (auth/offline)")
  if [ "$JSON" -eq 0 ]; then
    echo "  open PRs (up to 20):"
    if [ -n "$OPEN_PRS" ]; then echo "$OPEN_PRS" | sed 's/^/    /'; else echo "    (none or gh auth missing)"; fi
    # Current branch PR status
    CURR_PR=$(gh pr view "$BRANCH" --json number,state,url,title --jq '"\(.number) \(.state) \(.url) \(.title)"' 2>&1 || echo "")
    if [ -n "$CURR_PR" ]; then echo "  current branch PR: $CURR_PR"; else echo "  current branch has no open PR (new PR will be created after authorised push)"; fi
    echo ""
  fi
  # gh repo view for default branch
  REPO_INFO=$(gh repo view --json nameWithOwner,defaultBranchRef --jq '"\(.nameWithOwner) default=\(.defaultBranchRef.name)"' 2>&1 || echo "gh repo view failed")
  if [ "$JSON" -eq 0 ]; then echo "  repo: $REPO_INFO"; echo ""; fi
else
  if [ "$JSON" -eq 0 ]; then echo "  gh CLI not installed — git remote checks above suffice; install gh for PR inventory"; echo ""; fi
fi

# 4. Commit history (last 10) + dirty carry explanation
if [ "$JSON" -eq 0 ]; then
  echo "▶ commit history (last 10, dirty preserved)"
  git log --oneline --graph -10 2>&1 | sed 's/^/  /'
  echo ""
  echo "▶ dirty carry (feat/dense-release-email) — preserve, not force-push"
  echo "  This branch carries 11+ dirty files from dense-email feature (prompt sync, human date, 8-cap, why-lines, email safety)."
  echo "  All new Loom A1-A6 changes land on top as incremental patch — no restructure, no forced rewrite."
  echo "  Q1 B mapping: gate dates are per-issue customfield_11067 (Code Complete), 35863 (Commit Gate), 35864 (Promotion Gate) via productService D34 + jiraFieldsConfig.json — team-scoped, not release-level Versions API."
  echo "  Q2 A matrix: RM+TPM for gate moves, PM/Admin/TPM/RM for Confluence writes — see shared/src/agentRuntime/hitl.ts D26 gate + scripts/loom/checks/check-d26.sh."
  echo ""
fi

# 5. PR plan (no push until authorised)
if [ "$JSON" -eq 0 ]; then
  echo "▶ PR plan (prepared, NOT pushed — awaiting authorisation)"
  echo "  Commits to be prepared (stacked, no force-push):"
  echo "    1) chore(a6): wire check-prompt-sync + check-rendered-output + smoke-harness + check-d26 into npm check + GHA required chain + Playwright helper (A6)"
  echo "    2) chore(d26): implement D26 approver matrix hitl.ts approve→execute for RM+TPM gate moves + PM/Admin/TPM/RM Confluence (Q2 A, Q1 B gate fields via productService)"
  echo "    3) chore(a4): worktree lifecycle inventory + safe-retirement rules (A4)"
  echo "    4) chore(a3): docs hygiene audit inventory 16 audit artifacts + docs-hygiene script + report (A3)"
  echo "    5) feat(a1): natural-language Plan mode context + skill + loom.md integration (A1)"
  echo "    6) feat(a2): generalized semantic ambiguity rule + one-shot integration (A2)"
  echo "    7) chore(a5): GitHub alignment inventory + PR plan doc (A5, Q1 B mapping)"
  echo "    8) test(e2e): E2E 13-28 acceptance + re-execution results (28/28, A6 wiring evidence)"
  echo "  Target branch: $BRANCH → base: main (via gh pr create --draft or merge-lead per weave.mdc Stage 10)"
  echo "  Push command (DO NOT RUN until master authorises): git push -u origin $BRANCH"
  echo "  PR create (after push): gh pr create --draft --title 'loom: operational completion A1-A6 + D26 (28 E2E)' --body '...evidence...' --base main"
  echo "  Constraints: no force-push, no secret exposure (harness/mcp.json stays \${env:*}, not literal PAT), blocked_d26 preserved for unauthorized roles."
  echo ""
  echo "github-inventory PASS (read-only, PR plan prepared, no push)"
else
  # JSON mode minimal
  echo "{\"branch\":\"$BRANCH\",\"sha\":\"$SHA_SHORT\",\"ahead_behind\":\"$AHEAD_BEHIND\",\"remote\":\"$REMOTE_URL\",\"dirty\":$(echo "$STATUS_PORCELAIN" | wc -l | tr -d ' ')}"
fi
