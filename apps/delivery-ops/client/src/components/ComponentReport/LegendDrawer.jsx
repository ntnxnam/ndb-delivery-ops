import React, { useState } from 'react';
import { Card } from '../../design-system';

const SECTIONS = [
  {
    heading: 'Row symbols (Key column)',
    items: [
      { symbol: '*', desc: 'fixVersion mismatch — child tickets in different release than parent' },
      { symbol: '⚠', desc: 'affectedVersion anomaly — ERA Future or Triage' },
    ],
  },
  {
    heading: 'Column headers',
    items: [
      { symbol: '↑', desc: 'Outstanding count — open items still needing work' },
      { symbol: 'Bugs ↑', desc: 'Open Bug-type issues under this project' },
      { symbol: 'Tasks+UnitTests ↑', desc: 'Open Task and Unit Test items' },
    ],
  },
  {
    heading: 'Cell content',
    items: [
      { symbol: 'N open', desc: 'Number of outstanding issues in that category' },
      { symbol: '🔴 N P0', desc: 'Blocker-priority sub-count' },
      { symbol: '⚠ N P1', desc: 'Critical-priority sub-count' },
      { symbol: '✓ N done', desc: 'Completed items in this category' },
    ],
  },
  {
    heading: 'Health indicators',
    items: [
      { symbol: '🟢', desc: 'Green — healthy: 0–1 P0s, under 20d' },
      { symbol: '🟡', desc: 'Yellow — at risk: 2–3 P0s or P0 20–30d' },
      { symbol: '🔴', desc: 'Red — critical: P0 >30d or >3 P0s or deferral >25%' },
    ],
  },
];

export function LegendDrawer() {
  const [open, setOpen] = useState(false);
  return (
    <Card className="cr-legend-panel">
      <button className="cr-legend-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="cr-legend-toggle-label">Legend — what do the symbols mean?</span>
        <span className="cr-accordion-chevron">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="cr-legend-body">
          {SECTIONS.map((sec) => (
            <div key={sec.heading} className="cr-legend-section">
              <div className="cr-legend-section-heading">{sec.heading}</div>
              <table className="cr-legend-table">
                <tbody>
                  {sec.items.map((item) => (
                    <tr key={item.symbol}>
                      <td className="cr-legend-symbol"><code>{item.symbol}</code></td>
                      <td className="cr-legend-desc">{item.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
