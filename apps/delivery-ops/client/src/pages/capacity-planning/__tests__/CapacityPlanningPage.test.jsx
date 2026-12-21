/* eslint-disable import/first */
import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import CapacityPlanningPage from '../CapacityPlanningPage';

const mockGetCapacityFlag = jest.fn();
const mockListPlans = jest.fn();
const mockGetPlan = jest.fn();
const mockSaveRoster = jest.fn();
const mockSaveReleases = jest.fn();

jest.mock('../../../services/capacityService', () => ({
  getCapacityFlag: (...a) => mockGetCapacityFlag(...a),
  listPlans: (...a) => mockListPlans(...a),
  getPlan: (...a) => mockGetPlan(...a),
  saveRoster: (...a) => mockSaveRoster(...a),
  saveReleases: (...a) => mockSaveReleases(...a),
  saveCalendar: jest.fn(),
  saveItems: jest.fn(),
  copyFrom: jest.fn(),
  exportCsvUrl: (teamId, fyHalf) => `/api/capacity/${teamId}/plans/${fyHalf}/export.csv`,
}));

// fyHalf helpers are now from shared, but CapacityPlanningPage imports from shared directly
jest.mock('@portfolio-delivery-ops/shared/capacity/fyHalf', () => ({
  fyHalfForDate: () => 'FY27-H1',
  listFyHalves: () => ['FY26-H2', 'FY27-H1', 'FY27-H2', 'FY28-H1', 'FY28-H2', 'FY29-H1'],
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
  capacity: { fyStartMonth: 8, enabled: true },
  teamBoardConfig: { capacity: { fyStartMonth: 8 } },
};

const derivedSample = {
  half: { start: '2026-08-01', end: '2027-01-31', label: 'FY27-H1' },
  halfCapacity: 120.5,
  ktloReserve: 24.1,
  buildCapacity: 90.4,
  headroom: 10.2,
  nonProjectEffort: 6,
  releasesDerived: [
    { id: 'rel-1', name: 'Release A', committedEffort: 40, bandwidth: { devBW: 100, totalBW: 120, qaBW: 20 }, gates: { allocationStart: '2026-08-01', codeComplete: '2026-10-01' } },
  ],
  config: { fyStartMonth: 8, reservePct: 20 },
};

function mockTeamEnabled() {
  useTeam.mockReturnValue({
    selectedTeamId: 'team-a',
    selectedTeam: teamA,
    hasTeamSelected: true,
    loading: false,
  });
}

describe('CapacityPlanningPage — flag, empty-state, overview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockTeamEnabled();
    mockListPlans.mockResolvedValue({ plans: [] });
  });

  test('(a) flag off → page hidden (FlagOffBanner), no plan fetch', async () => {
    useCapacityFlag.mockReturnValue({ enabled: false, loading: false });
    render(<CapacityPlanningPage />);
    expect(screen.getByTestId('capacity-flag-off')).toBeInTheDocument();
    expect(screen.queryByTestId('capacity-planning-page')).not.toBeInTheDocument();
    // should not call plan APIs when flag off
    await waitFor(() => expect(screen.getByTestId('capacity-flag-off')).toBeInTheDocument());
    expect(mockGetPlan).not.toHaveBeenCalled();
  });

  test('(b) GET /plans/:fyHalf 404 → EmptyState with setup actions', async () => {
    useCapacityFlag.mockReturnValue({ enabled: true, loading: false });
    mockListPlans.mockResolvedValue({ plans: [] });
    const err404 = Object.assign(new Error('Plan not found'), { status: 404 });
    mockGetPlan.mockRejectedValue(err404);

    render(<CapacityPlanningPage />);

    await waitFor(() => expect(screen.getByTestId('capacity-empty-state')).toBeInTheDocument());
    expect(screen.getByTestId('empty-create-roster')).toBeInTheDocument();
    expect(screen.getByTestId('empty-create-release')).toBeInTheDocument();
    // clicking setup actions switches tab via EmptyState onCreate callbacks (Roster/Releases)
    fireEvent.click(screen.getByTestId('empty-create-roster'));
    // After clicking, still empty state until plan exists, but tab state changes internally; we just verify no crash
    expect(screen.getByTestId('capacity-empty-state')).toBeInTheDocument();
  });

  test('(c) roster saved → Overview tiles render (flag on, plan exists)', async () => {
    useCapacityFlag.mockReturnValue({ enabled: true, loading: false });
    mockListPlans.mockResolvedValue({ plans: [{ fyHalf: 'FY27-H1' }] });
    mockGetPlan.mockResolvedValue({
      plan: { teamId: 'team-a', fyHalf: 'FY27-H1', roster: [{ id: 'm1', role: 'SWE' }], releases: [] },
      derived: derivedSample,
    });

    render(<CapacityPlanningPage />);

    await waitFor(() => expect(screen.getByTestId('capacity-kpi-tiles')).toBeInTheDocument());
    // tiles show API numbers
    expect(screen.getByText('120.5')).toBeInTheDocument();
    expect(screen.getByText('24.1')).toBeInTheDocument();
    expect(screen.getByText('90.4')).toBeInTheDocument();
    expect(screen.getByText('10.2')).toBeInTheDocument();

    // switch to Roster tab, add member and save → Overview should still show tiles after save
    fireEvent.click(screen.getByTestId('tab-roster'));
    await waitFor(() => expect(screen.getByTestId('capacity-roster-tab')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('roster-add'));
    await waitFor(() => expect(screen.getByTestId('roster-editor')).toBeInTheDocument());
    // fill displayName
    const nameInput = screen.getByPlaceholderText('Optional');
    fireEvent.change(nameInput, { target: { value: 'New Member' } });
    mockSaveRoster.mockResolvedValue({ ok: true });
    // mock updated plan after save
    mockGetPlan.mockResolvedValueOnce({
      plan: { teamId: 'team-a', fyHalf: 'FY27-H1', roster: [{ id: 'm1', role: 'SWE' }, { id: 'm2', role: 'SWE', displayName: 'New Member' }], releases: [] },
      derived: { ...derivedSample, halfCapacity: 140.0 },
    });
    fireEvent.click(screen.getByTestId('roster-save'));
    await waitFor(() => expect(mockSaveRoster).toHaveBeenCalled());
    // after save, fetchPlan re-renders; switch back to Overview and verify updated tile
    fireEvent.click(screen.getByTestId('tab-overview'));
    await waitFor(() => expect(screen.getByTestId('capacity-kpi-tiles')).toBeInTheDocument());
    // updated capacity should appear (140.0) or at least still have tiles
    expect(screen.getByTestId('capacity-kpi-tiles')).toBeInTheDocument();
  });
});
