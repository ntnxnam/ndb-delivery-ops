#!/usr/bin/env bash
set -euo pipefail
# docs-hygiene — repo/docs hygiene audit (A3, R-E01 / G-08 / FM-06)
# Inventory audit artifacts (16 baseline + extras), verify links, detect stale/duplicates.
# Read-only, no secrets, no restructure. Run: bash scripts/loom/docs/docs-hygiene.sh [--report path]

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
REPORT="${1:-$ROOT/docs/audit-loom-2026-12-09/LOOM_DOCS_HYGIENE.md}"
if [[ "${1:-}" == "--report" ]]; then REPORT="$2"; fi

echo "== docs-hygiene: inventory + link + stale audit =="
FAIL=0

# 1. Audit artifact inventory — 16 baseline + extras (challenge 6)
BASELINE=(
  "LOOM_INTENTION.md"
  "LOOM_CURRENT_ARCHITECTURE.md"
  "LOOM_CAPABILITY_MATRIX.md"
  "LOOM_AGENT_INVENTORY.md"
  "LOOM_MCP_AND_CONNECTOR_INVENTORY.md"
  "LOOM_HARNESS_COMPATIBILITY.md"
  "LOOM_INTENTION_GAP_REGISTER.md"
  "LOOM_TARGET_ARCHITECTURE.md"
  "LOOM_REMEDIATION_BACKLOG.md"
  "LOOM_AUDIT_SUMMARY.md"
  "LOOM_HISTORICAL_COVERAGE.md"
  "LOOM_OPERATIONAL_MATURITY.md"
  "LOOM_FAILURE_MODE_ANALYSIS.md"
  "LOOM_E2E_ACCEPTANCE.md"
  "LOOM_E2E_TEST_RESULTS.md"
  "LOOM_REMEDIATION_PLAN.md"
)
EXTRAS=(
  "LOOM_HISTORICAL_INVENTORY.md"
  "LOOM_REMEDIATION_DASHBOARD.md"
  "LOOM_REMEDIATION_EXECUTION_REPORT.md"
  "LOOM_FEEDBACK_REGISTER.md"
)
AUDIT_DIR="$ROOT/docs/audit-loom-2026-12-09"
echo "▶ audit artifact inventory (16 baseline + 4 extras = 20 expected)"
MISSING=0
for f in "${BASELINE[@]}"; do
  if [ -f "$AUDIT_DIR/$f" ]; then echo "  ✓ baseline $f"; else echo "  ✗ missing baseline $f"; FAIL=1; MISSING=1; fi
done
for f in "${EXTRAS[@]}"; do
  if [ -f "$AUDIT_DIR/$f" ]; then echo "  ✓ extra $f"; else echo "  · extra $f not yet present (expected after WS0-WS5)"; fi
done
if [ "$MISSING" -eq 0 ]; then echo "✓ 16 baseline audit artifacts present"; fi
ACTUAL=$(ls -1 "$AUDIT_DIR"/*.md 2>/dev/null | wc -l | tr -d ' ')
echo "  actual $AUDIT_DIR count: $ACTUAL .md files"

# 2. Broader docs inventory
echo ""
echo "▶ broader docs inventory"
TOTAL_MD=$(find "$ROOT/docs" -type f -name "*.md" | wc -l | tr -d ' ')
TOTAL_FILES=$(find "$ROOT/docs" -type f | wc -l | tr -d ' ')
echo "  docs/ total files: $TOTAL_FILES, markdown: $TOTAL_MD"
PLANS_COUNT=$(ls -1 "$ROOT/docs/plans/" 2>/dev/null | wc -l | tr -d ' ')
echo "  docs/plans/ entries: $PLANS_COUNT (mirrors of ~/.opencode/plan/, per weave.mdc § Resumption)"
AUDIT_LEARNINGS_COUNT=$(grep -c "^## " "$ROOT/docs/ai-audit/LEARNINGS.md" 2>/dev/null || echo "0")
echo "  docs/ai-audit/LEARNINGS.md headed entries: $AUDIT_LEARNINGS_COUNT"
AGENT_PACK_RULES=$(ls -1 "$ROOT/agent-pack/loom/rules/"*.mdc 2>/dev/null | wc -l | tr -d ' ')
AGENT_PACK_CONTEXT=$(ls -1 "$ROOT/agent-pack/loom/context/"*.md 2>/dev/null | wc -l | tr -d ' ')
echo "  agent-pack/loom/rules: $AGENT_PACK_RULES .mdc, context: $AGENT_PACK_CONTEXT .md"

# 3. Stale / duplicate detection
echo ""
echo "▶ stale / duplicate detection (no restructure, audit only)"
# 3a. Check for stale apps/delivery-ops/docs refs (should be docs/ only)
if grep -r "apps/delivery-ops/docs" "$ROOT/agent-pack/skills" "$ROOT/agent-pack/rules" "$ROOT/agent-pack/context" 2>/dev/null | grep -v "redirect stub" | grep -v "Product docs already migrated" | grep -q .; then
  echo "  ✗ stale apps/delivery-ops/docs refs still present:"
  grep -rn "apps/delivery-ops/docs" "$ROOT/agent-pack/skills" "$ROOT/agent-pack/rules" "$ROOT/agent-pack/context" | grep -v "redirect stub" | grep -v "Product docs already migrated" | head -n 10
  FAIL=1
else
  echo "  ✓ no stale apps/delivery-ops/docs refs"
fi

# 3b. Duplicate docs: same basename in docs/ subdirs (e.g. README.md duplicates are expected per dir, but not two LOOM_*.md with same stem outside audit dir)
DUPES=$(find "$ROOT/docs" -type f -name "LOOM_*.md" | xargs -I{} basename {} | sort | uniq -d 2>/dev/null || true)
if [ -n "$DUPES" ]; then
  echo "  ✗ duplicate LOOM_*.md basenames outside audit dir:"
  echo "$DUPES" | head -n 20
  # duplicates in audit dir itself are expected to be unique; outside would be hygiene issue
  # check if dupes are outside audit dir
  OUTSIDE_DUPES=$(find "$ROOT/docs" -type f -name "LOOM_*.md" ! -path "*/audit-loom-2026-12-09/*" 2>/dev/null || true)
  if [ -n "$OUTSIDE_DUPES" ]; then echo "$OUTSIDE_DUPES"; FAIL=1; else echo "  · dupes only inside audit dir — expected"; fi
else
  echo "  ✓ no duplicate LOOM_*.md outside audit dir"
fi

# 3c. Plans hygiene — .gitkeep must exist, mirrors must be committed drafts not ephemeral journals
if [ -f "$ROOT/docs/plans/.gitkeep" ]; then echo "  ✓ docs/plans/.gitkeep present (R-E03 in-repo mirror)"; else echo "  ✗ docs/plans/.gitkeep missing — required for harness-switch resilience"; FAIL=1; fi
# No ephemeral ai-audit journals should be in docs/plans (they belong in apps/delivery-ops/client/src/components/ai-audit-docs/)
if ls "$ROOT/docs/plans/"*__weave-*.md 2>/dev/null | grep -q "ai-audit"; then echo "  ✗ ai-audit journal leaked into docs/plans (should be git rm after incorporate)"; FAIL=1; else echo "  ✓ docs/plans contains only plan mirrors, not leaked journals"; fi

# 4. Link integrity — docs-verify.sh + hub/guides
echo ""
echo "▶ link integrity (docs-verify + hub)"
if [ -f "$ROOT/scripts/lighthouse/docs/docs-verify.sh" ]; then
  if bash "$ROOT/scripts/lighthouse/docs/docs-verify.sh" 2>&1 | tail -n 20; then
    echo "  ✓ docs-verify PASS"
  else
    echo "  ✗ docs-verify FAIL — see above"
    FAIL=1
  fi
else
  echo "  · docs-verify.sh not found — skip"
fi
if [ -f "$ROOT/docs/index.html" ]; then echo "  ✓ docs/index.html hub present"; else echo "  ✗ docs/index.html missing"; FAIL=1; fi
if [ -f "$ROOT/docs/README.md" ]; then echo "  ✓ docs/README.md present"; else echo "  ✗ docs/README.md missing"; FAIL=1; fi

# 5. Agent-pack hygiene — every rule in manifest must exist, every context in manifest must exist
echo ""
echo "▶ agent-pack hygiene (manifest ↔ filesystem)"
for pack in lighthouse loom; do
  MANIFEST="$ROOT/agent-pack/$pack/manifest.json"
  if [ ! -f "$MANIFEST" ]; then echo "  · $pack manifest missing — skip"; continue; fi
  if grep -q "constitutionalRules" "$MANIFEST"; then
    MISSING_RULES=0
    for rule in $(node -e "const m=require('$MANIFEST'); console.log((m.constitutionalRules||[]).join('\n'))" 2>/dev/null); do
      # rules are relative to agent-pack/<pack>/ — manifest lists "rules/X.mdc", disk is agent-pack/<pack>/rules/X.mdc
      if [ ! -f "$ROOT/agent-pack/$pack/$rule" ] && [ ! -f "$ROOT/$rule" ]; then
        echo "  ✗ $pack manifest rule missing on disk: $rule (looked in agent-pack/$pack/$rule and $rule)"
        MISSING_RULES=1; FAIL=1
      fi
    done
    if [ "$MISSING_RULES" -eq 0 ]; then echo "  ✓ $pack manifest constitutionalRules all present on disk"; fi
  else
    echo "  · $pack manifest has no constitutionalRules — skip"
  fi
  # skills check: every skill path exists
  if grep -q '"skills"' "$MANIFEST"; then
    MISSING_SKILLS=0
    for spath in $(node -e "const m=require('$MANIFEST'); console.log((m.skills||[]).map(s=>s.path).join('\n'))" 2>/dev/null); do
      if [ ! -f "$ROOT/agent-pack/$pack/$spath" ] && [ ! -d "$ROOT/agent-pack/$pack/$spath" ]; then
        echo "  ✗ $pack manifest skill missing on disk: $spath"
        MISSING_SKILLS=1; FAIL=1
      fi
    done
    if [ "$MISSING_SKILLS" -eq 0 ]; then echo "  ✓ $pack manifest skills all present"; fi
  fi
done

echo ""
if [ $FAIL -eq 0 ]; then
  echo "docs-hygiene PASS — inventory 16 baseline + extras, no stale refs, no duplicate leakage, hub/guides present"
else
  echo "docs-hygiene FAIL — fix items above"
  exit 1
fi
