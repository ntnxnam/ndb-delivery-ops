const { resolvePerson, deriveOrgDlFromDisplayName } = require('../../services/personLookupService');

function mockJira({ user, pickerGroups = [] }) {
  return {
    get: jest.fn(async (path, opts) => {
      if (path === '/rest/api/2/user') {
        if (!user) {
          const err = new Error('not found');
          err.response = { status: 404 };
          throw err;
        }
        return { data: user };
      }
      if (path === '/rest/api/2/groups/picker') {
        return { data: { groups: pickerGroups } };
      }
      throw new Error(`unexpected path ${path}`);
    }),
  };
}

describe('deriveOrgDlFromDisplayName', () => {
  it('builds Team-First-Last-Org from display name', () => {
    expect(deriveOrgDlFromDisplayName('Ramesh Velureunni')).toBe('Team-Ramesh-Velureunni-Org');
    expect(deriveOrgDlFromDisplayName('Jane Q Public')).toBe('Team-Jane-Q-Public-Org');
  });
});

describe('resolvePerson', () => {
  it('returns matched Org DL from user groups', async () => {
    const jira = mockJira({
      user: {
        name: 'ramesh.velureunni',
        displayName: 'Ramesh Velureunni',
        emailAddress: 'ramesh.velureunni@nutanix.com',
        active: true,
        groups: {
          items: [
            { name: 'jira-users' },
            { name: 'Team-Ramesh-Velureunni-Org' },
            { name: 'Team-Someone-Else-DirectReports' },
          ],
        },
      },
    });
    const person = await resolvePerson(jira, 'ramesh.velureunni');
    expect(person).toMatchObject({
      jiraHandle: 'ramesh.velureunni',
      displayName: 'Ramesh Velureunni',
      email: 'ramesh.velureunni@nutanix.com',
      orgDl: 'Team-Ramesh-Velureunni-Org',
      orgDlStatus: 'found',
      manager: 'Someone Else',
      active: true,
    });
  });

  it('derives Org DL and confirms via groups picker', async () => {
    const jira = mockJira({
      user: {
        name: 'anil.madan',
        displayName: 'Anil Madan',
        emailAddress: 'anil.madan@nutanix.com',
        active: true,
        groups: { items: [] },
      },
      pickerGroups: [{ name: 'Team-Anil-Madan-Org' }],
    });
    const person = await resolvePerson(jira, 'anil.madan');
    expect(person.orgDl).toBe('Team-Anil-Madan-Org');
    expect(person.orgDlStatus).toBe('derived');
  });

  it('returns not_found when derived group is missing', async () => {
    const jira = mockJira({
      user: {
        name: 'no.dl',
        displayName: 'No Dl',
        emailAddress: 'no.dl@nutanix.com',
        active: true,
        groups: { items: [] },
      },
      pickerGroups: [],
    });
    const person = await resolvePerson(jira, 'no.dl');
    expect(person.orgDl).toBe('Team-No-Dl-Org');
    expect(person.orgDlStatus).toBe('not_found');
  });

  it('skips Org DL lookup for IC', async () => {
    const jira = mockJira({
      user: {
        name: 'ic.user',
        displayName: 'Ic User',
        emailAddress: 'ic.user@nutanix.com',
        active: true,
        groups: { items: [{ name: 'Team-Ic-User-Org' }] },
      },
    });
    const person = await resolvePerson(jira, 'ic.user', { ic: true });
    expect(person.orgDl).toBeNull();
    expect(person.orgDlStatus).toBe('skipped_ic');
    expect(jira.get).toHaveBeenCalledTimes(1);
  });

  it('throws 404 when user is missing', async () => {
    const jira = mockJira({ user: null });
    await expect(resolvePerson(jira, 'ghost.user')).rejects.toMatchObject({
      statusCode: 404,
      publicError: 'User not found',
    });
  });
});
