/* eslint-disable import/first */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { TimelineTab } from '../TimelineTab';

const derived = {
  half: { start: '2026-08-01', end: '2027-01-31', label: 'FY27-H1' },
  config: {
    fyStartMonth: 8,
    gates: [
      { key: 'allocationStart', label: 'EC' },
      { key: 'commitGate', label: 'CG' },
      { key: 'codeComplete', label: 'CC' },
      { key: 'ship', label: 'PG' },
    ],
  },
  releasesDerived: [
    {
      id: 'rel-a',
      name: 'Release A',
      gates: { allocationStart: '2026-08-03', commitGate: '2026-09-15', codeComplete: '2026-10-30', ship: '2026-12-18' },
      itemsDerived: [
        { id: 'TEAM-1', jiraKey: 'TEAM-1', priority: 1, title: 'Feature one', commitStatus: 'Commit', effortDays: 10, qaEffortDays: 2, devStart: '2026-08-03', devFinish: '2026-08-10', qaStart: '2026-10-30', qaFinish: '2026-11-02', schedule: { devStart: '2026-08-03', devFinish: '2026-08-10', qaStart: '2026-10-30', qaFinish: '2026-11-02', fySplit: { half: 'FY27-H1', devDays: 10, qaDays: 2, inHalf: 12, spill: 0 }, spillsToNextHalf: false }, fySplit: { half: 'FY27-H1', devDays: 10, qaDays: 2, inHalf: 12, spill: 0 }, spillsToNextHalf: false },
        { id: 'TEAM-2', jiraKey: 'TEAM-2', priority: 2, title: 'Spill feature', commitStatus: 'Commit', effortDays: 5, qaEffortDays: 0, devStart: '2026-08-11', devFinish: '2026-08-15', schedule: { devStart: '2026-08-11', devFinish: '2026-08-15', qaStart: null, qaFinish: null, fySplit: { half: 'FY27-H1', devDays: 3, qaDays: 0, inHalf: 3, spill: 2 }, spillsToNextHalf: true }, fySplit: { half: 'FY27-H1', devDays: 3, qaDays: 0, inHalf: 3, spill: 2 }, spillsToNextHalf: true },
        { id: 'TEAM-3', jiraKey: 'TEAM-3', priority: 3, title: 'No commit item', commitStatus: 'No Commit – Exceeds Bandwidth', effortDays: 20, devStart: null, devFinish: null, schedule: null, spillsToNextHalf: false },
      ],
    },
  ],
};

const plan = { teamId: 'team-a', fyHalf: 'FY27-H1', releases: [{ id: 'rel-a', name: 'Release A' }] };

describe('TimelineTab', () => {
  test('renders dev and QA bars for committed items', () => {
    render(<TimelineTab plan={plan} derived={derived} />);
    expect(screen.getByTestId('timeline-svg')).toBeInTheDocument();
    expect(screen.getByTestId('timeline-dev-bar-TEAM-1')).toBeInTheDocument();
    expect(screen.getByTestId('timeline-qa-bar-TEAM-1')).toBeInTheDocument();
  });

  test('renders gate lines from config', () => {
    render(<TimelineTab plan={plan} derived={derived} />);
    expect(screen.getByTestId('gate-line-allocationStart')).toBeInTheDocument();
    expect(screen.getByTestId('gate-line-codeComplete')).toBeInTheDocument();
    expect(screen.getByTestId('gate-line-ship')).toBeInTheDocument();
  });

  test('half boundary shaded and spill badge shown', () => {
    render(<TimelineTab plan={plan} derived={derived} />);
    expect(screen.getByTestId('half-boundary')).toBeInTheDocument();
    expect(screen.getByTestId('half-shade')).toBeInTheDocument();
    expect(screen.getByTestId('timeline-spill-TEAM-2')).toBeInTheDocument();
    expect(screen.queryByTestId('timeline-spill-TEAM-1')).not.toBeInTheDocument();
  });

  test('No-Commit greyed with no bars and toggle hides them', () => {
    render(<TimelineTab plan={plan} derived={derived} />);
    expect(screen.getByTestId('timeline-row-TEAM-3')).toBeInTheDocument();
    expect(screen.getByTestId('timeline-nocommit-TEAM-3')).toBeInTheDocument();
    expect(screen.queryByTestId('timeline-dev-bar-TEAM-3')).not.toBeInTheDocument();
    // toggle off hides No-Commit
    const toggle = screen.getByTestId('timeline-toggle-nocommit');
    expect(toggle.checked).toBe(true);
    fireEvent.click(toggle);
    expect(screen.queryByTestId('timeline-row-TEAM-3')).not.toBeInTheDocument();
    expect(screen.getByTestId('timeline-row-TEAM-1')).toBeInTheDocument();
  });

  test('hover shows dates and fySplit', () => {
    render(<TimelineTab plan={plan} derived={derived} />);
    const bar = screen.getByTestId('timeline-dev-bar-TEAM-1');
    fireEvent.mouseEnter(bar);
    expect(screen.getByTestId('timeline-hover-TEAM-1')).toBeInTheDocument();
    expect(screen.getByTestId('timeline-hover-TEAM-1').textContent).toMatch(/FY27-H1/);
  });
});

describe('BacklogTab — FY split column', () => {
  test('FY split column and spill badge', async () => {
    const { BacklogTab } = await import('../BacklogTab');
    const backlogPlan = {
      teamId: 'team-a',
      fyHalf: 'FY27-H1',
      releases: [{ id: 'rel-a', name: 'Release A' }],
      items: [
        { id: 'TEAM-1', source: 'jira', jiraKey: 'TEAM-1', title: 'Feature one', kind: 'build', releaseId: 'rel-a', priority: 1, estimate: { mode: 'tshirt', size: 'M' }, bufferPct: 0 },
        { id: 'TEAM-2', source: 'jira', jiraKey: 'TEAM-2', title: 'Spill', kind: 'build', releaseId: 'rel-a', priority: 2, estimate: { mode: 'tshirt', size: 'M' }, bufferPct: 0 },
      ],
    };
    const backlogDerived = {
      half: { start: '2026-08-01', end: '2027-01-31', label: 'FY27-H1' },
      releasesDerived: [
        {
          id: 'rel-a',
          name: 'Release A',
          itemsDerived: [
            { id: 'TEAM-1', priority: 1, effortDays: 10, commitStatus: 'Commit', projectedFinish: '2026-09-01', devStart: '2026-08-03', devFinish: '2026-08-10', fySplit: { half: 'FY27-H1', devDays: 10, qaDays: 0, inHalf: 10, spill: 0 }, schedule: { fySplit: { half: 'FY27-H1', devDays: 10, qaDays: 0, inHalf: 10, spill: 0 }, spillsToNextHalf: false }, spillsToNextHalf: false },
            { id: 'TEAM-2', priority: 2, effortDays: 10, commitStatus: 'Commit', projectedFinish: '2026-08-15', devStart: '2026-08-11', devFinish: '2026-08-15', fySplit: { half: 'FY27-H1', devDays: 5, qaDays: 0, inHalf: 5, spill: 5 }, schedule: { fySplit: { half: 'FY27-H1', devDays: 5, qaDays: 0, inHalf: 5, spill: 5 }, spillsToNextHalf: true }, spillsToNextHalf: true },
          ],
        },
      ],
      config: { fyStartMonth: 8, tshirt: [{ size: 'M' }] },
    };
    render(<BacklogTab plan={backlogPlan} derived={backlogDerived} onSave={jest.fn()} saving={false} />);
    expect(screen.getByTestId('fy-split-TEAM-1')).toBeInTheDocument();
    expect(screen.getByTestId('fy-split-TEAM-1')).toHaveTextContent('FY27-H1');
    expect(screen.getByTestId('spill-badge-TEAM-2')).toBeInTheDocument();
    expect(screen.queryByTestId('spill-badge-TEAM-1')).not.toBeInTheDocument();
  });
});
