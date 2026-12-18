/**
 * JQL blacklist regression — mandatory bouquet gate (P0 item 3)
 *
 * Evidence (do not hardcode without reading these):
 *  - apps/delivery-ops/server/config/teamBoardConfig.json — NDB team baseFilter/base_jql
 *  - apps/delivery-ops/server/utils/jqlFieldValidator.js — filterValidFieldValues / extractInvalidOptions for "primary component" (live JIRA rejects "NDB Databases")
 *  - apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js — KNOWN_COMPONENTS suggestions + buildPreview validPrimaryComponents allowlist
 *  - apps/delivery-ops/server/services/teamAdminService.js — buildBaseJqlFromTeam(team, {validPrimaryComponents}) check-first pattern
 *  - shared/src/services/teamBaseJqlService.ts — buildTeamBaseJql / buildInnerOr validPrimaryComponents allowlist
 *
 * Blacklist: "primary component" must never contain "NDB Databases" or "NDB Service" — JIRA 400:
 *   "The option 'NDB Databases' for field 'primary component' does not exist."
 * Component field may contain all 4 (NDB, Era, "NDB Databases", "NDB Service") — JIRA tolerant (0 results, no 400).
 * So this gate asserts PRIMARY clause is clean, not component clause.
 */
const fs = require('fs');
const path = require('path');

const BLACKLIST = ['NDB Databases', 'NDB Service'];
const ALLOWED_PRIMARY = ['NDB', 'Era']; // valid primary options per live JIRA validate-field-values

function findRepoRoot(start) {
  let cur = path.resolve(start);
  for (let i = 0; i < 8; i += 1) {
    if (fs.existsSync(path.join(cur, 'package.json')) && fs.existsSync(path.join(cur, 'agent-pack'))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return path.resolve(start, '../../..');
}
const REPO = findRepoRoot(__dirname);
const read = (rel) => fs.readFileSync(path.join(REPO, rel), 'utf8');

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, '');
  out = out.replace(/\/\/.*$/gm, '');
  return out;
}

// Extract "primary component" in (...) values respecting quoted strings with commas
function extractPrimaryComponents(jql) {
  if (!jql || typeof jql !== 'string') return null;
  const m = jql.match(/"primary component"\s+in\s*\(([^)]+)\)/i);
  if (!m) return null;
  const raw = m[1];
  const parts = [];
  let cur = '';
  let inQuote = false;
  let escapeNext = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (escapeNext) { cur += ch; escapeNext = false; continue; }
    if (ch === '\\') { escapeNext = true; cur += ch; continue; }
    if (ch === '"') { inQuote = !inQuote; cur += ch; continue; }
    if (ch === ',' && !inQuote) { parts.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  // Remove surrounding quotes and unescape
  return parts.map((s) => s.trim().replace(/^"|"$/g, '').replace(/\\"/g, '"')).filter(Boolean);
}

function isBlacklisted(val) {
  const n = String(val || '').trim().toLowerCase();
  return BLACKLIST.some((b) => b.toLowerCase() === n);
}

function collectSourceFiles(roots, exts) {
  const out = [];
  const excludedDirNames = new Set(['.cache', 'docs', 'node_modules', '.git', '.claude', '__tests__', '__mocks__', 'dist', 'build', 'coverage']);
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (excludedDirNames.has(e.name)) continue;
        // also skip hidden
        if (e.name.startsWith('.')) continue;
        walk(full);
      } else if (e.isFile()) {
        const ext = path.extname(e.name).toLowerCase();
        if (exts.has(ext)) out.push(full);
      }
    }
  }
  for (const r of roots) walk(path.join(REPO, r));
  return out;
}

describe('jql-blacklist gate', () => {
  test('NDB team baseFilter/base_jql primary component clause is clean (teamBoardConfig.json via jqlFieldValidator contract)', () => {
    const teamCfg = JSON.parse(read('apps/delivery-ops/server/config/teamBoardConfig.json'));
    const ndbTeam = teamCfg.teams.find((t) => t.id === 'ndb');
    expect(ndbTeam).toBeDefined();

    // Evidence: jqlFieldValidator.js documents that "NDB Databases" for field 'primary component' does not exist
    const validatorSrc = read('apps/delivery-ops/server/utils/jqlFieldValidator.js');
    expect(validatorSrc).toMatch(/NDB Databases/); // validator cites the blacklisted error message

    // Check both baseFilter and base_jql if present
    const jqls = [ndbTeam.baseFilter, ndbTeam.base_jql].filter(Boolean);
    expect(jqls.length).toBeGreaterThan(0);

    for (const jql of jqls) {
      const primaryVals = extractPrimaryComponents(jql);
      // primary clause must exist (or be omitted if all invalid — but for NDB it must exist with allowed values)
      expect(primaryVals).not.toBeNull();
      expect(primaryVals.length).toBeGreaterThan(0);

      // None of the extracted primary values may be blacklisted (case-insensitive)
      for (const v of primaryVals) {
        expect(isBlacklisted(v)).toBe(false);
      }

      // Valid primary set must be subset of allowed (NDB, Era) — per live JIRA validate-field-values
      const allowedLower = new Set(ALLOWED_PRIMARY.map((s) => s.toLowerCase()));
      for (const v of primaryVals) {
        expect(allowedLower.has(String(v).toLowerCase())).toBe(true);
      }

      // Also ensure raw JQL string does not contain blacklist inside primary clause (regex capture check)
      const rawPrimaryMatch = jql.match(/"primary component"\s+in\s*\(([^)]+)\)/i);
      if (rawPrimaryMatch) {
        const inside = rawPrimaryMatch[1].toLowerCase();
        for (const b of BLACKLIST) {
          expect(inside.includes(b.toLowerCase())).toBe(false);
        }
      }
    }

    // Components array: per latest live validation, component in (NDB, Era, "NDB Databases", "NDB Service") is allowed (4 values),
    // but primary clause must be clean. So we allow components to be 2 or 4, but primary must still be clean.
    // If NDB team currently has 2, assert that; if 4, we document allowance.
    const comps = ndbTeam.components || [];
    expect(Array.isArray(comps)).toBe(true);
    expect(comps.length).toBeGreaterThan(0);
    // At minimum, NDB and Era must be present
    const compLower = comps.map((c) => String(c).toLowerCase());
    expect(compLower).toEqual(expect.arrayContaining(['ndb', 'era']));
    // Primary clause extraction already proved clean regardless of components size
    // If components contains blacklist, that's allowed for component field — but primary must remain clean (already asserted)
  });

  test('TeamForm.js KNOWN_COMPONENTS does not suggest blacklisted primary values (after comment strip)', () => {
    const teamFormSrc = read('apps/delivery-ops/client/src/components/AdminPanel/TeamForm.js');
    // Evidence: TeamForm.js comment explicitly says "NDB Databases / NDB Service removed — not valid in JIRA primary component as of 2026-12"
    expect(teamFormSrc).toMatch(/NDB Databases.*removed|removed.*NDB Databases/i);

    const stripped = stripComments(teamFormSrc);
    const lowerStripped = stripped.toLowerCase();
    for (const b of BLACKLIST) {
      expect(lowerStripped.includes(b.toLowerCase())).toBe(false);
    }

    // Per-team registry: TeamForm now derives KNOWN_COMPONENTS from suggestedComponents state (productService/teamBoardConfig), not a hardcoded literal
    // Verify no hardcoded literal import remains and per-team source is clean (archived constant lives in _archive)
    expect(teamFormSrc).not.toMatch(/from\s+['\"]\.\.\/\.\.\/config\/teamComponentsConfig['\"]/);
    expect(teamFormSrc).toMatch(/suggestedComponents.*KNOWN_COMPONENTS|KNOWN_COMPONENTS.*suggestedComponents/s);
    // Archived literal must not contain blacklist (preserved for audit, but not used at runtime)
    const archivedPath = '_archive/apps/delivery-ops/client/src/config/teamComponentsConfig.js';
    if (fs.existsSync(path.join(REPO, archivedPath))) {
      const cfgSrc = stripComments(read(archivedPath));
      const cfgMatch = cfgSrc.match(/DEFAULT_KNOWN_COMPONENTS\s*=\s*\[([\s\S]*?)\]/);
      if (cfgMatch) {
        const knownBlock = cfgMatch[1].toLowerCase();
        for (const b of BLACKLIST) expect(knownBlock.includes(b.toLowerCase())).toBe(false);
      }
    }
    // Live per-team source: teamBoardConfig.json teams[].suggestedComponents must be clean
    const teamCfg = JSON.parse(read('apps/delivery-ops/server/config/teamBoardConfig.json'));
    for (const t of teamCfg.teams) {
      const vals = [...(t.suggestedComponents || []), ...(t.dedicatedComponents || [])];
      for (const v of vals) for (const b of BLACKLIST) expect(String(v).toLowerCase() === b.toLowerCase()).toBe(false);
    }
  });

  test('buildBaseJqlFromTeam allowlists primary component — blacklisted values never leak into primary clause', () => {
    // Evidence: teamAdminService.js buildBaseJqlFromTeam(team, {validPrimaryComponents}) check-first pattern
    // and jqlFieldValidator.js filterValidFieldValues probes JIRA for valid options
    const { buildBaseJqlFromTeam } = require('../services/teamAdminService');
    expect(typeof buildBaseJqlFromTeam).toBe('function');

    const team = {
      components: ['NDB', 'NDB Databases'],
      is_shared_project: false,
      custom_project_key: 'ERA,NDBECO',
      leader_outlook_dls: [],
      contacts: {},
    };

    // Simulate live validation filtering: only NDB is valid for primary
    const jqlAllowed = buildBaseJqlFromTeam(team, { validPrimaryComponents: ['NDB'] });
    expect(jqlAllowed).toBeTruthy();

    const primaryVals = extractPrimaryComponents(jqlAllowed);
    expect(primaryVals).not.toBeNull();
    // primary clause must be exactly the allowlist (NDB only), blacklist excluded
    expect(primaryVals).toEqual(['NDB']);
    for (const v of primaryVals) expect(isBlacklisted(v)).toBe(false);

    // Raw JQL: primary clause must not contain blacklisted string at all
    const rawPrimary = jqlAllowed.match(/"primary component"\s+in\s*\(([^)]+)\)/i);
    expect(rawPrimary).not.toBeNull();
    expect(rawPrimary[1].toLowerCase().includes('ndb databases')).toBe(false);
    expect(rawPrimary[1].toLowerCase().includes('ndb service')).toBe(false);

    // Component clause is allowed to contain blacklisted (JIRA tolerant) — verify it does
    expect(jqlAllowed).toMatch(/component in \(/i);
    expect(jqlAllowed.toLowerCase()).toContain('ndb databases');

    // Edge: allowlist empty → primary clause omitted entirely (still yields results via component/assignee)
    const jqlNoPrimary = buildBaseJqlFromTeam(team, { validPrimaryComponents: [] });
    expect(jqlNoPrimary).toBeTruthy();
    expect(jqlNoPrimary.match(/"primary component"\s+in\s*\(/i)).toBeNull();

    // Edge: shared project with same allowlist
    const sharedTeam = { ...team, is_shared_project: true, custom_project_key: null };
    const jqlShared = buildBaseJqlFromTeam(sharedTeam, { validPrimaryComponents: ['NDB', 'Era'] });
    const sharedPrimary = extractPrimaryComponents(jqlShared);
    expect(sharedPrimary).toEqual(['NDB', 'Era']);
    for (const v of sharedPrimary) expect(isBlacklisted(v)).toBe(false);
  });

  test('no source file hard-codes blacklisted primary component values (shared/src, client/src, server/services)', () => {
    // Exclude docs, .cache, and oncallConfigResolve.flatline (which after fix should not contain blacklist in primary context)
    // Scan only source roots: shared/src, client/src, server/services
    const exts = new Set(['.js', '.ts', '.tsx', '.jsx', '.mjs', '.cjs']);
    const files = collectSourceFiles(
      ['shared/src', 'apps/delivery-ops/client/src', 'apps/delivery-ops/server/services'],
      exts
    );
    expect(files.length).toBeGreaterThan(0);

    const violations = [];
    for (const fp of files) {
      const rel = path.relative(REPO, fp);
      // Explicit exclusion per task: oncallConfigResolve.flatline should be excluded after fix — but it's in __tests__, not services, so not scanned.
      // Still handle pattern: skip any file matching flatline
      if (/oncallConfigResolve\.flatline/i.test(rel)) continue;
      const raw = fs.readFileSync(fp, 'utf8');
      const stripped = stripComments(raw);
      const lower = stripped.toLowerCase();
      for (const b of BLACKLIST) {
        if (lower.includes(b.toLowerCase())) {
          // Extra check: ensure it's not just a comment leftover (we stripped) and not trivial — report file:line
          const lines = stripped.split('\n');
          const hitLines = lines
            .map((l, idx) => (l.toLowerCase().includes(b.toLowerCase()) ? idx + 1 : null))
            .filter(Boolean);
          violations.push(`${rel}:${hitLines.join(',')} contains "${b}"`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
