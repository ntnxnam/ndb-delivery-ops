#!/usr/bin/env node
/**
 * Fail on product-specific hardcoding outside config dirs.
 * Enforces AGENTS.md: Product-specific values live only in config/. check:hardcoding must pass.
 *
 * Forbidden patterns outside allowlist:
 * - NDB | Era | ERA (word-boundary, case-sensitive)
 * - customfield_\\d+ (JIRA custom fields)
 * - nutanix.com (email domain / hostname)
 * - internal hostnames: *.corp.nutanix.com, *.eng.nutanix.com, *.dev.nutanix.com, etc.
 *
 * Allowed:
 * - Any file inside a config dir: config folders (server/config, client/src/config, shared config)
 * - Entries in scripts/hardcoding-allowlist.json (with reason per entry)
 * - __tests__/, __mocks__/, scripts/, docs/, .md, build/dist
 *
 * Run: node scripts/check-hardcoding.js
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..');

const FORBIDDEN = [
  { re: /\bNDB\b/, msg: 'hardcoded NDB — move to config (teamComponentsConfig, teamBoardConfig, productService)' },
  { re: /\bEra\b/, msg: 'hardcoded Era — move to config' },
  { re: /\bERA\b/, msg: 'hardcoded ERA project key — move to config (teamBoardConfig, oncallConfig, productService)' },
  { re: /customfield_\d+/i, msg: 'hardcoded customfield_NNNNN — use jiraFieldsConfig / productService.getCustomFields()' },
  { re: /nutanix\.com/i, msg: 'hardcoded nutanix.com — use organizationConfig / jiraConfig / env' },
  { re: /\b[a-z0-9-]+\.(corp|eng|dev)\.nutanix\.com\b/i, msg: 'hardcoded internal hostname (*.corp/eng/dev.nutanix.com) — use config' },
];

const SCAN_DIRS = [
  path.join(REPO_ROOT, 'apps/delivery-ops/client/src'),
  path.join(REPO_ROOT, 'apps/delivery-ops/server'),
  path.join(REPO_ROOT, 'shared/src'),
  path.join(REPO_ROOT, 'mcp'),
];

// Global configs to also scan (except team/runtime data files)
const GLOBAL_CONFIG_DIR = path.join(REPO_ROOT, 'apps/delivery-ops/server/config');
const GLOBAL_CONFIG_EXCLUDE_FILES = new Set(['teamBoardConfig.json', 'kpiConfig.json', 'allowedUsers.json']);
const GLOBAL_CONFIG_EXCLUDE_CONTAINS = ['/data/'];

const ALLOWLIST_PATH = path.join(REPO_ROOT, 'scripts/hardcoding-allowlist.json');

const SKIP_DIRS = new Set(['node_modules', 'build', 'dist', '__tests__', '__mocks__', '.git', 'data', 'logs', 'coverage', '.cache']);

const SKIP_PATH_CONTAINS = ['__tests__', '__mocks__', '.test.', '.spec.', '/build/', '/dist/', 'scripts/', 'docs/', '.md'];

function isConfigDir(filePath) {
  const rel = filePath.replace(/\\/g, '/');
  return rel.includes('/config/') || rel.endsWith('/config');
}

function isSkippedPath(filePath) {
  const rel = path.relative(REPO_ROOT, filePath).replace(/\\/g, '/');
  if (isConfigDir(rel)) return true;
  return SKIP_PATH_CONTAINS.some(s => rel.includes(s));
}

function loadAllowlist() {
  if (!fs.existsSync(ALLOWLIST_PATH)) return [];
  try {
    const raw = fs.readFileSync(ALLOWLIST_PATH, 'utf8');
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr;
  } catch {
    return [];
  }
}

function isAllowlisted(hit, allowlist) {
  const rel = hit.file;
  for (const entry of allowlist) {
    if (!entry.file || !entry.pattern) continue;
    const fileMatch = rel.includes(entry.file) || rel === entry.file;
    if (!fileMatch) continue;
    try {
      const re = new RegExp(entry.pattern);
      if (re.test(hit.content) || re.test(hit.pattern)) return true;
      // also allow plain substring match on pattern source
      if (hit.content.includes(entry.pattern) || hit.pattern.includes(entry.pattern)) return true;
    } catch {
      if (hit.content.includes(entry.pattern) || hit.pattern.includes(entry.pattern)) return true;
    }
  }
  return false;
}

function stripComments(line, state) {
  let out = '';
  for (let i = 0; i < line.length; i++) {
    if (state.inBlock) {
      const end = line.indexOf('*/', i);
      if (end === -1) return out;
      i = end + 1;
      state.inBlock = false;
      continue;
    }
    if (line[i] === '/' && line[i + 1] === '*') {
      state.inBlock = true;
      i += 1;
      continue;
    }
    if (line[i] === '/' && line[i + 1] === '/') {
      if (line[i - 1] === ':') { out += '//'; i += 1; continue; }
      return out;
    }
    out += line[i];
  }
  return out;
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
      if (!/\.(js|jsx|ts|tsx|json)$/i.test(e.name)) continue;
      if (isSkippedPath(p)) continue;
      const content = fs.readFileSync(p, 'utf8');
      const lines = content.split('\n');
      const state = { inBlock: false };
      lines.forEach((line, i) => {
        const code = stripComments(line, state);
        for (const { re, msg } of FORBIDDEN) {
          if (re.test(code)) {
            results.push({
              file: path.relative(REPO_ROOT, p).replace(/\\/g, '/'),
              line: i + 1,
              content: line.trim().slice(0, 200),
              msg,
              pattern: re.source,
            });
          }
        }
      });
    }
  };
  walk(dir);
}

function scanGlobalConfigs(dir, results) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    if (!e.isFile()) continue;
    if (!/\.json$/i.test(e.name)) continue;
    if (GLOBAL_CONFIG_EXCLUDE_FILES.has(e.name)) continue;
    const p = path.join(dir, e.name);
    const rel = path.relative(REPO_ROOT, p).replace(/\\/g, '/');
    if (GLOBAL_CONFIG_EXCLUDE_CONTAINS.some(s => rel.includes(s))) continue;
    const content = fs.readFileSync(p, 'utf8');
    const lines = content.split('\n');
    const state = { inBlock: false };
    lines.forEach((line, i) => {
      const code = stripComments(line, state);
      for (const { re, msg } of FORBIDDEN) {
        if (re.test(code)) {
          results.push({
            file: path.relative(REPO_ROOT, p).replace(/\\/g, '/'),
            line: i + 1,
            content: line.trim().slice(0, 200),
            msg,
            pattern: re.source,
          });
        }
      }
    });
  }
}

const allowlist = loadAllowlist();
const hits = [];
for (const dir of SCAN_DIRS) scanDir(dir, hits);
scanGlobalConfigs(GLOBAL_CONFIG_DIR, hits);

// Filter allowlisted hits
const remaining = hits.filter(h => !isAllowlisted(h, allowlist));

// Guard: allowlist may only shrink — never grow to excuse new code
const MAX_ALLOWLIST = 181;
if (allowlist.length > MAX_ALLOWLIST) {
  console.error(`check-hardcoding: FAIL — allowlist grew from ${MAX_ALLOWLIST} to ${allowlist.length} — remove entries, do not add to make tests pass (fix fixtures instead)`);
  process.exit(1);
}

// Report allowlist health: entries without reason or that match nothing
if (allowlist.length > 0) {
  for (const entry of allowlist) {
    if (!entry.reason || !String(entry.reason).trim()) {
      console.error(`check-hardcoding: FAIL — allowlist entry missing reason: ${JSON.stringify(entry)}`);
      process.exit(1);
    }
  }
}

if (remaining.length === 0) {
  const extra = allowlist.length ? ` (${allowlist.length} allowlisted)` : '';
  console.log(`check-hardcoding: OK — no hardcoded product literals outside config${extra}`);
  process.exit(0);
}

console.error('check-hardcoding: FAIL — product-specific values outside config/ (see AGENTS.md)\n');
const byFile = {};
remaining.forEach(h => { byFile[h.file] = (byFile[h.file] || 0) + 1; });
remaining.forEach(({ file, line, content, msg, pattern }) => {
  console.error(`  ${file}:${line}  ${content}`);
  console.error(`    → ${msg}  /${pattern}/\n`);
});
console.error(`Total: ${remaining.length} hits in ${Object.keys(byFile).length} files`);
console.error(`Allowlisted: ${hits.length - remaining.length} hits`);
console.error('\nFix: move values to config/ (server/config, client/src/config, shared/**/config) or add allowlist entry with reason in scripts/hardcoding-allowlist.json');
process.exit(1);
