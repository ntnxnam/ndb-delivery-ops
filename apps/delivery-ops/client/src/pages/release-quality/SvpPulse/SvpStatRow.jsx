import React, { useCallback } from 'react';

function dotClass(status) {
  const s = String(status || 'track_trend').toLowerCase();
  if (s === 'healthy') return 'healthy';
  if (s === 'monitoring') return 'monitoring';
  if (s === 'off_track') return 'off_track';
  return 'track_trend';
}

function Card({ card, isExpanded, onExpand }) {
  const handleClick = useCallback(() => {
    onExpand(card.id);
  }, [card.id, onExpand]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onExpand(card.id);
    }
  }, [card.id, onExpand]);

  return (
    <button
      type="button"
      className={`svp-card ${isExpanded ? 'svp-card--active' : ''}`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-expanded={isExpanded}
      aria-label={`${card.label}: ${card.value}`}
    >
      <span className="svp-card-head">
        <span className={`svp-dot ${dotClass(card.status)}`} aria-hidden="true" />
        <span className="svp-card-label">{card.label}</span>
      </span>
      <span className="svp-card-value">{card.value}</span>
      <span className="svp-card-subline">{card.subline}</span>
    </button>
  );
}

export default function SvpStatRow({ cards, expandedId, onExpand }) {
  if (!cards || cards.length === 0) return null;
  return (
    <div className="svp-pulse-row" role="list">
      {cards.map((card) => (
        <div key={card.id} role="listitem">
          <Card card={card} isExpanded={expandedId === card.id} onExpand={onExpand} />
        </div>
      ))}
    </div>
  );
}
