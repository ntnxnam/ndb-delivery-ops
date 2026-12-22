/**
 * KPIs page: per-team KPI list (name + base query + display type) and admin add/delete.
 * Widget section: trendy cards showing count or list per KPI.
 * Team is taken from the shared sidebar selector (TeamContext).
 * KPI query = team.baseFilter AND kpi.baseQuery.
 * Only visible to users in kpiTabAllowedUsers.
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { PageLoading } from '../../shared/components/PageLoading';
import { authenticatedGet, authenticatedPost, authenticatedDelete } from '../../shared/services/apiService';
import { useTeam } from '../../contexts/TeamContext';
import { TeamRequiredGate } from '../../layout/components/TeamRequiredGate';
import { usePermissions } from '../../auth/hooks/usePermissions';
import { useExecPageBriefing } from '../../hooks/useExecPageBriefing';
import ExecPageBriefing from '../ExecPageBriefing';
import '../ProjectStatusPage.css';
import { API_BASE } from './constants';
import { KpiTables } from './KpiTables';
import { KpiForm } from './KpiForm';
import { KpiWidgets } from './KpiWidgets';

export { KPIWidgetCard } from './KPIWidgetCard';
export { CARD_STYLES as CARD_STYLES_FROM_CONSTANTS } from './constants';

export default function KPIPage() {
  const { selectedTeamId, selectedTeam, hasTeamSelected } = useTeam();
  const [kpis, setKpis] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addName, setAddName] = useState('');
  const [addQuery, setAddQuery] = useState('');
  const [addDisplayType, setAddDisplayType] = useState('count');
  const [editingKpiId, setEditingKpiId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [widgetResults, setWidgetResults] = useState(null);
  const [widgetsLoading, setWidgetsLoading] = useState(false);
  const [loadingWidgetId, setLoadingWidgetId] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reorderingId, setReorderingId] = useState(null);

  const teamId = selectedTeamId;
  const jiraToken = localStorage.getItem('jiraToken') || '';
  const username = localStorage.getItem('username') || localStorage.getItem('userEmail') || '';
  const currentTeam = selectedTeam;
  const currentTeamBaseFilter = (currentTeam && currentTeam.baseFilter) ? String(currentTeam.baseFilter) : '';
  const { isExecAudience } = usePermissions();

  const kpiBriefingSnapshot = useMemo(() => {
    if (!widgetResults || widgetResults._error) return null;
    const rows = (kpis || []).map((k) => {
      const w = widgetResults[k.id];
      const count =
        w && !w.error
          ? (typeof w.count === 'number' ? w.count : (w.total != null ? w.total : (w.issues || []).length))
          : null;
      return { id: k.id, name: k.name, count };
    }).filter((r) => r.count != null);
    if (!rows.length) return null;
    return { label: currentTeam?.name || teamId, kpis: rows };
  }, [widgetResults, kpis, currentTeam, teamId]);

  const kpiSnapshotKey = useMemo(() => {
    if (!kpiBriefingSnapshot) return '';
    return kpiBriefingSnapshot.kpis.map((k) => `${k.id}:${k.count}`).join(',');
  }, [kpiBriefingSnapshot]);

  const {
    state: execBriefState,
    summary: execBriefSummary,
    meta: execBriefMeta,
    error: execBriefError,
    refresh: refreshExecBrief,
  } = useExecPageBriefing({
    enabled: isExecAudience,
    surface: 'kpi',
    teamId,
    snapshot: kpiBriefingSnapshot,
    snapshotKey: kpiSnapshotKey,
    ready: Boolean(kpiBriefingSnapshot),
  });

  const fetchKpis = useCallback(async () => {
    if (!teamId) {
      setKpis([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const opts = { jiraToken, username };
      const res = await authenticatedGet(`${API_BASE}/api/config/kpi`, { teamId }, opts);
      setKpis(res.data.kpis || []);
      setIsAdmin(res.data.isAdmin === true);
    } catch (err) {
      const apiError = err.response?.data?.error || '';
      const apiMessage = err.response?.data?.message || '';
      const msg = apiMessage || apiError || err.message || 'Failed to load KPIs';
      const isNoKpiConfig = apiError === 'Team KPIs not found' || (typeof msg === 'string' && msg.includes('No KPI config'));
      setError(isNoKpiConfig ? 'No KPIs configured for this team. Add KPIs below or select another team.' : msg);
      setKpis([]);
    } finally {
      setLoading(false);
    }
  }, [teamId, jiraToken, username]);

  useEffect(() => {
    setWidgetResults(null);
  }, [teamId]);

  useEffect(() => {
    fetchKpis();
  }, [fetchKpis]);

  const fetchWidgetResults = useCallback(async () => {
    if (!teamId || !kpis.length || !jiraToken) {
      setWidgetResults(null);
      return;
    }
    setWidgetsLoading(true);
    setWidgetResults(null);
    try {
      const res = await authenticatedPost(`${API_BASE}/api/jira/kpi-results-batch`, { teamId }, { jiraToken, username });
      if (res.data && res.data.success && res.data.results) {
        setWidgetResults(res.data.results);
      } else {
        setWidgetResults({});
      }
    } catch (e) {
      setWidgetResults({ _error: e.response?.data?.error || e.message || 'Failed to load widgets' });
    } finally {
      setWidgetsLoading(false);
    }
  }, [teamId, kpis.length, jiraToken, username]);

  const refreshSingleWidget = useCallback(async (kpiId) => {
    if (!teamId || !kpiId || !jiraToken) return;
    setLoadingWidgetId(kpiId);
    try {
      const res = await authenticatedPost(`${API_BASE}/api/jira/kpi-results`, { teamId, kpiId }, { jiraToken, username });
      if (res.data && res.data.success) {
        const payload = { total: res.data.total, issues: res.data.issues, combinedJql: res.data.combinedJql };
        setWidgetResults((prev) => (prev && !prev._error ? { ...prev, [kpiId]: payload } : { [kpiId]: payload }));
      } else {
        setWidgetResults((prev) => (prev && !prev._error ? { ...prev, [kpiId]: { error: res.data?.error || 'Failed' } } : { [kpiId]: { error: res.data?.error || 'Failed' } }));
      }
    } catch (e) {
      setWidgetResults((prev) => (prev && !prev._error ? { ...prev, [kpiId]: { error: e.response?.data?.error || e.message || 'Failed' } } : { [kpiId]: { error: e.response?.data?.error || e.message || 'Failed' } }));
    } finally {
      setLoadingWidgetId(null);
    }
  }, [teamId, jiraToken, username]);

  const handleAddOrUpdate = async (e) => {
    e.preventDefault();
    const name = addName.trim();
    const baseQuery = addQuery.trim();
    if (!name || !baseQuery || !teamId) return;
    setSaving(true);
    setError('');
    try {
      const body = editingKpiId
        ? { teamId, id: editingKpiId, name, baseQuery, displayType: addDisplayType }
        : { teamId, name, baseQuery, displayType: addDisplayType };
      await authenticatedPost(`${API_BASE}/api/config/kpi`, body, { jiraToken, username });
      setAddName('');
      setAddQuery('');
      setAddDisplayType('count');
      setEditingKpiId(null);
      await fetchKpis();
    } catch (err) {
      setError(err.response?.data?.error || err.message || (editingKpiId ? 'Failed to update KPI' : 'Failed to add KPI'));
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (k) => {
    setAddName(k.name || '');
    setAddQuery(k.baseQuery || '');
    setAddDisplayType(k.displayType === 'list' ? 'list' : 'count');
    setEditingKpiId(k.id || null);
    setError('');
  };

  const handleCancelEdit = () => {
    setAddName('');
    setAddQuery('');
    setAddDisplayType('count');
    setEditingKpiId(null);
    setError('');
  };

  const handleReorder = async (kpiId, direction) => {
    if (!teamId || !kpiId || !jiraToken) return;
    setReorderingId(kpiId);
    setError('');
    try {
      await authenticatedPost(
        `${API_BASE}/api/config/kpi-reorder`,
        { teamId, kpiId, direction },
        { jiraToken, username }
      );
      await fetchKpis();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to reorder');
    } finally {
      setReorderingId(null);
    }
  };

  const handleDelete = async (k) => {
    const id = k.id;
    if (!teamId || !id) return;
    setDeleting(id);
    setError('');
    try {
      await authenticatedDelete(`${API_BASE}/api/config/kpi`, { teamId, id }, { jiraToken, username });
      await fetchKpis();
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Failed to delete KPI');
    } finally {
      setDeleting(null);
    }
  };

  
  const teamName = currentTeam?.name || teamId;
  if (!hasTeamSelected) {
    return (
      <TeamRequiredGate selectorId="kpi-team-select" description="KPI widgets run as (team base filter) AND (KPI base query) for the selected team." />
    );
  }
  return (
    <div className="kpi-page" style={{ padding: '1.25rem', maxWidth: '1200px', margin: '0 auto' }}>
      <h2 style={{ marginTop: 0, marginBottom: '0.5rem', fontSize: '1.5rem', fontWeight: 600 }}>Team KPIs</h2>
      <p style={{ marginBottom: '1rem', fontSize: '0.9rem', color: '#6c757d' }}>Team: <strong>{teamName || '—'}</strong>{' — KPIs use this team’s base filter'}</p>
      <ExecPageBriefing state={execBriefState} summary={execBriefSummary} meta={execBriefMeta} error={execBriefError} onRetry={refreshExecBrief} />
      {teamId && (<div style={{ marginBottom: '1.25rem', padding: '1rem', background: '#f8f9fa', borderRadius: '8px', border: '1px solid #dee2e6' }}><label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.35rem' }}>Team base filter <span style={{ fontWeight: 400, color: '#6c757d', fontSize: '0.75rem' }}>(read-only — managed in Admin)</span></label>{currentTeamBaseFilter ? (<div style={{ fontSize: '0.85rem', wordBreak: 'break-all', whiteSpace: 'pre-wrap', color: '#212529', background: '#fff', border: '1px solid #e9ecef', borderRadius: '6px', padding: '0.5rem 0.6rem' }}>{currentTeamBaseFilter}</div>) : (<span style={{ fontSize: '0.9rem', color: '#6c757d' }}>Not set</span>)}</div>)}
      {error && (<div style={{ marginBottom: '1rem', padding: '0.75rem 1rem', background: '#f8d7da', color: '#721c24', borderRadius: '8px', fontSize: '0.875rem' }}>{error}</div>)}
      {loading ? (<PageLoading message="Loading KPIs…" />) : (<><KpiTables kpis={kpis} isAdmin={isAdmin} reorderingId={reorderingId} deleting={deleting} handleReorder={handleReorder} handleEdit={handleEdit} handleDelete={handleDelete} />{teamId && isAdmin && (<KpiForm addName={addName} setAddName={setAddName} addQuery={addQuery} setAddQuery={setAddQuery} addDisplayType={addDisplayType} setAddDisplayType={setAddDisplayType} editingKpiId={editingKpiId} saving={saving} handleAddOrUpdate={handleAddOrUpdate} handleCancelEdit={handleCancelEdit} />)}<KpiWidgets teamId={teamId} kpis={kpis} jiraToken={jiraToken} widgetResults={widgetResults} widgetsLoading={widgetsLoading} loadingWidgetId={loadingWidgetId} fetchWidgetResults={fetchWidgetResults} refreshSingleWidget={refreshSingleWidget} /></>)}
    </div>
  );
}
