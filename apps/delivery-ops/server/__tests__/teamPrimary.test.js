/**
 * teamPrimary — validates primaryComponents optional JQL logic (spec 2026-12-16)
 * Empty primary skips clause, non-empty with valid includes it.
 * Cites: teamAdminService.js:157 buildBaseJqlFromTeam, TeamForm.js:204 buildPreview
 */
const { buildBaseJqlFromTeam } = require('../services/teamAdminService');

function hasPrimaryClause(jql) {
  return /"primary component"\s+in\s*\(/i.test(jql);
}

describe('primaryComponents JQL', () => {
  const baseTeam = {
    components: ['NDB', 'Era'],
    is_shared_project: false,
    custom_project_key: 'ERA, NDBECO',
    leader_outlook_dls: [],
    contacts: {},
  };

  test('empty primary skips clause', () => {
    const team = { ...baseTeam, primaryComponents: [] };
    const jql = buildBaseJqlFromTeam(team);
    expect(jql).toBeTruthy();
    expect(jql).toMatch(/component in \(NDB, Era\)/);
    expect(hasPrimaryClause(jql)).toBe(false);
    // also via allowlist empty
    const jql2 = buildBaseJqlFromTeam(team, { validPrimaryComponents: [] });
    expect(hasPrimaryClause(jql2)).toBe(false);
  });

  test('non-empty with valid includes it', () => {
    const team = { ...baseTeam, primaryComponents: ['NDB'] };
    const jql = buildBaseJqlFromTeam(team);
    expect(hasPrimaryClause(jql)).toBe(true);
    expect(jql).toMatch(/"primary component" in \("NDB"\)/);

    // with allowlist filtering (server validated)
    const jql2 = buildBaseJqlFromTeam(team, { validPrimaryComponents: ['NDB', 'Era'] });
    expect(jql2).toMatch(/"primary component" in \("NDB", "Era"\)/);
    expect(jql2).toMatch(/component in \(NDB, Era\)/);
  });

  test('validPrimaryComponents allowlist overrides primaryComponents when provided', () => {
    const team = { ...baseTeam, primaryComponents: ['NDB', 'Era', 'Storage'] };
    // Simulate JIRA filtering out Storage as invalid
    const jql = buildBaseJqlFromTeam(team, { validPrimaryComponents: ['NDB'] });
    expect(jql).toMatch(/"primary component" in \("NDB"\)/);
    expect(jql).not.toMatch(/Storage/);
  });

  test('shared project variant also respects empty vs non-empty', () => {
    const shared = { ...baseTeam, is_shared_project: true, custom_project_key: null, primaryComponents: [] };
    const jqlEmpty = buildBaseJqlFromTeam(shared);
    expect(hasPrimaryClause(jqlEmpty)).toBe(false);
    expect(jqlEmpty).toMatch(/^project in \(ENG/);

    const shared2 = { ...shared, primaryComponents: ['NDB'] };
    const jqlWith = buildBaseJqlFromTeam(shared2);
    expect(hasPrimaryClause(jqlWith)).toBe(true);
  });
});
