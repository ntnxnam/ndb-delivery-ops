import React from 'react';

function statusDotClass(status) {
  const s = String(status || 'track_trend').toLowerCase();
  if (s === 'healthy') return 'healthy';
  if (s === 'monitoring') return 'monitoring';
  if (s === 'off_track') return 'off_track';
  return 'track_trend';
}

function statusLabel(status) {
  const map = { healthy: 'Healthy', monitoring: 'Monitoring', off_track: 'Off Track', track_trend: 'Track Trend' };
  return map[status] || status;
}

function formatSubline(stage) {
  const b = stage.breakdown || {};
  const id = stage.id;
  if (id === 'shipped') {
    // show releases QI or count
    if (b.releases && b.releases.length) {
      const names = b.releases.map(r => r.release).join(', ');
      const qi = b.qi != null ? `QI ${b.qi}%` : '';
      if (qi) return `${qi} · ${names}`;
      return names || `${stage.value} release(s)`;
    }
    if (b.qi != null) return `QI ${b.qi}%`;
    return b.gaCount != null ? `${b.gaCount} in window` : '';
  }
  if (id === 'field') {
    return `Linked to defects: ${b.linkedCases ?? 0}`;
  }
  if (id === 'oncall_th') {
    return `Created ${b.created ?? 0} · Resolved ${b.resolved ?? 0} · Open ${b.open ?? 0}`;
  }
  if (id === 'became_cfd_cfi') {
    const rate = b.conversionRate != null ? `${b.conversionRate}% of resolved` : '';
    return `${b.value ?? stage.value} escalated${rate ? ` · ${rate}` : ''}`;
  }
  if (id === 'critical') {
    return `Top CFD ${b.topCfd ?? 0} · Top CFI ${b.topCfi ?? 0}`;
  }
  if (id === 'back_in_product') {
    const shipped = b.fixedShipped ?? stage.value;
    const outstanding = b.outstanding ?? 0;
    const median = b.medianDays != null ? ` · median ${b.medianDays}d` : '';
    return `${shipped} shipped · ${outstanding} outstanding${median}`;
  }
  return b.note || '';
}

function displayCount(stage) {
  // large underlined count 22px
  const id = stage.id;
  if (id === 'shipped') {
    // if QI single release, show QI% else count
    const b = stage.breakdown || {};
    if (b.qi != null && b.releases && b.releases.length === 1) return `${b.qi}% QI`;
    if (b.qi != null && b.releases && b.releases.length > 1) return `${stage.value} releases`;
    return String(stage.value);
  }
  if (id === 'back_in_product') {
    // show shipped count
    const b = stage.breakdown || {};
    return String(b.fixedShipped ?? stage.value);
  }
  if (id === 'oncall_th') {
    // spec: 6 open
    const b = stage.breakdown || {};
    const open = b.open ?? stage.value;
    return `${open} open`;
  }
  if (id === 'critical') {
    const b = stage.breakdown || {};
    const open = b.value ?? stage.value;
    return `${open} open`;
  }
  return String(stage.value);
}

function Node({ stage, selected, onSelect }) {
  if (!stage) return <div className="ql-node ql-node--placeholder" />;
  const dot = statusDotClass(stage.status);
  const isSelected = selected === stage.id;
  return (
    <div className={`ql-node ${isSelected ? 'selected' : ''}`}>
      <div className="ql-node-head">
        <span className="ql-node-name">{stageOrderLabel(stage.id)} · {stage.label}</span>
        <span className="ql-status" role="status" aria-label={statusLabel(stage.status)}>
          <span className={`ql-dot ${dot}`} aria-hidden="true" />
          <span>{statusLabel(stage.status)}</span>
        </span>
      </div>
      <button type="button" className="ql-node-count" onClick={() => onSelect(stage.id)} aria-label={`Show ${stage.label}: ${displayCount(stage)}`} aria-expanded={isSelected} aria-controls="ql-drill">
        {displayCount(stage)}
      </button>
      <div className="ql-node-sub">{formatSubline(stage)}</div>
    </div>
  );
}

function stageOrderLabel(id) {
  const m = { shipped: '1', field: '2', oncall_th: '3', became_cfd_cfi: '4', critical: '5', back_in_product: '6' };
  return m[id] || '';
}

export default function LoopHero({ stages, selectedStage, onSelect, showAudit }) {
  const byId = (id) => stages.find(s => s.id === id);
  const s1 = byId('shipped');
  const s2 = byId('field');
  const s3 = byId('oncall_th');
  const s4 = byId('became_cfd_cfi');
  const s5 = byId('critical');
  const s6 = byId('back_in_product');

  const handleSelect = (id) => {
    if (selectedStage === id) onSelect(null);
    else onSelect(id);
  };

  return (
    <div className="ql-loop-wrap" role="region" aria-label="Quality loop six stages">
      <h3 className="ql-loop-title">The loop</h3>
      <div className="ql-loop" role="list">
        <Node stage={s1} selected={selectedStage} onSelect={handleSelect} />
        <div className="ql-loop-arrow" aria-hidden="true">→</div>
        <Node stage={s2} selected={selectedStage} onSelect={handleSelect} />
        <div className="ql-loop-arrow" aria-hidden="true">→</div>
        <Node stage={s3} selected={selectedStage} onSelect={handleSelect} />
        {showAudit && s3 && s3.value === 0 && s3.breakdown && (
          <div className="ql-oncall-audit" role="note">OnCall+TH 0 — no open items in window (created {String(s3.breakdown.created)} · resolved {String(s3.breakdown.resolved)})</div>
        )}

        <div className="ql-loop-arrow" aria-hidden="true">↑</div>
        <div className="ql-loop-caption">fixes ship back into the next release</div>
        <div className="ql-loop-arrow" aria-hidden="true">↓</div>

        <Node stage={s6} selected={selectedStage} onSelect={handleSelect} />
        <div className="ql-loop-arrow" aria-hidden="true">←</div>
        <Node stage={s5} selected={selectedStage} onSelect={handleSelect} />
        <div className="ql-loop-arrow" aria-hidden="true">←</div>
        <Node stage={s4} selected={selectedStage} onSelect={handleSelect} />
      </div>
    </div>
  );
}
