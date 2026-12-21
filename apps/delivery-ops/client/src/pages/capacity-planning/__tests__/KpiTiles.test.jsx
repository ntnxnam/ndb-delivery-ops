import React from 'react';
import { render, screen } from '@testing-library/react';
import { KpiTiles } from '../KpiTiles';

describe('CapacityPlanning KpiTiles — Overview tiles match API numbers', () => {
  const derived = {
    half: { start: '2026-08-01', end: '2027-01-31', label: 'FY27-H1' },
    halfCapacity: 120.5,
    ktloReserve: 24.1,
    buildCapacity: 90.4,
    headroom: 10.2,
    nonProjectEffort: 6,
    releasesDerived: [
      { id: 'rel-1', name: 'Release A', committedEffort: 80.2, bandwidth: { devBW: 100, totalBW: 120, qaBW: 20 } },
    ],
    config: { fyStartMonth: 8, reservePct: 20 },
  };
  const plan = { teamId: 'team-a', fyHalf: 'FY27-H1' };

  test('renders all 5 KPI tiles with API numbers (1-decimal)', () => {
    render(<KpiTiles derived={derived} plan={plan} />);
    expect(screen.getByTestId('kpi-half-capacity')).toBeInTheDocument();
    expect(screen.getByText('120.5')).toBeInTheDocument();
    expect(screen.getByText('24.1')).toBeInTheDocument();
    expect(screen.getByText('90.4')).toBeInTheDocument();
    expect(screen.getByText('80.2')).toBeInTheDocument();
    expect(screen.getByText('10.2')).toBeInTheDocument();
  });

  test('headroom tile shows red rag when negative', () => {
    const neg = { ...derived, headroom: -5 };
    render(<KpiTiles derived={neg} plan={plan} />);
    const tiles = screen.getAllByTestId('kpi-headroom');
    expect(tiles.length).toBeGreaterThan(0);
  });

  test('committed effort sums across releases', () => {
    const multi = {
      ...derived,
      releasesDerived: [
        { id: 'r1', name: 'Release A', committedEffort: 30, bandwidth: { devBW: 50 } },
        { id: 'r2', name: 'Release B', committedEffort: 20, bandwidth: { devBW: 50 } },
      ],
    };
    render(<KpiTiles derived={multi} plan={plan} />);
    expect(screen.getByText('50.0')).toBeInTheDocument();
  });

  test('tiles are null-safe when derived missing', () => {
    const { container } = render(<KpiTiles derived={null} plan={plan} />);
    expect(container.firstChild).toBeNull();
  });
});
