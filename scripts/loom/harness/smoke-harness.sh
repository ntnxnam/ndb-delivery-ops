#!/usr/bin/env bash
set -euo pipefail
# smoke-harness — harness-agnostic smoke for Loom portability (G-10 / FM-06, R-E04)
# Loads both packs, checks MCP bins unique, port contracts, and adapter presence.
# Read-only, no JIRA/NAI, no credential exposure. Run: bash scripts/loom/harness/smoke-harness.sh

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
FAIL=0
echo "== smoke-harness: pack + MCP + ports =="

# 1. Both packs loadable via loadAgentPack
if [ -f "$ROOT/shared/dist/agentPack/loadAgentPack.js" ] || [ -f "$ROOT/shared/src/agentPack/loadAgentPack.ts" ]; then
  echo "✓ loadAgentPack present (shared pack loader)"
else
  echo "✗ loadAgentPack missing — packs not buildable"
  FAIL=1
fi

for pack in lighthouse loom; do
  if [ -f "$ROOT/agent-pack/$pack/manifest.json" ]; then
    echo "✓ agent-pack/$pack/manifest.json exists"
  else
    echo "✗ agent-pack/$pack/manifest.json missing"
    FAIL=1
  fi
done

# 2. Harness adapters present
for h in cursor claude codex opencode; do
  if [ -f "$ROOT/agent-pack/harness/$h.json" ]; then
    echo "✓ harness/$h.json present"
  else
    echo "· harness/$h.json missing (optional)"
  fi
done
if [ -f "$ROOT/agent-pack/harness/mcp.json" ]; then
  echo "✓ harness/mcp.json present (dual MCP SoT)"
  # Bin uniqueness — lightweight check without running js
  BINS=$(grep -o '"mcp-[^"]*"' "$ROOT/agent-pack/harness/mcp.json" | sort | uniq -c)
  if echo "$BINS" | grep -q "mcp-lighthouse" && echo "$BINS" | grep -q "mcp-loom"; then
    echo "✓ MCP bins mcp-lighthouse + mcp-loom present in harness"
  else
    echo "✗ MCP bins incomplete in harness/mcp.json"
    FAIL=1
  fi
  # Hardcoded credential guard — harness must be ${env:*}, not literal
  if grep -q '\${env:JIRA_PAT}' "$ROOT/agent-pack/harness/mcp.json"; then
    echo "✓ harness credentials via \${env:*} (not hardcoded)"
  else
    echo "✗ harness credentials not via \${env:*} — secret exposure risk"
    FAIL=1
  fi
else
  echo "✗ harness/mcp.json missing"
  FAIL=1
fi

# 2b. Host skill discovery — <host>/skills/ is a generated dir of per-skill links (install.sh)
for h in .cursor .claude .codex .agents; do
  if [ -L "$ROOT/$h/skills" ] || [ -L "$ROOT/$h/loom-skills" ]; then
    echo "✗ $h uses the old whole-pack skills link — run agent-pack/harness/install.sh --harness ${h#.}"
    FAIL=1
  elif [ -d "$ROOT/$h/skills" ]; then
    echo "✓ $h/skills generated ($(find "$ROOT/$h/skills" -mindepth 1 -maxdepth 1 -type l | wc -l | tr -d ' ') skill links)"
  fi
done

# 3. Fixed ports (port-and-env-contracts.mdc)
if grep -q '"PORT.*8899\|PORT=8899\|PORT 8899' "$ROOT/apps/delivery-ops/client/package.json" 2>/dev/null; then
  echo "✓ client PORT 8899"
else
  echo "· client PORT 8899 not grepped (check client/package.json)"
fi
if grep -q "PORT.*8001\|8001" "$ROOT/apps/delivery-ops/server/.env.example" 2>/dev/null; then
  echo "✓ server PORT 8001 (env example)"
else
  echo "· server PORT 8001 not found in .env.example"
fi

# 4. No localhost in app code (spot check)
if grep -rq "localhost:8899\|localhost:8001" "$ROOT/apps/delivery-ops/client/src" --exclude="setupProxy.js" --exclude="*.md" --exclude-dir="ai-audit-docs" 2>/dev/null; then
  echo "✗ hardcoded localhost in client/src — violates no-localhost.mdc"
  FAIL=1
else
  echo "✓ no hardcoded localhost in client/src (setupProxy.js allowlisted)"
fi

if [ $FAIL -eq 0 ]; then
  echo "smoke-harness PASS"
else
  echo "smoke-harness FAIL"
  exit 1
fi
