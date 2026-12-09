#!/usr/bin/env bash
set -euo pipefail
# check-prompt-sync — canonical prompt ↔ JS mirror sync per ai-config-sync.mdc + G-08 / FM-06
# Fails if canonical and JS diverge on the NEVER rule (ticket summary enforcement).

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
CANON="$ROOT/agent-pack/lighthouse/prompts/production/release-health-briefing.md"
MIRROR="$ROOT/apps/delivery-ops/server/services/naiService.js"
FAIL=0
NEEDLE="NEVER output \[KEY\] without its <summary>"

echo "== check-prompt-sync: canonical ↔ JS mirror =="

for f in "$CANON" "$MIRROR"; do
  if grep -q "$NEEDLE" "$f"; then
    echo "✓ $(basename "$f") contains NEVER rule"
  else
    echo "✗ $(basename "$f") MISSING NEVER rule — prompt skew will regress (G-08/FM-06)"
    FAIL=1
  fi
done

# Normalized diff of the NEVER block (canonical vs JS) — fail if JS block missing or grossly divergent
# We compare presence, not byte identity, because JS escapes markdown differently.
if grep -q "Format is exactly.*- \[KEY\].*<summary>.*—" "$CANON" && grep -q "Format is exactly.*- \[KEY\].*<summary>.*—" "$MIRROR"; then
  echo "✓ both contain Format line (exact NEVER block)"
else
  echo "✗ Format line mismatch — canonical and JS NEVER blocks diverge"
  FAIL=1
fi

# Optional: NAI_API_KEY canonical guard (ai-config-sync.mdc)
if grep -q "NAI_API_KEY" "$ROOT/shared/src/connectors/aiConnector.ts"; then
  echo "✓ aiConnector uses NAI_API_KEY (canonical)"
else
  echo "· aiConnector NAI guard skipped"
fi

if [ $FAIL -eq 0 ]; then
  echo "check-prompt-sync PASS"
else
  echo "check-prompt-sync FAIL — sync canonical and JS mirrors before merge"
  exit 1
fi
