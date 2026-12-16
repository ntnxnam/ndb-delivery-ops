jest.mock('../../utils/teamOrgConfig', () => ({
  loadTeamOrgConfig: jest.fn(() => ({ _schema_version: '1.0', orgs: [] })),
  saveTeamOrgConfig: jest.fn((config) => config),
}));

jest.mock('../../utils/teamConfig', () => ({
  loadTeamBoardConfig: jest.fn(() => ({ teams: [{ id: 'ndb' }] })),
  normalizeTeamId: (id) => String(id || '').trim().toLowerCase(),
}));

const { loadTeamOrgConfig, saveTeamOrgConfig } = require('../../utils/teamOrgConfig');
const { saveOrg, VALID_TITLES, VALID_ROLES } = require('../../services/teamOrgService');

describe('teamOrgService.saveOrg', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    loadTeamOrgConfig.mockReturnValue({ _schema_version: '1.0', orgs: [] });
  });

  it('accepts new leader titles and roles', () => {
    expect(VALID_TITLES.has('dev_leader')).toBe(true);
    expect(VALID_TITLES.has('pm_leader')).toBe(true);
    expect(VALID_ROLES.has('dev_leader')).toBe(true);
    expect(VALID_ROLES.has('qa_leader')).toBe(true);
    expect(VALID_ROLES.has('pm_leader')).toBe(true);
  });

  it('saves people with jiraHandle, email, orgDl, responsibility', () => {
    const org = saveOrg('ndb', {
      people: [{
        id: 'p1',
        name: 'Ramesh Velureunni',
        title: 'svp',
        jiraHandle: 'ramesh.velureunni',
        email: 'ramesh.velureunni@nutanix.com',
        orgDl: 'Team-Ramesh-Velureunni-Org',
        responsibility: 'VP Engineering',
        ic: false,
      }],
      links: [],
      charters: [],
      teamContacts: [],
    }, 'tester');

    expect(org.people[0]).toMatchObject({
      jiraHandle: 'ramesh.velureunni',
      email: 'ramesh.velureunni@nutanix.com',
      orgDl: 'Team-Ramesh-Velureunni-Org',
      responsibility: 'VP Engineering',
    });
    expect(saveTeamOrgConfig).toHaveBeenCalled();
  });

  it('rejects IC person as solid-link parent', () => {
    expect(() => saveOrg('ndb', {
      people: [
        { id: 'ic1', name: 'IC', jiraHandle: 'ic.user', ic: true },
        { id: 'c1', name: 'Child', jiraHandle: 'child.user', orgDl: 'Team-Child-User-Org' },
      ],
      links: [{
        id: 'l1',
        parentType: 'person',
        parentId: 'ic1',
        childType: 'person',
        childId: 'c1',
        dotted: false,
      }],
    }, 'tester')).toThrow(/IC person cannot be a solid-link parent/);
  });

  it('allows IC as dotted-link parent', () => {
    const org = saveOrg('ndb', {
      people: [
        { id: 'ic1', name: 'IC', jiraHandle: 'ic.user', ic: true },
        { id: 'c1', name: 'Child', jiraHandle: 'child.user', orgDl: 'Team-Child-User-Org' },
      ],
      links: [{
        id: 'l1',
        parentType: 'person',
        parentId: 'ic1',
        childType: 'person',
        childId: 'c1',
        dotted: true,
      }],
    }, 'tester');
    expect(org.links).toHaveLength(1);
  });

  it('requires orgDl unless IC', () => {
    expect(() => saveOrg('ndb', {
      people: [{ id: 'p1', name: 'X', jiraHandle: 'x.y', ic: false }],
      links: [],
    }, 'tester')).toThrow(/missing orgDl/);
  });

  it('requires jiraHandle', () => {
    expect(() => saveOrg('ndb', {
      people: [{ id: 'p1', name: 'X', orgDl: 'Team-X-Y-Org' }],
      links: [],
    }, 'tester')).toThrow(/missing jiraHandle/);
  });
});
