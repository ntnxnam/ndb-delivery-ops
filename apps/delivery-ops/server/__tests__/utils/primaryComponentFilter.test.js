const { parseInvalidPrimaryComponentNames, rewritePrimaryComponentClauses, isSavedFilterReference } = require('../../utils/primaryComponentFilter');

describe('parseInvalidPrimaryComponentNames', () => {
  it('extracts multiple names', () => {
    const text = "The option 'NDB Databases' for field 'primary component' does not exist., The option 'NDB Service' for field 'primary component' does not exist.";
    expect(parseInvalidPrimaryComponentNames(text)).toEqual(['NDB Databases', 'NDB Service']);
  });
});

describe('rewritePrimaryComponentClauses', () => {
  it('rewrites all-invalid IN clause', () => {
    const out = rewritePrimaryComponentClauses(
      'project = ERA AND "Primary Component" in ("NDB Databases", "NDB Service") AND statusCategory != Done',
      ['NDB Databases', 'NDB Service']
    );
    expect(out.jql).toBe('project = ERA AND component in ("NDB Databases", "NDB Service") AND statusCategory != Done');
    expect(out.changed).toBe(true);
  });

  it('rewrites mixed IN clause', () => {
    const out = rewritePrimaryComponentClauses('"Primary Component" in ("NDB", "NDB Service")', ['NDB Service']);
    expect(out.jql).toBe('("Primary Component" in ("NDB") OR component in ("NDB Service"))');
  });

  it('rewrites EQ clause', () => {
    const out = rewritePrimaryComponentClauses('"Primary Component" = "NDB Service"', ['NDB Service']);
    expect(out.jql).toBe('component = "NDB Service"');
  });

  it('returns unchanged when no invalid names', () => {
    const jql = 'project = ERA';
    const out = rewritePrimaryComponentClauses(jql, []);
    expect(out.jql).toBe(jql);
    expect(out.changed).toBe(false);
  });

  it('does not rewrite not in', () => {
    const jql = '"Primary Component" not in ("NDB Service")';
    const out = rewritePrimaryComponentClauses(jql, ['NDB Service']);
    expect(out.jql).toBe(jql);
    expect(out.unrewritable).toContain('NDB Service');
  });

  it('isSavedFilterReference', () => {
    expect(isSavedFilterReference('filter=NDB-All-Base-Filter and statusCategory!=Done')).toBe(true);
    expect(isSavedFilterReference('project = ERA')).toBe(false);
  });
});
