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
const GLOBAL_CONFIG_EXCLUDE_FILES = new Set(['teamBoardConfig.json', 'kpiConfig.json', 'allowedUsers.json', 'teamJqlConfigs.json', 'deliveryDefaults.json']);
const GLOBAL_CONFIG_EXCLUDE_CONTAINS = ['/data/'];

// --- Global config classification (docs/audits/global-config-classification.md) ---
// Org-wide = instance infra (Jira/Confluence/AI, corporate domain, customfield IDs) → file-level exempt, not counted in MAX_ALLOWLIST.
// Product-specific / mixed → pending queue A15+ → move per-product parts to teamBoardConfig per classification doc.
// Runtime → stays via env path (P1), not pending.
const GLOBAL_EXEMPT_FILES = [
  { file: 'apps/delivery-ops/server/config/aiConfig.json', reason: 'Org-wide AI gateway tokens.corp.nutanix.com — infra shared by all products' },
  { file: 'apps/delivery-ops/server/config/confluenceConfig.json', reason: 'Org-wide Confluence baseUrl confluence.eng.nutanix.com — single instance' },
  { file: 'apps/delivery-ops/server/config/jiraConfig.json', reason: 'Org-wide Jira baseUrl jira.nutanix.com — single instance' },
  { file: 'apps/delivery-ops/server/config/organizationConfig.json', reason: 'Org-wide corporate email domain nutanix.com SoT' },
  { file: 'apps/delivery-ops/server/config/jiraFieldsConfig.json', reason: 'Org-wide Jira customfield IDs — instance-wide, same for all products' },
  { file: 'apps/delivery-ops/server/config/sosEmailConfig.json', reason: 'Org-wide empty SoS lists; @nutanix.com mention is domain comment, not product' },
  { file: 'apps/delivery-ops/server/config/tcmsConfig.json', reason: 'Org-wide TCMS tool (tcms.eng.nutanix.com endpoints); NDB in docs is illustrative example' },
  // Zero-hit org-wide/runtimes — exempt but already produce no hits (listed for completeness / new-file guard)
  { file: 'apps/delivery-ops/server/config/aiAudit.config.json', reason: 'Org-wide audit index — repo structure, no product literals' },
  { file: 'apps/delivery-ops/server/config/releaseOutstandingWorkConfig.json', reason: 'Org-wide generic mustFix hints, no product literals' },
  { file: 'apps/delivery-ops/server/config/sprintPerformanceConfig.json', reason: 'Org-wide thresholds; per-product overrides in teams.* but zero hits currently' },
  { file: 'apps/delivery-ops/server/config/teamOrgConfig.json', reason: 'Org-wide empty org placeholder' },
  // Runtime-written — stay via env path, not repo canonical (P1)
  { file: 'apps/delivery-ops/server/config/releaseReadinessState.json', reason: 'Runtime gate checklist (controls.met/trail) via RELEASE_STATE_PATH env — not pending' },
  { file: 'apps/delivery-ops/server/config/schedules.json', reason: 'Runtime scheduler state via SCHEDULES_PATH env' },
];

// Pending: product-specific / mixed → queue item, baseline maxHits (2026-12-21: 321 hits = 107 exempt + 212 pending + 2 runtime). Ordered by user impact (highest first). Must only shrink.
const GLOBAL_PENDING_FILES = {
  'apps/delivery-ops/server/config/releaseVersionsEmailConfig.json': { queue: 'A15', maxHits: 29, reason: 'Mixed: customfields+sprintDates generic but NDB-x.y releaseGateDates product-specific → teams[].releaseGateDates' },
  'apps/delivery-ops/server/config/releaseVersionsColumnsConfig.json': { queue: 'A16', maxHits: 34, reason: 'A16 done: trimmed to columns/statusesWithTick only (customfields org-wide stay); releaseBaseFilters → teams[].releaseColumns' },
  'apps/delivery-ops/server/config/dependencyViewConfig.json': { queue: 'A17', maxHits: 27, reason: 'Product-specific ERA/FEAT + NDB releases + ndb-* labels → teams[].dependencyView' },
  'apps/delivery-ops/server/config/releaseVersionsCCConfig.json': { queue: 'A18', maxHits: 0, reason: 'A18 done: trimmed to empty (per-team via Admin UI); defaultCC/mustFixLeadershipCC/versionDRIs → teams[].releaseEmailCC' },
  'apps/delivery-ops/server/config/oncallConfig.json': { queue: 'A19', maxHits: 15, reason: 'Mixed: org-wide customfields/jiraBaseUrl but defaultTeamId+teams.ndb+reportDefaults product-specific → teams[].oncall' },
  'apps/delivery-ops/server/config/cfdcfiConfig.json': { queue: 'A20', maxHits: 6, reason: 'A20 done: teams.* → teams[].cfdcfi {teams} per-team via Admin UI; jiraBaseUrl+customfields/thresholds org-wide stays global' },
  'apps/delivery-ops/server/config/qualityLoopConfig.json': { queue: 'A21', maxHits: 9, reason: 'Mixed: stage thresholds generic but products.ndb (ERA/NDB-) product-specific → teams[].qualityLoop' },
  'apps/delivery-ops/server/config/systemTestScaleConfig.json': { queue: 'A22', maxHits: 1, reason: 'A22 done: trimmed to org-wide (anyRegressionJql + stPulse sourceFilters); releases/carryPairs/stPulse.labels/teamCode → teams[].systemTest' },
  'apps/delivery-ops/server/config/emailConfig.json': { queue: 'A23', maxHits: 2, reason: 'A23 done: smtp.host org-wide stays global; defaultCC/defaultTo/smtp.from → teams[].email' },
  'apps/delivery-ops/server/config/emailSenderCCConfig.json': { queue: 'A24', maxHits: 8, reason: 'A24 done: trimmed to projectTeamFields only (customfields org-wide stays global); defaultCC → teams[].emailSenderCC' },
  'apps/delivery-ops/server/config/genericEmailerCCConfig.json': { queue: 'A25', maxHits: 3, reason: 'A25 done: trimmed to projectTeamFields only (customfields org-wide stay); defaultCC/optionalCCRecipients → teams[].genericEmailerCC' },
  'apps/delivery-ops/server/config/ndbLeaderOrgConfig.json': { queue: 'A26', maxHits: 5, reason: 'Product-specific NDB leader org tree → teams[].leaderOrg' },
  'apps/delivery-ops/server/config/tcmsQiFallback.json': { queue: 'A27', maxHits: 20, reason: 'Product-specific NDB-x.y QI values → teams[].tcmsQiFallback or drop (dev-only)' },
  'apps/delivery-ops/server/config/companionTicketsConfig.json': { queue: 'A28', maxHits: 2, reason: 'Product-specific NDB sign-off templates → teams[].companionTemplates' },
  'apps/delivery-ops/server/config/teamConfigurations.json': { queue: 'A29', maxHits: 2, reason: 'Product-specific legacy narrative keyed by NDB/AOS → archive or teams[].narrative' },
};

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

// Partition hits: app (SCAN_DIRS) vs global (server/config)
const GLOBAL_CONFIG_PREFIX = 'apps/delivery-ops/server/config/';
const appHits = hits.filter(h => !h.file.startsWith(GLOBAL_CONFIG_PREFIX));
const globalHits = hits.filter(h => h.file.startsWith(GLOBAL_CONFIG_PREFIX));

// Global: exempt & pending handling (classification doc = SoT)
const globalExemptSet = new Set(GLOBAL_EXEMPT_FILES.map(e => e.file));
for (const e of GLOBAL_EXEMPT_FILES) {
  if (!e.reason || !String(e.reason).trim()) {
    console.error(`check-hardcoding: FAIL — global exempt entry missing reason: ${JSON.stringify(e)}`);
    process.exit(1);
  }
}
for (const [file, meta] of Object.entries(GLOBAL_PENDING_FILES)) {
  if (!meta.queue || typeof meta.maxHits !== 'number' || !meta.reason) {
    console.error(`check-hardcoding: FAIL — global pending entry malformed: ${file} ${JSON.stringify(meta)}`);
    process.exit(1);
  }
}
const globalExemptHits = globalHits.filter(h => globalExemptSet.has(h.file));
const globalPendingHits = globalHits.filter(h => GLOBAL_PENDING_FILES[h.file]);
const globalUnexpectedHits = globalHits.filter(h => !globalExemptSet.has(h.file) && !GLOBAL_PENDING_FILES[h.file]);

// App allowlist filtering
const appRemaining = appHits.filter(h => !isAllowlisted(h, allowlist));

// Global pending guard: may only shrink (baseline = maxHits at classification time)
const pendingCounts = {};
globalPendingHits.forEach(h => { pendingCounts[h.file] = (pendingCounts[h.file] || 0) + 1; });
let pendingGrew = false;
for (const [file, meta] of Object.entries(GLOBAL_PENDING_FILES)) {
  const cur = pendingCounts[file] || 0;
  if (cur > meta.maxHits) {
    console.error(`check-hardcoding: FAIL — pending grew for ${file} (queue ${meta.queue}): ${meta.maxHits} → ${cur} — ${meta.reason}`);
    console.error(`  Fix: land queue ${meta.queue} (move per-product parts to teamBoardConfig + productService, missing → []/banner)`);
    pendingGrew = true;
  }
}
// New file / new hit outside exemption+pending
if (globalUnexpectedHits.length > 0) {
  console.error('check-hardcoding: FAIL — new hardcoding in server/config outside exemption/pending (see docs/audits/global-config-classification.md)\n');
  const byFile = {};
  globalUnexpectedHits.forEach(h => { byFile[h.file] = (byFile[h.file] || 0) + 1; });
  globalUnexpectedHits.forEach(({ file, line, content, msg, pattern }) => {
    console.error(`  ${file}:${line}  ${content}`);
    console.error(`    → ${msg}  /${pattern}/\n`);
  });
  console.error(`New hits: ${globalUnexpectedHits.length} in ${Object.keys(byFile).length} files`);
  console.error('Fix: classify in docs/audits/global-config-classification.md — org-wide → exempt (reason), product-specific/mixed → pending queue A15+ (per-team config), runtime → exempt with env path');
  process.exit(1);
}
if (pendingGrew) process.exit(1);

// Guard: allowlist may only shrink — never grow to excuse new code
const MAX_ALLOWLIST = 190;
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

if (appRemaining.length === 0) {
  const extra = allowlist.length ? ` (${allowlist.length} allowlisted)` : '';
  const exemptN = globalExemptHits.length;
  const pendingN = globalPendingHits.length;
  const pendingFiles = Object.keys(pendingCounts).length;
  const suffix = [];
  if (exemptN) suffix.push(`${exemptN} exempt org-wide/runtime`);
  if (pendingN) suffix.push(`${pendingN} pending in ${pendingFiles} files (${Object.values(GLOBAL_PENDING_FILES).map(v=>v.queue).join(',')}) may only shrink`);
  const suffixStr = suffix.length ? ` + ${suffix.join(' + ')}` : '';
  console.log(`check-hardcoding: OK — no hardcoded product literals outside config${extra}${suffixStr}`);
  if (pendingN) {
    const byFile = {};
    globalPendingHits.forEach(h => { byFile[h.file] = (byFile[h.file] || 0) + 1; });
    console.log(`  Classification: docs/audits/global-config-classification.md (${Object.keys(GLOBAL_PENDING_FILES).length} pending, ${GLOBAL_EXEMPT_FILES.length} exempt)`);
    // Compact pending summary
    for (const [file, cnt] of Object.entries(byFile).sort((a,b)=>b[1]-a[1])) {
      const meta = GLOBAL_PENDING_FILES[file];
      console.log(`    ${file}: ${cnt}/${meta.maxHits} (${meta.queue})`);
    }
  }
  process.exit(0);
}

console.error('check-hardcoding: FAIL — product-specific values outside config/ (see AGENTS.md)\n');
const byFile = {};
appRemaining.forEach(h => { byFile[h.file] = (byFile[h.file] || 0) + 1; });
appRemaining.forEach(({ file, line, content, msg, pattern }) => {
  console.error(`  ${file}:${line}  ${content}`);
  console.error(`    → ${msg}  /${pattern}/\n`);
});
console.error(`Total: ${appRemaining.length} app hits in ${Object.keys(byFile).length} files`);
console.error(`Allowlisted: ${appHits.length - appRemaining.length} hits`);
console.error(`Global: ${globalExemptHits.length} exempt org-wide/runtime, ${globalPendingHits.length} pending (may only shrink) — see docs/audits/global-config-classification.md`);
console.error('\nFix: move values to config/ (server/config, client/src/config, shared/**/config) or add allowlist entry with reason in scripts/hardcoding-allowlist.json');
process.exit(1);
