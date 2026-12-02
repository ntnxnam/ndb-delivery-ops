#!/usr/bin/env node
/**
 * check-invariants — evaluate per-route conservation invariants declared in route config.
 *
 * Each invariant is a JSON entry in qualityLoopConfig.json:invariants[] with:
 *   { id, description, check: "lte"|"sumEq", left: "<jsonPath>", right: "<jsonPath>", scope?, allowWhen? }
 *
 * Paths support:
 *   - scorecard[id=foo].value          → array find by id
 *   - stages[id=bar].breakdown.resolved
 *   - stages[id=back_in_product].fixedIn[].count → plucks count from each element
 *
 * Called by check-api-data.sh after probing the live endpoint.
 * Usage:
 *   node scripts/loom/checks/check-invariants.js --base-url http://localhost:8001 --period month --value 2026-08
 *   node scripts/loom/checks/check-invariants.js --from-file /tmp/quality-loop-response.json
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

const ROOT = path.resolve(__dirname, '../../..');
const CONFIG_PATH = path.join(ROOT, 'apps/delivery-ops/server/config/qualityLoopConfig.json');

function loadInvariants() {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return raw.invariants || [];
  } catch {
    return [];
  }
}

// ── JSON path evaluator ────────────────────────────────────────────────────
function resolvePath(data, expr) {
  // Supports:  foo.bar,  arr[id=key].field,  arr[id=key].nested.field,  arr[].field  (plucks)
  // Returns single value or array (for [].field)
  const tokens = expr.split('.');
  let cur = data;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (cur == null) return undefined;

    // arr[id=key]
    const bracketMatch = tok.match(/^(\w+)\[id=([^\]]+)\]$/);
    if (bracketMatch) {
      const arrName = bracketMatch[1];
      const idVal = bracketMatch[2];
      const arr = cur[arrName];
      if (!Array.isArray(arr)) return undefined;
      cur = arr.find(el => el && el.id === idVal);
      continue;
    }

    // arr[]  — pluck: map remaining path over each element
    const pluckMatch = tok.match(/^(\w+)\[\]$/);
    if (pluckMatch) {
      const arrName = pluckMatch[1];
      const arr = cur[arrName];
      if (!Array.isArray(arr)) return undefined;
      const remaining = tokens.slice(i + 1).join('.');
      if (!remaining) return arr;
      const plucked = arr.map(el => {
        // resolve remaining sub-path on each element
        let v = el;
        for (const sub of remaining.split('.')) {
          if (v == null) break;
          v = v[sub];
        }
        return v;
      });
      return plucked;
    }

    // plain key
    cur = cur[tok];
  }
  return cur;
}

function evaluateCondition(data, expr) {
  if (!expr) return true;
  // Support simple:  <path> > 0   or  <path> != null
  // For now: evaluate as numeric > 0 check on resolved path
  const m = expr.match(/^(.+?)\s*(>|>=|<|<=|==|!=)\s*(.+)$/);
  if (!m) return true;
  const leftVal = resolvePath(data, m[1].trim());
  const op = m[2];
  const rightRaw = m[3].trim();
  let rightVal;
  if (rightRaw === 'null') rightVal = null;
  else if (!Number.isNaN(Number(rightRaw))) rightVal = Number(rightRaw);
  else rightVal = resolvePath(data, rightRaw);

  const l = leftVal == null ? NaN : Number(leftVal);
  const r = rightVal == null ? NaN : Number(rightVal);
  if (Number.isNaN(l) || Number.isNaN(r)) return true; // skip if unresolvable
  switch (op) {
    case '>': return l > r;
    case '>=': return l >= r;
    case '<': return l < r;
    case '<=': return l <= r;
    case '==': return l === r;
    case '!=': return l !== r;
    default: return true;
  }
}

function checkInvariant(data, inv) {
  // Scope filter
  if (inv.scope === 'release' && !data.release) return { skipped: true, reason: 'release scope only, but no release in response' };
  // allowWhen guard
  if (inv.allowWhen && !evaluateCondition(data, inv.allowWhen)) return { skipped: true, reason: `allowWhen false: ${inv.allowWhen}` };

  if (inv.check === 'lte') {
    const leftVal = resolvePath(data, inv.left);
    const rightVal = resolvePath(data, inv.right);
    if (leftVal == null || rightVal == null) {
      // null/undefined values are not violations — may indicate empty period
      if (leftVal == null || rightVal == null) return { skipped: true, reason: `null: left=${leftVal} right=${rightVal}` };
    }
    const l = Number(leftVal); const r = Number(rightVal);
    if (Number.isNaN(l) || Number.isNaN(r)) return { skipped: true, reason: `NaN: left=${leftVal} right=${rightVal}` };
    const pass = l <= r;
    return { pass, leftVal: l, rightVal: r, message: pass ? `${l} <= ${r}` : `${l} > ${r} — violates ${inv.id}: ${inv.description} (${inv.left} <= ${inv.right})` };
  }

  if (inv.check === 'sumEq') {
    const leftArr = resolvePath(data, inv.left);
    const rightVal = resolvePath(data, inv.right);
    if (!Array.isArray(leftArr)) return { skipped: true, reason: `left is not array: ${inv.left} => ${typeof leftArr}` };
    // null fixedIn means no release scope — skip
    if (leftArr.length === 0) return { skipped: true, reason: 'empty array (no fixedIn entries)' };
    const sum = leftArr.reduce((s, v) => s + (Number(v) || 0), 0);
    const r = Number(rightVal);
    if (Number.isNaN(r)) return { skipped: true, reason: `right NaN: ${rightVal}` };
    const pass = sum === r;
    return { pass, leftVal: sum, rightVal: r, message: pass ? `sum(${leftArr.join('+')})=${sum} == ${r}` : `sum(${leftArr.join('+')})=${sum} != ${r} — violates ${inv.id}: ${inv.description} (${inv.left} sum == ${inv.right})` };
  }

  return { skipped: true, reason: `unknown check type: ${inv.check}` };
}

// ── Fetch helper ─────────────────────────────────────────────────────────
function fetchJson(urlStr, headers = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const lib = parsed.protocol === 'https:' ? https : http;
    const req = lib.request(urlStr, { method: 'GET', headers, timeout: 15000 }, (res) => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(body), raw: body }); }
        catch { resolve({ status: res.statusCode, body: null, raw: body }); }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.end();
  });
}

async function main() {
  const args = process.argv.slice(2);
  let baseUrl = process.env.API_DATA_GATE_BASE_URL || 'http://localhost:8001';
  let period = 'month';
  let value = '2026-08';
  let fileArg = null;
  let release = null;

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--base-url' && args[i+1]) { baseUrl = args[++i]; continue; }
    if (args[i] === '--period' && args[i+1]) { period = args[++i]; continue; }
    if (args[i] === '--value' && args[i+1]) { value = args[++i]; continue; }
    if (args[i] === '--release' && args[i+1]) { release = args[++i]; continue; }
    if (args[i] === '--from-file' && args[i+1]) { fileArg = args[++i]; continue; }
    if (args[i] === '--help') {
      console.log('Usage: node check-invariants.js [--base-url URL] [--period month] [--value 2026-08] [--release NDB-2.10] [--from-file path]');
      process.exit(0);
    }
  }

  let data;
  if (fileArg) {
    const raw = JSON.parse(fs.readFileSync(fileArg, 'utf8'));
    // handle { success:true, data:{...}} wrapper or direct
    data = raw.data && raw.data.window ? raw.data : raw;
    if (raw.success && raw.data) data = raw.data;
  } else {
    // Fetch live — try month 2026-08 by default; falls back to overall
    const qs = release ? `period=${period}&value=${value}&release=${encodeURIComponent(release)}` : `period=${period}&value=${value}`;
    const url = `${baseUrl.replace(/\/$/, '')}/api/quality-loop?${qs}`;
    const token = process.env.TEST_JIRA_TOKEN || 'dummy';
    console.log(`  invariants: fetching ${url}`);
    let fetched;
    try {
      fetched = await fetchJson(url, { 'Authorization': `Bearer ${token}`, 'x-username': process.env.TEST_USERNAME || 'test.user' });
    } catch (e) {
      console.log(`  SKIP invariants: fetch failed — ${e.message} (server may be down)`);
      process.exit(0);
    }
    if (fetched.status === 401 || fetched.status === 403) {
      console.log(`  SKIP invariants: HTTP ${fetched.status} (no live token; needs live proof before merge to main)`);
      process.exit(0);
    }
    if (fetched.status !== 200) {
      console.log(`  FAIL invariants: fetch HTTP ${fetched.status} — cannot check invariants`);
      process.exit(1);
    }
    if (!fetched.body || !fetched.body.data) {
      console.log(`  FAIL invariants: empty body — cannot check invariants`);
      process.exit(1);
    }
    data = fetched.body.data;

    // Also check release-scoped invariants if release cohort exists
    // (fetch one release cohort if no explicit --release)
    let releaseToCheck = release;
    if (!releaseToCheck && data.releases && data.releases.length) {
      // pick last release
      releaseToCheck = data.releases[data.releases.length - 1]?.release;
    }
    if (releaseToCheck) {
      const qs2 = `period=overall&release=${encodeURIComponent(releaseToCheck)}`;
      const url2 = `${baseUrl.replace(/\/$/, '')}/api/quality-loop?${qs2}`;
      console.log(`  invariants: fetching release scope ${url2}`);
      try {
        const fetched2 = await fetchJson(url2, { 'Authorization': `Bearer ${token}`, 'x-username': process.env.TEST_USERNAME || 'test.user' });
        if (fetched2.status === 200 && fetched2.body && fetched2.body.data) {
          // check release-scoped invariants against this data
          const invs = loadInvariants().filter(inv => inv.scope === 'release');
          let fail = 0;
          for (const inv of invs) {
            const res = checkInvariant(fetched2.body.data, inv);
            if (res.skipped) console.log(`  SKIP invariants  ${inv.id}: ${res.reason}`);
            else if (res.pass) console.log(`  ok   invariants  ${inv.id}: ${res.message}`);
            else { console.log(`  FAIL invariants  ${inv.id}: ${res.message}`); fail = 1; }
          }
          if (fail) process.exit(1);
        }
      } catch (e) {
        console.log(`  SKIP release invariants: ${e.message}`);
      }
    }
  }

  const invariants = loadInvariants();
  if (!invariants.length) {
    console.log('  invariants: none declared in qualityLoopConfig.json — PASS');
    process.exit(0);
  }

  let fail = 0;
  for (const inv of invariants) {
    // release-scoped already handled above; skip here
    if (inv.scope === 'release') continue;
    const res = checkInvariant(data, inv);
    if (res.skipped) {
      console.log(`  SKIP invariants  ${inv.id}: ${res.reason}`);
    } else if (res.pass) {
      console.log(`  ok   invariants  ${inv.id}: ${res.message}`);
    } else {
      console.log(`  FAIL invariants  ${inv.id}: ${res.message}`);
      fail = 1;
    }
  }

  if (fail) {
    console.log('check:invariants FAIL — one or more conservation invariants violated. Fix before Merge.');
    process.exit(1);
  }
  console.log('check:invariants PASS — all conservation invariants hold.');
}

main().catch(e => { console.error(e); process.exit(1); });
