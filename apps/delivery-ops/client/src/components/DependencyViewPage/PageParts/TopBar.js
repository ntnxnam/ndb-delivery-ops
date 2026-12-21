import React from 'react';
import { TABS } from './constants';
import { Metric } from './helpers';
import { trainDisplayName, trainStatusLabel } from './constants';

export function PageHeader({ selectedTeam, data }) {
  return (
    <header className="dv-header">
      <h1>Post EC dependency view</h1>
      <span className="dv-badge">read-only</span>
      {selectedTeam?.name ? (
        <span className="dv-meta">{selectedTeam.name}</span>
      ) : null}
      {data?.asOf ? (
        <span className="dv-meta">as of {new Date(data.asOf).toLocaleString()}</span>
      ) : null}
    </header>
  );
}

export function ReleaseFilter({ releases, selectedRelease, setRelease, fetching, refresh }) {
  return (
    <div className="dv-filters dv-filters--release">
      <label>
        Release
        <select
          value={selectedRelease}
          onChange={(e) => setRelease(e.target.value)}
          aria-label="Release"
        >
          {!selectedRelease ? <option value="">Select…</option> : null}
          {releases.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={() => refresh()} disabled={fetching}>
        {fetching ? 'Fetching…' : 'Pull from JIRA'}
      </button>
    </div>
  );
}

export function TrainBanner({ selectedRelease, train }) {
  if (!train.train && !train.status) return null;
  return (
    <div className="dv-train">
      <div>
        <strong>{selectedRelease || '—'}</strong>
        {' ↔ '}
        <strong>{trainDisplayName(train) || 'No partner train configured'}</strong>
        {trainStatusLabel(train) ? (
          <span className="dv-badge" style={{ marginLeft: '0.35rem' }}>
            {trainStatusLabel(train)}
          </span>
        ) : null}
      </div>
      {train.notes ? <p className="dv-col-sub">{train.notes}</p> : null}
      {train.askLabelHint ? (
        <p className="dv-col-sub">
          Partner ask labels on their tickets:{' '}
          <code className="dv-code">{train.askLabelHint}</code>
        </p>
      ) : null}
    </div>
  );
}

export function SnapshotMetrics({ sections, iWaitAll, theyWaitAll, wishlist, trainAsks }) {
  return (
    <div className="dv-metrics" aria-label="Release snapshot">
      <Metric
        section={{ ...sections.partnershipBlockedBy, count: iWaitAll.length }}
        label="We wait on partners"
      />
      <Metric
        section={{ ...sections.partnershipBlocks, count: theyWaitAll.length }}
        label="Partners wait on us"
      />
      <Metric
        section={{ ...sections.wishlist, count: wishlist.length }}
        label="Our wishlist projects"
      />
      <Metric
        section={{ ...sections.trainLabels, count: trainAsks.length }}
        label="Ask labels on partner tickets"
      />
    </div>
  );
}

export function TabsBar({ tab, setTab, tabCounts }) {
  return (
    <div className="dv-tabs" role="tablist" aria-label="Dependency view sections">
      {TABS.map((t) => {
        const count = tabCounts[t.id];
        const selected = tab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`dv-tab-${t.id}`}
            aria-selected={selected}
            aria-controls={`dv-panel-${t.id}`}
            className={`dv-tab${selected ? ' dv-tab--active' : ''}`}
            onClick={() => setTab(t.id)}
            title={t.hint}
          >
            <span className="dv-tab-label">{t.label}</span>
            {typeof count === 'number' ? (
              <span className="dv-tab-count">{count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function ScopeTabs({
  showEwScopes,
  ewScopesForTab,
  ewScope,
  setEwScope,
  ewScopeCounts,
  activeEwMeta,
  componentOptions,
  componentFilter,
  setComponentFilter,
  showIWait,
  showTheyWait,
  _tab,
  setTab,
}) {
  if (!showEwScopes) return null;
  return (
    <>
      <div
        className="dv-subtabs"
        role="tablist"
        aria-label="Partner EW type for this wait direction"
      >
        {ewScopesForTab.map((s) => {
          const count = ewScopeCounts[s.id] ?? 0;
          const selected = ewScope === s.id;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              id={`dv-ew-${s.id}`}
              aria-selected={selected}
              className={`dv-subtab${selected ? ' dv-subtab--active' : ''}`}
              onClick={() => setEwScope(s.id)}
              title={s.hint}
            >
              <span>{s.label}</span>
              <span className="dv-tab-count">{count}</span>
            </button>
          );
        })}
      </div>
      <p className="dv-tab-hint">{activeEwMeta.hint}</p>
      <div className="dv-component-filter">
        <label>
          Component
          <select
            value={componentFilter}
            onChange={(e) => setComponentFilter(e.target.value)}
            aria-label="Filter by partner component"
          >
            <option value="">All components</option>
            {componentOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {componentFilter ? (
          <p className="dv-tab-hint">
            {showIWait
              ? `NDB waits on partners with component ${componentFilter}`
              : `Partners with component ${componentFilter} waiting on NDB`}
          </p>
        ) : null}
      </div>
      {showTheyWait ? (
        <p className="dv-tab-hint">
          Peer NDB ↔ Peer NDB (e.g. ERA epic blocked by ERA bug) is under{' '}
          <button
            type="button"
            className="dv-text-btn"
            onClick={() => {
              setTab('i_wait');
              setEwScope('ndb_peer');
            }}
          >
            We wait on them → Peer NDB
          </button>
          .
        </p>
      ) : null}
    </>
  );
}
