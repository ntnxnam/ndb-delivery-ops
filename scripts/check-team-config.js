#!/usr/bin/env node
/**
 * Fail on direct teamBoardConfig.json reads outside canonical owners.
 * Enforces T-GUARD: every read goes through server/utils/teamConfig.js
 * loadTeamBoardConfig/saveTeamBoardConfig which honours TEAM_BOARD_CONFIG_PATH
 * and invalidates on save, or via productService. No direct require,
 * no own PRODUCT_CONFIG_PATH/loadJson of that file.
 *
 * Allowed owners:
 *   - apps/delivery-ops/server/utils/teamConfig.js (canonical shim)
 *   - shared/src/services/productService.ts (reads registry, env-aware)
 *   - shared/src/types/product.ts (type only, may reference name in docs)
 *
 * Forbidden anywhere else:
 *   - require(.*teamBoardConfig.json)
 *   - from.*teamBoardConfig.json (import)
 *   - readFileSync(.*teamBoardConfig.json)
 *   - PRODUCT_CONFIG_PATH = .*teamBoardConfig.json
 *   - loadJson(.*teamBoardConfig.json)
 *
 * Run: node scripts/check-team-config.js — wired into check:compile
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');

const FORBIDDEN = [
  { re: /require\s*\(\s*['"][^'"]*teamBoardConfig\.json['"]\s*\)/, msg: 'direct require teamBoardConfig.json — use loadTeamBoardConfig() from server/utils/teamConfig.js' },
  { re: /from\s+['"][^'"]*teamBoardConfig\.json['"]/, msg: 'direct import teamBoardConfig.json — use loadTeamBoardConfig() from server/utils/teamConfig.js' },
  { re: /readFileSync\s*\([^)]*teamBoardConfig\.json[^)]*\)/, msg: 'direct readFileSync teamBoardConfig.json — use loadTeamBoardConfig() from server/utils/teamConfig.js' },
  { re: /PRODUCT_CONFIG_PATH[^=]*=\s*[^;]*teamBoardConfig\.json/, msg: 'own PRODUCT_CONFIG_PATH to teamBoardConfig.json — use TEAM_CONFIG_PATH from server/utils/teamConfig.js' },
  { re: /loadJson\s*\([^)]*teamBoardConfig\.json[^)]*\)/, msg: 'own loadJson(teamBoardConfig.json) — use loadTeamBoardConfig() from server/utils/teamConfig.js' },
];

const ALLOWED = new Set([
  'apps/delivery-ops/server/utils/teamConfig.js',
  'shared/src/services/productService.ts',
  'shared/src/services/productService.js',
]);

const SCAN_DIRS = [
  path.join(REPO_ROOT, 'apps/delivery-ops/server'),
  path.join(REPO_ROOT, 'shared/src'),
  path.join(REPO_ROOT, 'mcp'),
];

const SKIP_DIRS = new Set(['node_modules', 'build', 'dist', '__tests__', '__mocks__', '.git', 'data', 'logs', 'coverage', '.cache']);
const SKIP_PATH_CONTAINS = ['__tests__', '__mocks__', '.test.', '.spec.', '/build/', '/dist/', 'docs/', '.md', 'scripts/check-team-config.js'];

function isAllowed(fileRel) {
  if (ALLOWED.has(fileRel)) return true;
  // productService may have compiled JS in dist — ignore
  if (fileRel.includes('productService')) return false; // still check, but only TS is allowed
  return false;
}

function isSkippedPath(filePath) {
  const rel = path.relative(REPO_ROOT, filePath).replace(/\\/g, '/');
  if (SKIP_PATH_CONTAINS.some(s => rel.includes(s))) return true;
  if (rel.includes('/_archive/')) return true;
  return false;
}

function scanDir(dir, results) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return;
  const walk = (d) => {
    const entries = fs.readdirSync(d, { withFileTypes: true });
    for (const e of entries) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name)) continue;
        if (p.includes('node_modules')) continue;
        walk(p);
        continue;
      }
      if (!/\.(js|jsx|ts|tsx|cjs|mjs)$/i.test(e.name)) continue;
      if (isSkippedPath(p)) continue;
      const rel = path.relative(REPO_ROOT, p).replace(/\\/g, '/');
      if (ALLOWED.has(rel)) continue;
      // allow productService TS explicitly
      if (rel === 'shared/src/services/productService.ts') continue;
      if (rel === 'shared/src/types/product.ts') continue;
      const content = fs.readFileSync(p, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, i) => {
        // strip single-line comments but keep string literals for detection
        const code = line.split('//')[0];
        for (const { re, msg } of FORBIDDEN) {
          if (re.test(code) || re.test(line)) {
            results.push({ file: rel, line: i + 1, content: line.trim().slice(0, 220), msg, pattern: re.source });
          }
        }
      });
    }
  };
  walk(dir);
}

const hits = [];
for (const dir of SCAN_DIRS) scanDir(dir, hits);

// ── R guard: skeleton must stay empty (prod data lives outside repo via TEAM_BOARD_CONFIG_PATH) ──
const SKELETON_PATH = path.join(REPO_ROOT, 'apps/delivery-ops/server/config/teamBoardConfig.json');
let skeletonFail = null;
try {
  if (!fs.existsSync(SKELETON_PATH)) {
    skeletonFail = `skeleton file missing at ${path.relative(REPO_ROOT, SKELETON_PATH)}`;
  } else {
    const raw = fs.readFileSync(SKELETON_PATH, 'utf8');
    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) { skeletonFail = `skeleton JSON parse failed: ${e.message}`; }
    if (!skeletonFail) {
      const teams = Array.isArray(parsed.teams) ? parsed.teams : (parsed.teams == null ? [] : null);
      if (teams === null) skeletonFail = 'skeleton teams must be an array (got non-array)';
      else if (teams.length > 0) skeletonFail = `skeleton must have empty teams [] (got ${teams.length} team(s): ${teams.map(t=>t.id||'?').join(', ')}) — real data lives outside repo via TEAM_BOARD_CONFIG_PATH`;
      else {
        const lower = raw.toLowerCase();
        const banned = ['"ndb"', 'prism-infra', '"ncn"', 'cerebro-dr', 'team-karan-singh-org'];
        const hit = banned.find(s => lower.includes(s));
        if (hit) skeletonFail = `skeleton contains real team data fragment "${hit}" — real data lives outside repo via TEAM_BOARD_CONFIG_PATH (use teamBoardConfig.example.json for local dev)`;
        else if (parsed.defaultTeamId && String(parsed.defaultTeamId).trim()) skeletonFail = `skeleton defaultTeamId must be "" (empty) when teams is [] (got "${parsed.defaultTeamId}")`;
      }
    }
  }
} catch (e) { skeletonFail = `skeleton check failed: ${e.message}`; }

if (hits.length === 0 && !skeletonFail) {
  console.log('check-team-config: OK — no direct teamBoardConfig.json reads outside teamConfig.js/productService; skeleton empty (teams [])');
  process.exit(0);
}

if (skeletonFail) {
  console.error('check-team-config: FAIL — skeleton teamBoardConfig.json must be empty (prod migrated, real data outside repo)\n');
  console.error(`  ${path.relative(REPO_ROOT, SKELETON_PATH)}: ${skeletonFail}`);
  console.error('  Fix: restore skeleton to { "defaultTeamId": "", "teams": [] } + global fields; keep real data in teamBoardConfig.example.json or $TEAM_BOARD_CONFIG_PATH outside repo\n');
}
if (hits.length) {
  console.error('check-team-config: FAIL — direct teamBoardConfig.json reads outside canonical shim (see T-GUARD)\n');
  hits.forEach(({ file, line, content, msg, pattern }) => {
    console.error(`  ${file}:${line}  ${content}`);
    console.error(`    → ${msg}  /${pattern}/\n`);
  });
  console.error(`Total: ${hits.length} hits`);
  console.error('Fix: replace require/readFileSync/PRODUCT_CONFIG_PATH/loadJson(teamBoardConfig.json) with loadTeamBoardConfig() from server/utils/teamConfig.js or TEAM_CONFIG_PATH + productService');
}
process.exit(1);
