jest.mock('../../utils/teamConfig', () => ({
  getTeamById: jest.fn(),
}));

jest.mock('../../utils/projectComponents', () => ({
  listProjectComponents: jest.fn(),
}));

const { getTeamById } = require('../../utils/teamConfig');
const { listProjectComponents } = require('../../utils/projectComponents');
const { checkComponentCoverage } = require('../../services/componentCoverageService');

describe('checkComponentCoverage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('marks missing and present components case-insensitively', async () => {
    getTeamById.mockReturnValue({
      id: 'ndb',
      companionComponentProjects: ['ENG', 'ONCALL'],
    });
    listProjectComponents.mockImplementation(async (_jira, key) => {
      if (key === 'ENG') return { projectKey: 'ENG', components: [{ name: 'NDB' }, { name: 'Era' }] };
      if (key === 'ONCALL') return { projectKey: 'ONCALL', components: [{ name: 'ndb' }] };
      return { projectKey: key, components: [] };
    });

    const result = await checkComponentCoverage({}, { teamId: 'ndb', components: ['NDB', 'Era'] });
    expect(result.projects).toEqual(['ENG', 'ONCALL']);
    expect(result.coverage.NDB).toEqual({ ENG: true, ONCALL: true });
    expect(result.coverage.Era).toEqual({ ENG: true, ONCALL: false });
    expect(result.missingCount).toBe(1);
  });

  it('returns no_access when a project components call fails', async () => {
    getTeamById.mockReturnValue({
      id: 'ndb',
      companionComponentProjects: ['ENG', 'SECRET'],
    });
    listProjectComponents.mockImplementation(async (_jira, key) => {
      if (key === 'ENG') return { projectKey: 'ENG', components: [{ name: 'NDB' }] };
      throw new Error('403');
    });

    const result = await checkComponentCoverage({}, { teamId: 'ndb', components: ['NDB'] });
    expect(result.coverage.NDB).toEqual({ ENG: true, SECRET: 'no_access' });
    expect(result.missingCount).toBe(0);
  });

  it('throws when team is missing', async () => {
    getTeamById.mockReturnValue(null);
    await expect(checkComponentCoverage({}, { teamId: 'missing', components: ['X'] }))
      .rejects.toMatchObject({ statusCode: 404 });
  });
});
