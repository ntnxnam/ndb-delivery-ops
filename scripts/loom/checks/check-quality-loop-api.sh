#!/bin/bash
# Weave check: Test quality-loop API for all periods using .env PAT
# Usage: bash scripts/loom/checks/check-quality-loop-api.sh
set -e
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
ENV_FILE="$ROOT/apps/delivery-ops/server/.env"
if [ ! -f "$ENV_FILE" ]; then echo "Missing $ENV_FILE"; exit 1; fi
JIRA_PAT=$(grep "^JIRA_PAT=" "$ENV_FILE" | cut -d= -f2 | tr -d '"' | tr -d "'")
if [ -z "$JIRA_PAT" ]; then echo "JIRA_PAT not in .env"; exit 1; fi
BASE="http://localhost:8001"
PASS=0; FAIL=0
for p in "period=overall" "period=year&value=FY27" "period=quarter&value=FY27-Q2" "period=month&value=2026-11"; do
  echo "→ Testing $p"
  RES=$(curl -s "$BASE/api/quality-loop?$p" -H "Authorization: Bearer $JIRA_PAT" -H "X-Username: namratha.singh" --max-time 20)
  if echo "$RES" | grep -q '"success":true'; then
    echo "  PASS"
    PASS=$((PASS+1))
    # Check QI and oncallByRelease present for FY27
    if echo "$p" | grep -q "FY27"; then
      echo "$RES" | python3 -c "
import sys,json
d=json.load(sys.stdin)
data=d['data']
shipped=[s for s in data['stages'] if s['id']=='shipped'][0]
assert shipped['breakdown']['qi'] is not None, 'QI missing'
assert 'oncallByRelease' in data, 'oncallByRelease missing'
assert 'byTime' in data['oncallByRelease'], 'byTime missing'
print('  QI', shipped['breakdown']['qi'], 'oncallByRelease', len(data['oncallByRelease']['byRelease']), 'byTime', data['oncallByRelease']['byTime']['label'])
" 2>&1 | head -5
    fi
  else
    echo "  FAIL: $RES" | head -c 500
    FAIL=$((FAIL+1))
  fi
done
echo "Done: $PASS pass, $FAIL fail"
[ "$FAIL" -eq 0 ] || exit 1
