import React, { useEffect, useMemo, useState, useContext } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useComponentReport } from '../../hooks/useComponentReport';
import { HealthCard } from './HealthCard';
import { ProjectsTable } from './ProjectsTable';
import { KpiChips } from './KpiChips';
import { LegendDrawer } from './LegendDrawer';
import { Card, SectionPanel, Pill, GateChipStrip } from '../../design-system';
import TeamContext from '../../contexts/TeamContext';
import { useJiraConfig } from '../../utils/jiraConfig';
import { jiraSearchUrl } from '../../utils/componentReportJql';
import { authenticatedGet, getApiBase } from '../../shared/services/apiService';
import './ComponentReport.css';

const API_BASE = getApiBase();

export const ComponentReport = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramComponent = searchParams.get('component') || '';
  const paramReleases = searchParams.get('releases') || '';
  const paramTeam = searchParams.get('team') || '';

  const { jiraBaseUrl } = useJiraConfig();
  const teamCtx = useContext(TeamContext);

  const resolvedTeamId = useMemo(() => {
    if (paramTeam) return paramTeam;
    if (teamCtx?.selectedTeamId) return teamCtx.selectedTeamId;
    if (teamCtx?.teams?.length > 0) return teamCtx.teams[0].id;
    return '';
  }, [paramTeam, teamCtx?.selectedTeamId, teamCtx?.teams]);

  const teamDisplayName = useMemo(() => {
    const t = teamCtx?.teams?.find((x) => x.id === resolvedTeamId);
    return t?.name || resolvedTeamId || '—';
  }, [teamCtx?.teams, resolvedTeamId]);

  const {
    componentList, componentListLoading, componentListError,
    selectedComponent, setSelectedComponent,
    availableReleases, selectedReleases, setSelectedReleases,
    healthData, actionItems, tabData, tabDataLoading, tabDataError, fetchedAt,
    drill, setDrill, fetchComponents, fetchReportData,
  } = useComponentReport(resolvedTeamId);

  const [orgChain, setOrgChain] = useState(null);
  const [_orgChainLoading, setOrgChainLoading] = useState(false);

  useEffect(() => {
    if (!healthData || !selectedComponent) {
      setOrgChain(null);
      return;
    }
    if (!resolvedTeamId) return;
    setOrgChainLoading(true);
    const url = `${API_BASE}/api/org/chain?component=${encodeURIComponent(selectedComponent)}&team=${encodeURIComponent(resolvedTeamId)}`;
    authenticatedGet(url)
      .then((res) => setOrgChain(res.data || res))
      .catch(() => setOrgChain(null))
      .finally(() => setOrgChainLoading(false));
  }, [healthData, selectedComponent, resolvedTeamId]);

  useEffect(() => {
    if (paramComponent && paramComponent !== selectedComponent) setSelectedComponent(paramComponent);
  }, [paramComponent, selectedComponent, setSelectedComponent]);

  useEffect(() => {
    if (paramReleases && availableReleases.length > 0) {
      const wanted = paramReleases.split(',').map((s) => s.trim()).filter(Boolean);
      const valid = wanted.filter((r) => availableReleases.includes(r));
      if (valid.length > 0) setSelectedReleases(new Set(valid));
    }
  }, [paramReleases, availableReleases, setSelectedReleases]);

  const syncUrl = (comp, releasesSet) => {
    const next = new URLSearchParams(searchParams);
    if (comp) next.set('component', comp);
    else next.delete('component');
    if (releasesSet && releasesSet.size > 0) next.set('releases', [...releasesSet].join(','));
    else next.delete('releases');
    if (resolvedTeamId) next.set('team', resolvedTeamId);
    setSearchParams(next, { replace: true });
  };

  const handleComponentChange = (val) => {
    setSelectedComponent(val);
    syncUrl(val, selectedReleases);
  };
  const handleToggleRelease = (name) => {
    const next = new Set(selectedReleases);
    if (next.has(name)) next.delete(name); else next.add(name);
    setSelectedReleases(next);
    syncUrl(selectedComponent, next);
  };

  const projectBreakdown = tabData?.projectBreakdown || { byRelease: {}, releaseOrder: [] };
  const staleProjects = tabData?.staleProjects || [];
  const kpis = tabData?.kpiBreakdown || [];
  const labelPrefix = tabData?.labelPrefix || null;

  return (
    <div className="component-report ds-scope">
      <div className="mock-topbar" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="mock-breadcrumb"><span>Portfolio Delivery Ops</span> › <span>Component Report</span> <strong>{selectedComponent || '—'}</strong></div>
      </div>

      <div className="cr-filter-bar">
        <div className="cr-filter-group">
          <label className="cr-filter-label">Team</label>
          <Pill tone="accent">{teamDisplayName}</Pill>
        </div>
        <div className="cr-filter-group">
          <label className="cr-filter-label">Component</label>
          {componentList.length === 0 && !componentListLoading && (
            <button className="cr-btn-fetch" onClick={() => fetchComponents(false)}>{componentListError ? 'Try again' : 'Load components'}</button>
          )}
          {componentListLoading && <span className="cr-loading-badge">⏳ Fetching components…</span>}
          {componentList.length > 0 && (
            <>
              <select className="cr-select" value={selectedComponent || ''} onChange={(e) => handleComponentChange(e.target.value)}>
                <option value="">Select component…</option>
                {componentList.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
              <button className="cr-btn-refresh" onClick={() => fetchComponents(true)} title="Refresh list">↺</button>
            </>
          )}
        </div>
        {availableReleases.length > 0 && (
          <>
            <div className="cr-filter-group cr-filter-group--releases">
              <label className="cr-filter-label">Release filter</label>
              <div className="cr-release-chips">
                {availableReleases.map((r) => (
                  <button key={r} className={`cr-release-chip${selectedReleases.has(r) ? ' cr-release-chip--on' : ''}`} onClick={() => handleToggleRelease(r)}>{r}</button>
                ))}
                <button className="cr-release-chip cr-release-chip--all" onClick={() => { const s = new Set(availableReleases); setSelectedReleases(s); syncUrl(selectedComponent, s); }}>All</button>
                <button className="cr-release-chip cr-release-chip--none" onClick={() => { const s = new Set(); setSelectedReleases(s); syncUrl(selectedComponent, s); }}>None</button>
              </div>
            </div>
            <GateChipStrip gates={availableReleases.map((r) => ({ kind: r, label: r, iso: r, color: 'var(--accent)', style: selectedReleases.has(r) ? 'solid' : 'dotted', past: false }))} />
          </>
        )}
        <div className="cr-fetch-group">
          <button className={tabData ? 'cr-btn-refetch' : 'cr-btn-fetch'} onClick={fetchReportData} disabled={!selectedComponent || tabDataLoading}>{tabDataLoading ? '⏳ Fetching…' : tabData ? '↺ Refresh' : '↓ Fetch'}</button>
          {fetchedAt && !tabDataLoading && <span className="cr-fetched-at">data as of {fetchedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
        </div>
      </div>

      <div className="hero" aria-label="Story loop">
        <span className="hero__label">Story</span>
        <Pill tone={healthData?.p0Count > 0 ? 'danger' : 'muted'}>Why — {healthData ? `${healthData.p0Count} P0s` : '—'}</Pill>
        <span className="hero__arrow">→</span>
        <Pill tone="warning">Where — {projectBreakdown.releaseOrder?.length || 0} releases</Pill>
        <span className="hero__arrow">→</span>
        <Pill tone="accent">Drill — click any count, or “Open in JIRA”</Pill>
      </div>

      {healthData && <HealthCard healthData={healthData} componentName={selectedComponent} actions={actionItems} owner={healthData.owner} director={healthData.director} exec={healthData.exec} jiraBaseUrl={jiraBaseUrl} orgChain={orgChain} />}

      {tabDataError && <div className="cr-error-banner">⚠️ {tabDataError}</div>}
      {!selectedComponent && !tabDataLoading && <div className="cr-empty-page">Select a component above to load the report.</div>}

      {tabData && (
        <>
          <KpiChips kpis={kpis} component={selectedComponent} releases={[...selectedReleases]} onDrill={setDrill} labelPrefix={labelPrefix} jiraBaseUrl={jiraBaseUrl} />
          <ProjectsTable projectBreakdown={projectBreakdown} selectedReleases={selectedReleases} component={selectedComponent} onDrill={setDrill} jiraBaseUrl={jiraBaseUrl} />
          {drill && (
            <Card className="drill drill--open">
              <div className="drill__head"><span className="drill__title">Drill — {drill.jql?.slice(0, 60) || drill.colKey}</span><button className="ds-btn ds-btn--ghost ds-btn--sm" onClick={() => setDrill(null)}>Close</button></div>
              <div className="drill__jql" title={drill.jql}>{drill.jql}</div>
              <a href={jiraSearchUrl(jiraBaseUrl, drill.jql || '')} target="_blank" rel="noopener noreferrer" className="ds-btn ds-btn--primary ds-btn--sm" style={{ marginTop: 'var(--space-2)' }}>Open in JIRA ↗</a>
            </Card>
          )}
          <LegendDrawer />
          {staleProjects.length > 0 && (
            <SectionPanel title="Stale Projects — Cleanup Needed" caption={`${staleProjects.length} closed with open children`}>
              <p className="cr-cleanup-intro">Closed projects with outstanding work — needs owner decision.</p>
            </SectionPanel>
          )}
        </>
      )}
    </div>
  );
};

export default ComponentReport;
