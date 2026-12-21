/* eslint-disable import/first */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { BacklogTab } from '../BacklogTab';

const releases = [
  { id: 'rel-a', name: 'Release A' },
  { id: 'rel-b', name: 'Release B' },
];

const plan = {
  teamId: 'team-a',
  fyHalf: 'FY27-H1',
  roster: [{ id: 'm1', role: 'SWE', allocationPct: 100 }],
  releases,
  items: [
    { id: 'TEAM-1', source: 'jira', jiraKey: 'TEAM-1', title: 'Feature one', kind: 'build', workstream: 'Search', releaseId: 'rel-a', priority: 1, estimate: { mode: 'tshirt', size: 'M' }, bufferPct: 0.1, qaEffortDays: 2 },
    { id: 'TEAM-2', source: 'jira', jiraKey: 'TEAM-2', title: 'Feature two', kind: 'build', workstream: 'Platform', releaseId: 'rel-a', priority: 2, estimate: { mode: 'tshirt', size: 'S' }, bufferPct: 0, qaEffortDays: 1 },
    { id: 'manual-1', source: 'manual', title: 'Manual work', kind: 'ktlo', workstream: 'Ops', releaseId: 'rel-b', priority: 3, estimate: { mode: 'tshirt', size: 'L' }, bufferPct: 0.2, qaEffortDays: 0 },
    { id: 'TEAM-3', source: 'jira', jiraKey: 'TEAM-3', title: 'Orphan', kind: 'build', releaseId: null, priority: 4, estimate: { mode: 'tshirt', size: null }, bufferPct: 0 },
  ],
};

const derived = {
  half: { start: '2026-08-01', end: '2027-01-31', label: 'FY27-H1' },
  halfCapacity: 100,
  ktloReserve: 20,
  buildCapacity: 80,
  headroom: 10,
  releasesDerived: [
    {
      id: 'rel-a',
      name: 'Release A',
      bandwidth: { devBW: 50, totalBW: 60, qaBW: 10 },
      committedEffort: 20,
      summary: { noCommitEffort: 5, committedCount: 1, noCommitCount: 1 },
      itemsDerived: [
        { id: 'TEAM-1', priority: 1, effortDays: 12.5, qaEffortDays: 2, commitStatus: 'Commit', commitReason: 'Fits', projectedFinish: '2026-09-10', fySplit: { inHalf: 12.5, spill: 0 } },
        { id: 'TEAM-2', priority: 2, effortDays: 8, qaEffortDays: 1, commitStatus: 'No Commit – Exceeds Bandwidth', commitReason: 'Cumulative 20.5 > devBW 15', projectedFinish: '2026-10-05', fySplit: { inHalf: 8, spill: 0 } },
      ],
    },
    {
      id: 'rel-b',
      name: 'Release B',
      bandwidth: { devBW: 40, totalBW: 50, qaBW: 8 },
      committedEffort: 15,
      summary: { noCommitEffort: 0, committedCount: 1, noCommitCount: 0 },
      itemsDerived: [
        { id: 'manual-1', priority: 3, effortDays: 15, qaEffortDays: 0, commitStatus: 'Commit', commitReason: 'Fits', projectedFinish: '2026-09-20', fySplit: { inHalf: 15, spill: 0 } },
      ],
    },
  ],
  config: { fyStartMonth: 8, reservePct: 20, tshirt: [{ size: 'XS' }, { size: 'S' }, { size: 'M' }, { size: 'L' }, { size: 'XL' }] },
};

describe('BacklogTab — table, reorder, edit, add/delete', () => {
  test('table renders derived values (effort, status, finish, badges)', () => {
    const onSave = jest.fn().mockResolvedValue({});
    render(<BacklogTab plan={plan} derived={derived} onSave={onSave} saving={false} />);
    // title + effort + status + finish
    expect(screen.getByTestId('backlog-table')).toBeInTheDocument();
    expect(screen.getByText('Feature one')).toBeInTheDocument();
    expect(screen.getByText('12.5')).toBeInTheDocument();
    expect(screen.getByTestId('status-TEAM-1')).toHaveTextContent('Commit');
    expect(screen.getByTestId('status-TEAM-2')).toHaveTextContent('No Commit');
    expect(screen.getByText('2026-09-10')).toBeInTheDocument();
    // jiraKey vs manual
    expect(screen.getByTestId('backlog-jirakey-TEAM-1')).toHaveTextContent('TEAM-1');
    expect(screen.getByTestId('backlog-manual-manual-1')).toHaveTextContent('manual');
    // badges: unsized for TEAM-3 (size null), unmatchedRelease for TEAM-3 (releaseId null)
    expect(screen.getByTestId('badge-unsized-TEAM-3')).toBeInTheDocument();
    expect(screen.getByTestId('badge-unmatched-TEAM-3')).toBeInTheDocument();
  });

  test('filters by release, status, kind', () => {
    const onSave = jest.fn().mockResolvedValue({});
    render(<BacklogTab plan={plan} derived={derived} onSave={onSave} saving={false} />);
    expect(screen.getByTestId('backlog-row-TEAM-1')).toBeInTheDocument();
    expect(screen.getByTestId('backlog-row-manual-1')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('backlog-filter-release'), { target: { value: 'rel-a' } });
    expect(screen.getByTestId('backlog-row-TEAM-1')).toBeInTheDocument();
    expect(screen.queryByTestId('backlog-row-manual-1')).not.toBeInTheDocument();
    fireEvent.change(screen.getByTestId('backlog-filter-release'), { target: { value: 'all' } });
    fireEvent.change(screen.getByTestId('backlog-filter-status'), { target: { value: 'noCommit' } });
    expect(screen.getByTestId('backlog-row-TEAM-2')).toBeInTheDocument();
    expect(screen.queryByTestId('backlog-row-TEAM-1')).not.toBeInTheDocument();
  });

  test('keyboard reorder sends new priorities within release', async () => {
    const onSave = jest.fn().mockResolvedValue({});
    render(<BacklogTab plan={plan} derived={derived} onSave={onSave} saving={false} />);
    // filter to rel-a to have only TEAM-1 and TEAM-2
    fireEvent.change(screen.getByTestId('backlog-filter-release'), { target: { value: 'rel-a' } });
    // TEAM-1 priority 1, TEAM-2 priority 2; move TEAM-1 down via keyboard
    fireEvent.click(screen.getByTestId('backlog-down-TEAM-1'));
    expect(onSave).toHaveBeenCalledTimes(1);
    const savedItems = onSave.mock.calls[0][0];
    const t1 = savedItems.find((i) => i.id === 'TEAM-1');
    const t2 = savedItems.find((i) => i.id === 'TEAM-2');
    expect(t1.priority).toBe(2);
    expect(t2.priority).toBe(1);
    // overrides should be set for Jira items
    expect(t1.overrides.priority).toBe(2);
    expect(t2.overrides.priority).toBe(1);
  });

  test('override edit on Jira item stores overrides', async () => {
    const onSave = jest.fn().mockResolvedValue({});
    render(<BacklogTab plan={plan} derived={derived} onSave={onSave} saving={false} />);
    fireEvent.click(screen.getByTestId('backlog-edit-TEAM-1'));
    expect(screen.getByTestId('backlog-edit-form')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('backlog-edit-size'), { target: { value: 'L' } });
    fireEvent.change(screen.getByTestId('backlog-edit-buffer'), { target: { value: '20' } });
    fireEvent.change(screen.getByTestId('backlog-edit-kind'), { target: { value: 'nonProject' } });
    fireEvent.click(screen.getByTestId('backlog-edit-save'));
    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0].find((i) => i.id === 'TEAM-1');
    expect(saved.estimate.size).toBe('L');
    expect(saved.overrides.estimate.size).toBe('L');
    expect(saved.kind).toBe('nonProject');
    expect(saved.overrides.kind).toBe('nonProject');
    expect(saved.bufferPct).toBeCloseTo(0.2);
  });

  test('add manual item and delete manual item (Jira cannot be deleted)', async () => {
    const onSave = jest.fn().mockResolvedValue({});
    render(<BacklogTab plan={plan} derived={derived} onSave={onSave} saving={false} />);
    // add
    fireEvent.click(screen.getByTestId('backlog-add-toggle'));
    fireEvent.change(screen.getByTestId('backlog-add-title'), { target: { value: 'New manual' } });
    fireEvent.change(screen.getByTestId('backlog-add-kind'), { target: { value: 'build' } });
    fireEvent.click(screen.getByTestId('backlog-add-save'));
    expect(onSave).toHaveBeenCalledTimes(1);
    const added = onSave.mock.calls[0][0].find((i) => i.title === 'New manual');
    expect(added).toBeDefined();
    expect(added.source).toBe('manual');

    // delete manual — exists delete button, jira does not
    onSave.mockClear();
    render(<BacklogTab plan={plan} derived={derived} onSave={onSave} saving={false} />);
    expect(screen.getByTestId('backlog-delete-manual-1')).toBeInTheDocument();
    expect(screen.queryByTestId('backlog-delete-TEAM-1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('backlog-delete-manual-1'));
    expect(onSave).toHaveBeenCalledTimes(1);
    const afterDelete = onSave.mock.calls[0][0];
    expect(afterDelete.find((i) => i.id === 'manual-1')).toBeUndefined();
  });

  test('optimistic rollback on error', async () => {
    const onSave = jest.fn().mockRejectedValue(new Error('network fail'));
    render(<BacklogTab plan={plan} derived={derived} onSave={onSave} saving={false} />);
    fireEvent.click(screen.getByTestId('backlog-delete-manual-1'));
    // wait for promise rejection to be handled
    await screen.findByTestId('backlog-error');
    expect(screen.getByTestId('backlog-error')).toHaveTextContent('network fail');
  });
});
