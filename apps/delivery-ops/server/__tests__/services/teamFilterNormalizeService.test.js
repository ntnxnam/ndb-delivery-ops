const { normalizeBaseFilter } = require('../../services/teamFilterNormalizeService');

function errWith(text) {
  return { response: { data: { errorMessages: [text] } }, message: text };
}

describe('teamFilterNormalizeService', () => {
  it('rewrites and returns ok', async () => {
    const text = "The option 'NDB Databases' for field 'primary component' does not exist.";
    let calls = 0;
    const jira = { searchCount: jest.fn(async (jql) => { calls++; if (calls === 1) throw errWith(text); return 5; }) };
    const out = await normalizeBaseFilter(jira, 'project = ERA AND "Primary Component" in ("NDB Databases")');
    expect(out.changed).toBe(true);
    expect(out.ok).toBe(true);
    expect(out.rewritten).toContain('component in');
  });

  it('returns savedFilter for filter= reference', async () => {
    const text = "The option 'NDB Databases' for field 'primary component' does not exist.";
    const jira = { searchCount: jest.fn(async () => { throw errWith(text); }) };
    const out = await normalizeBaseFilter(jira, 'filter=NDB-All-Base-Filter and statusCategory!=Done');
    expect(out.savedFilter).toBe(true);
    expect(out.changed).toBe(false);
  });

  it('returns ok:false for other errors', async () => {
    const jira = { searchCount: jest.fn(async () => { throw errWith('Something else broke'); }) };
    const out = await normalizeBaseFilter(jira, 'project = ERA');
    expect(out.ok).toBe(false);
    expect(out.changed).toBe(false);
  });
});
