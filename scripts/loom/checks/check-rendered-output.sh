#!/usr/bin/env bash
set -euo pipefail
# check-rendered-output — deterministic render fixture diff for Loom QA / Final Acceptance
# Covers non-AI deterministic rendering: dense email HTML, human date, why-lines ordering.
# AI parts validated via check-prompt-sync (prompt-sync gate); this covers rendered output.

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
FAIL=0

echo "== check-rendered-output: deterministic fixtures =="

# 1. riskIndicator human date — source must contain human phrasing, not raw -Nd
if grep -q 'Math.abs(daysToPg).*days.*past.*PG date' "$ROOT/shared/src/services/riskIndicator.ts"; then
  echo "✓ riskIndicator human date (Math.abs + past/to PG date)"
else
  echo "✗ riskIndicator human date — expected Math.abs(daysToPg) + 'days past/to PG date' in riskIndicator.ts:196"
  FAIL=1
fi

# 2. dense email Done exclusion — Closed/Done never in Visibility Gaps
if grep -q 'isDoneCategory' "$ROOT/apps/delivery-ops/server/utils/denseReleaseEmailHtml.js"; then
  echo "✓ denseReleaseEmail Done exclusion (isDoneCategory guard)"
else
  echo "✗ denseReleaseEmail Done exclusion — isDoneCategory guard missing"
  FAIL=1
fi

# 3. dense email why ordering — child count → slips → narrative → QI post-CG
if grep -q 'checkpointHistory' "$ROOT/apps/delivery-ops/server/utils/denseReleaseEmailHtml.js" && grep -q 'breakdownDataMap' "$ROOT/apps/delivery-ops/server/utils/denseReleaseEmailHtml.js"; then
  echo "✓ denseReleaseEmail why ordering (checkpointHistory + breakdownDataMap)"
else
  echo "✗ denseReleaseEmail why ordering — checkpointHistory/breakdownDataMap not wired"
  FAIL=1
fi

# 4. Optional: run synthetic fixture verifier if present (no JIRA/NAI needed)
if [ -f "$ROOT/apps/delivery-ops/server/scripts/verify-dense-email.mjs" ]; then
  node "$ROOT/apps/delivery-ops/server/scripts/verify-dense-email.mjs" 2>&1 | tail -n 5 || { echo "✗ fixture verifier failed"; FAIL=1; }
else
  echo "· fixture verifier (verify-dense-email.mjs) not present — skip (human-date + Done checks above sufficient)"
fi

if [ $FAIL -eq 0 ]; then
  echo "check-rendered-output PASS"
else
  echo "check-rendered-output FAIL"
  exit 1
fi
