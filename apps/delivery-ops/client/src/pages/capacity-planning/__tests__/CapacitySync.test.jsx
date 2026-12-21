/* eslint-disable import/first */
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import CapacityPlanningPage from '../CapacityPlanningPage';

const mockGetCapacityFlag = jest.fn();
const mockListPlans = jest.fn();
const mockGetPlan = jest.fn();
const mockSaveItems = jest.fn();
const mockSyncPlan = jest.fn();

jest.mock('../../../services/capacityService', () => ({
  getCapacityFlag: (...a) => mockGetCapacityFlag(...a),
  listPlans: (...a) => mockListPlans(...a),
  getPlan: (...a) => mockGetPlan(...a),
  saveRoster: jest.fn(),
  saveReleases: jest.fn(),
  saveCalendar: jest.fn(),
  saveItems: (...a) => mockSaveItems(...a),
  syncPlan: (...a) => mockSyncPlan(...a),
  copyFrom: jest.fn(),
  exportCsvUrl: (teamId, fyHalf) => `/api/capacity/${teamId}/plans/${fyHalf}/export.csv`,
}));

jest.mock('@portfolio-delivery-ops/shared/capacity/fyHalf', () => ({
  fyHalfForDate: () => 'FY27-H1',
  listFyHalves: () => ['FY26-H2', 'FY27-H1', 'FY27-H2'],
  fyHalfRange: jest.fn(() => ({ start: '2026-08-01', end: '2027-01-31', label: 'FY27-H1' })),
}), { virtual: true });

jest.mock('../../../hooks/useCapacityFlag', () => ({
  useCapacityFlag: jest.fn(),
}));

jest.mock('../../../contexts/TeamContext', () => ({
  useTeam: jest.fn(),
}));

import { useCapacityFlag } from '../../../hooks/useCapacityFlag';
import { useTeam } from '../../../contexts/TeamContext';

const teamA = {
  id: 'team-a',
  name: 'Team A',
  capacity: { fyStartMonth: 8, enabled: true, demandJql: 'project = TEAM', fields: {} },
};

const planWithDerived = {
  plan: {
    teamId: 'team-a',
    fyHalf: 'FY27-H1',
    roster: [{ id: 'm1', role: 'SWE', allocationPct: 100 }],
    releases: [{ id: 'rel-a', name: 'Release A' }],
    items: [
      { id: 'TEAM-1', source: 'jira', jiraKey: 'TEAM-1', title: 'Feature one', kind: 'build', releaseId: 'rel-a', priority: 1, estimate: { mode: 'tshirt', size: 'M' }, bufferPct: 0 },
    ],
  },
  derived: {
    half: { start: '2026-08-01', end: '2027-01-31', label: 'FY27-H1' },
    halfCapacity: 100,
    ktloReserve: 20,
    buildCapacity: 80,
    headroom: 10,
    nonProjectEffort: 0,
    releasesDerived: [
      {
        id: 'rel-a',
        name: 'Release A',
        bandwidth: { devBW: 50, totalBW: 60, qaBW: 10 },
        committedEffort: 10,
        summary: { noCommitEffort: 5, committedCount: 1, noCommitCount: 1 },
        itemsDerived: [
          { id: 'TEAM-1', priority: 1, effortDays: 10, commitStatus: 'Commit', commitReason: 'Fits', projectedFinish: '2026-09-10' },
        ],
      },
    ],
    config: { fyStartMonth: 8, reservePct: 20, tshirt: [{ size: 'M' }, { size: 'L' }] },
  },
};

function mockTeamEnabled(t = teamA) {
  useTeam.mockReturnValue({
    selectedTeamId: 'team-a',
    selectedTeam: t,
    hasTeamSelected: true,
    loading: false,
  });
}

describe('CapacityPlanningPage — sync header', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTeamEnabled();
    useCapacityFlag.mockReturnValue({ enabled: true, loading: false });
    mockListPlans.mockResolvedValue({ plans: [{ fyHalf: 'FY27-H1' }] });
    mockGetPlan.mockResolvedValue(planWithDerived);
  });

  test('sync success shows warnings grouped by type and syncedAt', async () => {
    render(<CapacityPlanningPage />);
    await waitFor(() => expect(screen.getByTestId('capacity-kpi-tiles')).toBeInTheDocument());
    expect(screen.getByTestId('sync-button')).toBeInTheDocument();
    mockSyncPlan.mockResolvedValue({
      ...planWithDerived,
      warnings: [
        { jiraKey: 'TEAM-1', type: 'unsized', message: 'Missing size' },
        { jiraKey: 'TEAM-2', type: 'unmatchedRelease', message: 'No release' },
        { jiraKey: 'TEAM-3', type: 'unsized', message: 'Unknown size ZZZ' },
      ],
      syncedAt: '2026-12-21T10:00:00.000Z',
      cachedAt: '2026-12-21T10:00:00.000Z',
    });
    fireEvent.click(screen.getByTestId('sync-button'));
    await waitFor(() => expect(screen.getByTestId('sync-warnings')).toBeInTheDocument());
    expect(screen.getByTestId('synced-at')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('warnings-toggle'));
    expect(screen.getByTestId('warnings-group-unsized')).toBeInTheDocument();
    expect(screen.getByTestId('warnings-group-unmatchedRelease')).toBeInTheDocument();
    expect(screen.getByTestId('warning-unsized-0')).toBeInTheDocument();
  });

  test('sync with force=true when checked', async () => {
    render(<CapacityPlanningPage />);
    await waitFor(() => expect(screen.getByTestId('sync-button')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('sync-force'));
    mockSyncPlan.mockResolvedValue({ ...planWithDerived, warnings: [], syncedAt: new Date().toISOString() });
    fireEvent.click(screen.getByTestId('sync-button'));
    await waitFor(() => expect(mockSyncPlan).toHaveBeenCalledWith('team-a', 'FY27-H1', { force: true }));
  });

  test('400 manual-only hides button and shows hint', async () => {
    render(<CapacityPlanningPage />);
    await waitFor(() => expect(screen.getByTestId('sync-button')).toBeInTheDocument());
    const err = Object.assign(new Error('manual-only'), { status: 400, body: { error: 'manual-only' } });
    mockSyncPlan.mockRejectedValue(err);
    fireEvent.click(screen.getByTestId('sync-button'));
    await waitFor(() => expect(screen.getByTestId('manual-only-hint')).toBeInTheDocument());
    expect(screen.queryByTestId('sync-button')).not.toBeInTheDocument();
  });

  test('502 shows cached banner with cachedAt', async () => {
    render(<CapacityPlanningPage />);
    await waitFor(() => expect(screen.getByTestId('sync-button')).toBeInTheDocument());
    const err = Object.assign(new Error('JIRA unavailable'), { status: 502, body: { error: 'JIRA timeout', cachedAt: '2026-12-21T09:00:00.000Z' } });
    mockSyncPlan.mockRejectedValue(err);
    fireEvent.click(screen.getByTestId('sync-button'));
    await waitFor(() => expect(screen.getByTestId('sync-cached-banner')).toBeInTheDocument());
    expect(screen.getByTestId('sync-cached-banner')).toHaveTextContent('2026-12-21T09:00:00.000Z');
  });

  test('Overview stacked bar shows no-commit segment', async () => {
    render(<CapacityPlanningPage />);
    await waitFor(() => expect(screen.getByTestId('capacity-stacked-bar')).toBeInTheDocument());
    expect(screen.getByTestId('bar-nocommit-rel-a')).toBeInTheDocument();
    expect(screen.getByTestId('bar-committed-rel-a')).toBeInTheDocument();
  });
});
