import React, { useState, useEffect, useCallback, useMemo } from 'react';
import SvpStatRow from './SvpStatRow';
import SvpExpandPanel from './SvpExpandPanel';
import ServiceabilityImage from './ServiceabilityImage';

/**
 * Mapping from loop stage id -> SVP card meta.
 * Pure projection — no new JQL, no new fetch.
 */
const CARD_DEFS = [
  { stageId: 'shipped', id: 'shipped', label: 'Shipped' },
  { stageId: 'field', id: 'field', label: 'Field Cases' },
  { stageId: 'became_cfd_cfi', id: 'became_cfd_cfi', label: 'Became CFD/CFI' },
  { stageId: 'critical', id: 'critical', label: 'Critical Open' },
  { stageId: 'back_in_product', id: 'back_in_product', label: 'Back in Product' },
];

function formatSubline(stage) {
  const b = stage.breakdown || {};
  const id = stage.id;
  if (id === 'shipped') {
    if (b.releases && b.releases.length) {
      const names = b.releases.map((r) => r.release).join(', ');
      const qi = b.qi != null ? `QI ${b.qi}%` : '';
      if (qi) return `${qi} · ${names}`;
      return names || `${stage.value} release(s)`;
    }
    if (b.qi != null) return `QI ${b.qi}%`;
    return b.gaCount != null ? `${b.gaCount} in window` : '';
  }
  if (id === 'field') return `Linked to defects: ${b.linkedCases ?? 0}`;
  if (id === 'oncall_th') return `Created ${b.created ?? 0} · Resolved ${b.resolved ?? 0} · Open ${b.open ?? 0}`;
  if (id === 'became_cfd_cfi') {
    const rate = b.conversionRate != null ? `${b.conversionRate}% of resolved` : '';
    return `${b.value ?? stage.value} escalated${rate ? ` · ${rate}` : ''}`;
  }
  if (id === 'critical') return `Top CFD ${b.topCfd ?? 0} · Top CFI ${b.topCfi ?? 0}`;
  if (id === 'back_in_product') {
    const shipped = b.fixedShipped ?? stage.value;
    const outstanding = b.outstanding ?? 0;
    const median = b.medianDays != null ? ` · median ${b.medianDays}d` : '';
    return `${shipped} shipped · ${outstanding} outstanding${median}`;
  }
  return b.note || '';
}

function displayValue(stage) {
  const b = stage.breakdown || {};
  if (stage.id === 'shipped' && b.qi != null && b.releases && b.releases.length === 1) return `${b.qi}% QI`;
  if (stage.id === 'back_in_product') return String(b.fixedShipped ?? stage.value);
  return String(stage.value ?? 0);
}

function deriveSvpCards(stages) {
  if (!Array.isArray(stages)) return [];
  const byId = new Map(stages.map((s) => [s.id, s]));
  return CARD_DEFS.map((def) => {
    const stage = byId.get(def.stageId);
    if (!stage) return null;
    return {
      id: def.id,
      label: def.label,
      value: displayValue(stage),
      subline: formatSubline(stage),
      status: stage.status || 'track_trend',
      stage,
    };
  }).filter(Boolean);
}

export default function SvpPulseSection({ data, windowLabel, period, value, release, onSaveManual }) {
  const [expandedId, setExpandedId] = useState(null);

  const cards = useMemo(() => deriveSvpCards(data?.stages), [data]);

  const dashboardUrl = data?.salesforce?.dashboardUrl || data?.config?.salesforceDashboardUrl || '';
  const imageSrc = data?.salesforce?.imagePath || data?.config?.salesforceImagePath || '/assets/serviceability-ndb.png';

  const handleExpand = useCallback((id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  const handleClose = useCallback(() => setExpandedId(null), []);

  // Reset on period/value/release change
  useEffect(() => {
    setExpandedId(null);
  }, [period, value, release]);

  // Esc closes panel
  useEffect(() => {
    if (!expandedId) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setExpandedId(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expandedId]);

  const expandedCard = useMemo(
    () => (expandedId ? cards.find((c) => c.id === expandedId) || null : null),
    [cards, expandedId],
  );

  const jiraBaseUrl = data?.config?.jiraBaseUrl || '';

  return (
    <section className="svp-pulse-section" aria-label="SVP Pulse">
      <h2 className="svp-pulse-heading">SVP Pulse — stats first</h2>
      <SvpStatRow cards={cards} expandedId={expandedId} onExpand={handleExpand} windowLabel={windowLabel} />
      {expandedCard && (
        <SvpExpandPanel
          card={expandedCard}
          data={data}
          windowLabel={windowLabel}
          jiraBaseUrl={jiraBaseUrl}
          onClose={handleClose}
        />
      )}
      <ServiceabilityImage
        src={imageSrc}
        dashboardUrl={dashboardUrl}
        data={data}
        period={period}
        value={value}
        onSaveManual={onSaveManual}
      />
    </section>
  );
}

export { deriveSvpCards };
