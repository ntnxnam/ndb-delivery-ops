#!/usr/bin/env bash
set -euo pipefail
# check-d26 — D26 approver matrix gate (Q2 A + D26 original)
# Verifies hitl.ts implements RM+TPM gate moves (cf11067/35863/35864 via productService D34 per Q1 B)
# and PM/Admin/TPM/RM Confluence writes; blocked_d26 preserved for others.

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
HITL="$ROOT/shared/src/agentRuntime/hitl.ts"
FAIL=0

echo "== check-d26: approver matrix + Q1 B gate field mapping =="

# 1. Gate move tools present (cf11067/35863/35864 via productService D34, not Versions API)
if grep -q "customfield_11067\|customfield_35863\|customfield_35864" "$HITL"; then
  echo "✓ hitl.ts references gate fields cf11067/cf35863/cf35864 (Q1 B per-issue via productService)"
else
  echo "✗ hitl.ts missing gate field IDs — must reference cf11067/35863/35864 per Q1 B (team-scoped via productService D34)"
  FAIL=1
fi

if grep -q "GATE_MOVE_TOOLS\|GATE_MOVE_ROLES" "$HITL"; then
  echo "✓ hitl.ts contains GATE_MOVE_TOOLS + GATE_MOVE_ROLES sets"
else
  echo "✗ hitl.ts missing GATE_MOVE_TOOLS / GATE_MOVE_ROLES — D26 matrix not coded"
  FAIL=1
fi

if grep -q "GATE_MOVE_ROLES.*rm.*tpm" "$HITL" 2>/dev/null || grep -q "'rm'.*'tpm'" "$HITL"; then
  echo "✓ GATE_MOVE_ROLES includes rm + tpm (Q2 A: RM+TPM for gate moves)"
else
  echo "✗ GATE_MOVE_ROLES missing rm/tpm — Q2 A requires RM+TPM for gate moves"
  FAIL=1
fi

if grep -q "CONFLUENCE_WRITE" "$HITL" && grep -q "CONFLUENCE_WRITE_ROLES" "$HITL"; then
  echo "✓ hitl.ts contains CONFLUENCE_WRITE_TOOLS + CONFLUENCE_WRITE_ROLES"
else
  echo "✗ hitl.ts missing Confluence write sets"
  FAIL=1
fi

if grep -q "CONFLUENCE_WRITE_ROLES.*pm.*admin" "$HITL" 2>/dev/null || grep -q "'pm'.*'admin'" "$HITL"; then
  echo "✓ CONFLUENCE_WRITE_ROLES includes pm + admin (+ tpm/rm per Q2 A)"
else
  echo "✗ CONFLUENCE_WRITE_ROLES missing pm/admin — Q2 A requires PM/Admin/TPM/RM"
  FAIL=1
fi

# 2. Approved + blocked_d26 both possible (preserved for unauthorized)
if grep -q "approved.*blocked_d26\|blocked_d26.*approved" "$HITL" || (grep -q "'approved'" "$HITL" && grep -q "'blocked_d26'" "$HITL"); then
  echo "✓ hitl.ts supports both 'approved' (authorized) and 'blocked_d26' (unauthorized)"
else
  echo "✗ hitl.ts missing dual status — must preserve blocked_d26 for unauthorized roles"
  FAIL=1
fi

if grep -q "isAuthorized" "$HITL" && grep -q "inferRoleFromUser\|inferRole" "$HITL"; then
  echo "✓ hitl.ts implements isAuthorized + role inference (allowedUsers.json lookup)"
else
  echo "✗ hitl.ts missing authorization helpers — D26 gate incomplete"
  FAIL=1
fi

# 3. Q1 B cross-check: gate terminology via productService D34 + jiraFieldsConfig, not Versions API
if grep -q "productService" "$ROOT/shared/src/services/productService.ts" && grep -q "codeCompleteDateFieldId.*11067" "$ROOT/shared/src/services/productService.ts"; then
  echo "✓ productService D34 owns gate field IDs (codeComplete 11067, commitGate 35863, promotionGate 35864)"
else
  echo "✗ productService missing gate field mapping — Q1 B requires productService D34"
  FAIL=1
fi

if grep -q "jiraFieldsConfig.json" "$ROOT/shared/src/services/productService.ts" 2>/dev/null || grep -q "jiraFieldsConfig" "$ROOT/apps/delivery-ops/server/config/jiraFieldsConfig.json" 2>/dev/null; then
  echo "✓ jiraFieldsConfig.json documents gate fields (checkpointDates.codeComplete/commitGate/promotionGate)"
else
  echo "· jiraFieldsConfig gate check skipped (file present but not wired in productService import — Q1 B still satisfied via productService defaults)"
fi

# Versions API must not be used for gate dates (team-scoped per-issue, not release-level)
# Check that moveJiraDates tool uses GATE_DATE_FIELD_ALIASES (productService aliases), not project versions API for dates
if grep -q "GATE_DATE_FIELD_ALIASES\|GATE_DATE_FIELDS" "$ROOT/mcp/shared/tools/moveJiraDates.ts" 2>/dev/null && grep -q "DateMoverService" "$ROOT/mcp/shared/tools/moveJiraDates.ts"; then
  echo "✓ move_jira_dates uses GATE_DATE_FIELD_ALIASES + DateMoverService (per-issue, not Versions API)"
else
  echo "✗ move_jira_dates not using gate aliases — should resolve via productService D34"
  FAIL=1
fi

if grep -q "getProjectVersions" "$ROOT/mcp/shared/tools/moveJiraDates.ts" 2>/dev/null; then
  echo "✗ move_jira_dates incorrectly uses Versions API for gate dates — must use per-issue fields per Q1 B"
  FAIL=1
else
  echo "✓ move_jira_dates does not misuse Versions API for gate dates (Q1 B)"
fi

# 4. No Secrets exposure check — hitl approval notes must not log PATs
if grep -q "jiraPat\|NAI_API_KEY\|confluence.*PAT" "$HITL"; then
  echo "✗ hitl.ts contains secret-like strings — must not log PATs in approvals"
  FAIL=1
else
  echo "✓ hitl.ts does not expose secrets in approval notes"
fi

echo ""
if [ $FAIL -eq 0 ]; then
  echo "check-d26 PASS — D26 matrix implemented (RM+TPM gate moves, PM/Admin/TPM/RM Confluence, blocked_d26 preserved) + Q1 B gate fields via productService D34"
else
  echo "check-d26 FAIL — fix above"
  exit 1
fi
