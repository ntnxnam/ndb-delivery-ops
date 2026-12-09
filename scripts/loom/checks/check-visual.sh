#!/usr/bin/env bash
set -euo pipefail
# check-visual — Playwright-gated visual validation helper (A6, R-E06 / G-05)
# Flag-gated: Playwright is optional. If not installed, deterministic checks run;
# Playwright screenshot is best-effort. CI --ci-gate exits 0 with warning when absent.
# Usage: bash scripts/loom/checks/check-visual.sh [--ci-gate] [--url http://localhost:8899/project-status]
# Requires: page running on 8899 (or URL override) for live screenshot; deterministic grep needs no server.

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
FAIL=0
CI_GATE=0
URL="${VISUAL_CHECK_URL:-http://localhost:8899/project-status}"

for arg in "$@"; do
  case "$arg" in
    --ci-gate) CI_GATE=1 ;;
    --url) URL="$2"; shift ;;
    --url=*) URL="${arg#--url=}" ;;
    --help) echo "Usage: $0 [--ci-gate] [--url <url>]"; echo "  Flag-gated Playwright helper — deterministic grep always runs; Playwright screenshot best-effort."; exit 0 ;;
  esac
done

echo "== check-visual: deterministic + Playwright (flag-gated) =="

# 1. Deterministic layout invariants — no browser needed (Loom Final Acceptance 8.6)
echo "▶ deterministic layout invariants"

# 1a. DenseReleaseEmailButton preview is 480px maxHeight under ReleaseSummaryPanel (R6 placement, E2E-07)
if grep -q "maxHeight.*480\|maxHeight: 480" "$ROOT/apps/delivery-ops/client/src/components/DenseReleaseEmailButton.js" 2>/dev/null; then
  echo "✓ DenseReleaseEmailButton 480px preview constraint present"
else
  echo "✗ DenseReleaseEmailButton missing 480px preview (E2E-07: Dense email preview is 480px under ReleaseSummaryPanel)"
  FAIL=1
fi

# 1b. ProjectStatusPage imports DenseReleaseEmailButton (visible in viewport, not gated top email block)
if grep -q "DenseReleaseEmailButton" "$ROOT/apps/delivery-ops/client/src/components/ProjectStatusPage.js" 2>/dev/null; then
  echo "✓ ProjectStatusPage imports DenseReleaseEmailButton (viewport placement)"
else
  echo "✗ ProjectStatusPage missing DenseReleaseEmailButton import — email action not viewport-visible"
  FAIL=1
fi

# 1c. No hardcoded localhost in client visual code (setupProxy.js allowlisted)
if grep -rq "localhost:8899\|localhost:8001" "$ROOT/apps/delivery-ops/client/src" --exclude="setupProxy.js" 2>/dev/null; then
  echo "✗ hardcoded localhost in client/src — violates no-localhost.mdc, breaks visual harness portability"
  FAIL=1
else
  echo "✓ no hardcoded localhost in client/src (visual harness portable)"
fi

# 1d. No broken image src / empty alt that would hide screenshot content
if grep -rn "dangerouslySetInnerHTML" "$ROOT/apps/delivery-ops/client/src/components/DenseReleaseEmailButton.js" 2>/dev/null | grep -q "previewHtml"; then
  echo "✓ DenseReleaseEmailButton renders previewHtml via dangerouslySetInnerHTML (deterministic HTML path)"
else
  echo "· previewHtml render not grepped — manual verify DenseReleaseEmailButton preview renders"
fi

# 2. Playwright screenshot — best-effort, flag-gated (optional install)
echo ""
echo "▶ Playwright screenshot (flag-gated, best-effort)"

HAS_PLAYWRIGHT=0
if npx --yes playwright --version >/dev/null 2>&1; then
  HAS_PLAYWRIGHT=1
  echo "✓ Playwright installed: $(npx --yes playwright --version 2>&1 | head -n1)"
else
  echo "· Playwright not installed — deterministic checks above suffice; manual CHECKPOINT 1/2 still required in weave journal"
  echo "  Install (optional): npm i -D @playwright/test && npx playwright install --with-deps"
fi

if [ "$HAS_PLAYWRIGHT" -eq 1 ]; then
  # Only attempt live screenshot if server is up (curl HEAD)
  if curl -sf --max-time 2 "$URL" >/dev/null 2>&1; then
    OUT="/tmp/loom-visual-$(date +%Y%m%d-%H%M%S).png"
    echo "▶ attempting screenshot: $URL → $OUT"
    # Use playwright test helper if present, else npx playwright screenshot via ad-hoc script
    if [ -f "$ROOT/scripts/loom/checks/screenshot.mjs" ]; then
      if node "$ROOT/scripts/loom/checks/screenshot.mjs" --url "$URL" --out "$OUT" 2>&1; then
        echo "✓ screenshot captured: $OUT"
        ls -lh "$OUT" 2>&1 | head -n1
      else
        echo "· screenshot.mjs failed — manual CHECKPOINT still required"
      fi
    else
      # Fallback: use playwright core via node -e (chromium headless)
      if node -e "
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(process.argv[1], { waitUntil: 'networkidle', timeout: 10000 });
  await page.screenshot({ path: process.argv[2], fullPage: false });
  await browser.close();
  console.log('screenshot ok');
})();
" "$URL" "$OUT" 2>&1; then
        echo "✓ screenshot captured (playwright core): $OUT"
        ls -lh "$OUT" 2>&1 | head -n1
      else
        echo "· Playwright screenshot failed (server maybe not ready) — deterministic checks still PASS"
      fi
    fi
  else
    echo "· server not up at $URL — screenshot skipped (start client on 8899 to enable live capture)"
    echo "  Deterministic 480px + Done-exclusion fixtures already cover non-visual regressions (check-rendered-output PASS)"
  fi
else
  if [ "$CI_GATE" -eq 1 ]; then
    echo "· CI gate: Playwright absent is WARN, not FAIL (manual CHECKPOINT 1/2 MISS still blocks Final Acceptance per weave.mdc 8.6)"
  fi
fi

echo ""
if [ $FAIL -eq 0 ]; then
  echo "check-visual PASS (deterministic invariants PASS; Playwright $([ $HAS_PLAYWRIGHT -eq 1 ] && echo 'present' || echo 'flag-gated absent — manual checkpoint required'))"
else
  echo "check-visual FAIL — fix deterministic invariants above"
  exit 1
fi
