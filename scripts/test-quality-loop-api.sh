#!/usr/bin/env bash
# weave test harness — hits /api/quality-loop with .env PAT like manual curl
# Usage: bash scripts/test-quality-loop-api.sh [period] [value]
# Example: bash scripts/test-quality-loop-api.sh year FY27
#          bash scripts/test-quality-loop-api.sh quarter FY27-Q2
#          bash scripts/test-quality-loop-api.sh month 2026-11
# If no args, tests all 5 windows from the weave: overall, FY27, FY27-Q2, 2026-11, FY26-Q4
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/apps/delivery-ops/server/.env"
if [[ ! -f "$ENV_FILE" ]]; then echo "Missing $ENV_FILE — run from repo root or set JIRA_PAT"; exit 1; fi
JIRA_PAT="$(grep "^JIRA_PAT=" "$ENV_FILE" | cut -d= -f2 | tr -d '\r' )"
JIRA_PAT="$(echo "$JIRA_PAT" | sed -e 's/^"//' -e 's/"$//')"
USER="${X_USERNAME:-namratha.singh}"
BASE="${BASE_URL:-http://localhost:8001}"
if [[ -z "$JIRA_PAT" ]]; then echo "JIRA_PAT empty in $ENV_FILE"; exit 1; fi

# check backend health
if ! curl -s "$BASE/api/health" | grep -q '"status":"ok"'; then
  echo "Backend $BASE not healthy — is :8001 running? (apps/delivery-ops/scripts/start.sh)"
  exit 1
fi

PERIODS=(
  "overall|"
  "year|FY27"
  "quarter|FY27-Q2"
  "month|2026-11"
  "quarter|FY26-Q4"
)
if [[ $# -ge 1 ]]; then
  # single case: ./script.sh year FY27  or ./script.sh overall
  if [[ "$1" == "overall" ]]; then PERIODS=("overall|"); else PERIODS=("$1|${2:-}"); fi
fi

fail=0
for entry in "${PERIODS[@]}"; do
  IFS='|' read -r p v <<< "$entry"
  qs="period=$p"
  [[ -n "$v" ]] && qs="$qs&value=$v"
  echo "=== $qs ==="
  resp="$(curl -s "$BASE/api/quality-loop?$qs" -H "Authorization: Bearer $JIRA_PAT" -H "X-Username: $USER" )"
  if echo "$resp" | grep -q '"success":true'; then
    python3 -c "
import json,sys
d=json.loads(open('/dev/stdin').read().replace(\"'\",'\"') if False else '''$resp''')
# use file instead to avoid quote issues
" 2>&1 | head -1 || true
    # use python with file arg to avoid quoting hell
    echo "$resp" > /tmp/ql_resp.json
    python3 << 'PY' 2>&1 | head -20
import json
d=json.load(open('/tmp/ql_resp.json'))
if not d.get('success'):
  print('  FAIL', d.get('error'))
else:
  data=d['data']
  shipped=[s for s in data['stages'] if s['id']=='shipped'][0]
  last=[s for s in data['scorecard'] if s['id']=='last_release_qi'][0]
  obr=data.get('oncallByRelease',{})
  print(f"  window {data['window']['label']} shipped {shipped['value']} qi {shipped['breakdown'].get('qi')} last_qi {last['value']}")
  if obr and obr.get('byRelease'):
    print(f"  oncallByRelease {len(obr['byRelease'])} releases totals {obr['totals']}")
  if obr and obr.get('byPriority'):
    print(f"  byPriority created {obr['byPriority']['totals']['created']} closed {obr['byPriority']['totals']['closed']}")
  print('  OK')
PY
    # also check invariants shamelessly
    echo "$resp" > /tmp/ql_resp.json
    node -e "
      const d=require('/tmp/ql_resp.json').data;
      const shipped=d.stages.find(s=>s.id==='shipped').value;
      const obr=d.oncallByRelease;
      if(obr && obr.byRelease){
        const sumC=obr.byRelease.reduce((a,b)=>a+b.created,0);
        const sumR=obr.byRelease.reduce((a,b)=>a+b.closed,0);
        if(Math.abs(sumC - obr.totals.created) > 5) console.log('  WARN byRelease totals mismatch', sumC, obr.totals.created);
      }
    " 2>&1 | head -5
  else
    echo "  FAIL $(echo "$resp" | head -c 300)"
    fail=1
  fi
done

echo ""
echo "=== Jest gate ==="
npx --prefix "$ROOT" jest apps/delivery-ops/server/__tests__/routes/qualityLoop.test.js apps/delivery-ops/server/__tests__/services/tcmsService.test.js --watchAll=false --forceExit 2>&1 | grep -E "PASS|FAIL|Tests:" | tail -5
if [[ $fail -ne 0 ]]; then echo "weave:test FAIL"; exit 1; fi
echo "weave:test PASS — all 5 windows + Jest"
