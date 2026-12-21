import React, { useState, useEffect, useCallback } from 'react';
import { useTeam } from '../../contexts/TeamContext';
import { TeamRequiredGate } from '../../layout/components/TeamRequiredGate';
import { SectionPanel } from '../../design-system';
import { useCapacityFlag } from '../../hooks/useCapacityFlag';
import * as capacityApi from '../../services/capacityService';
import { fyHalfForDate, listFyHalves } from '@portfolio-delivery-ops/shared/capacity/fyHalf';
import { EmptyState, FlagOffBanner } from './EmptyState';
import { OverviewTab } from './OverviewTab';
import { RosterTab } from './RosterTab';
import { ReleasesTab } from './ReleasesTab';
import { BacklogTab } from './BacklogTab';
import { TimelineTab } from './TimelineTab';

const TABS = ['Overview', 'Roster', 'Releases', 'Backlog', 'Timeline'];

export default function CapacityPlanningPage() {
  const { selectedTeamId, selectedTeam, hasTeamSelected, loading: teamLoading } = useTeam();

  const fyStartMonth = selectedTeam?.capacity?.fyStartMonth ?? selectedTeam?.teamBoardConfig?.capacity?.fyStartMonth ?? 8;

  const { enabled: flagEnabled, loading: flagLoading } = useCapacityFlag();
  const [fyHalf, setFyHalf] = useState(() => fyHalfForDate(new Date(), fyStartMonth) || 'FY27-H1');
  const [tab, setTab] = useState('Overview');
  const [plansList, setPlansList] = useState([]);
  const [planData, setPlanData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [warnings, setWarnings] = useState([]);
  const [syncedAt, setSyncedAt] = useState(null);
  const [cachedAt, setCachedAt] = useState(null);
  const [manualOnly, setManualOnly] = useState(false);
  const [forceSync, setForceSync] = useState(false);
  const [showWarnings, setShowWarnings] = useState(false);
  const [syncBanner, setSyncBanner] = useState('');

  // Keep fyHalf in sync when fyStartMonth changes (team switch)
  useEffect(() => {
    const cur = fyHalfForDate(new Date(), fyStartMonth);
    if (cur) setFyHalf(cur);
  }, [fyStartMonth]);

  const fetchPlans = useCallback(async () => {
    if (!selectedTeamId) return;
    try {
      const res = await capacityApi.listPlans(selectedTeamId);
      setPlansList(res.plans || []);
    } catch (e) {
      if (e.status === 404) {
        setError(e.message);
      }
    }
  }, [selectedTeamId]);

  const fetchPlan = useCallback(async () => {
    if (!selectedTeamId || !fyHalf) return;
    setLoading(true);
    setError('');
    try {
      const res = await capacityApi.getPlan(selectedTeamId, fyHalf);
      setPlanData(res);
      if (res.warnings) setWarnings(res.warnings);
      if (res.syncedAt) setSyncedAt(res.syncedAt);
      if (res.cachedAt) setCachedAt(res.cachedAt);
    } catch (e) {
      if (e.status === 404) {
        setPlanData(null);
        if (String(e.message).toLowerCase().includes('not enabled') || String(e.message).toLowerCase().includes('flag off')) {
          setError(e.message);
        } else {
          setError('');
        }
      } else {
        setError(e.message);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedTeamId, fyHalf]);

  const handleSync = useCallback(async () => {
    if (!selectedTeamId || !fyHalf) return;
    setSyncing(true);
    setSyncBanner('');
    try {
      const res = await capacityApi.syncPlan(selectedTeamId, fyHalf, { force: forceSync });
      setPlanData(res);
      setWarnings(res.warnings || []);
      setSyncedAt(res.syncedAt || new Date().toISOString());
      setCachedAt(res.cachedAt || null);
      setManualOnly(false);
    } catch (e) {
      if (e.status === 400 && (e.body?.error === 'manual-only' || String(e.message).includes('manual-only'))) {
        setManualOnly(true);
      } else if (e.status === 502) {
        setSyncBanner(`Jira unavailable — showing cached data from ${e.body?.cachedAt || cachedAt || 'unknown'}`);
        setCachedAt(e.body?.cachedAt || cachedAt);
      } else {
        setError(e.message);
      }
    } finally {
      setSyncing(false);
    }
  }, [selectedTeamId, fyHalf, forceSync, cachedAt]);

  useEffect(() => {
    if (flagEnabled === true && selectedTeamId) fetchPlans();
  }, [selectedTeamId, fetchPlans, flagEnabled]);

  useEffect(() => {
    if (flagEnabled === true && selectedTeamId && fyHalf) fetchPlan();
  }, [selectedTeamId, fyHalf, fetchPlan, flagEnabled]);

  const handleSaveRoster = async (roster) => {
    if (!selectedTeamId || !fyHalf) return;
    setSaving(true);
    try {
      await capacityApi.saveRoster(selectedTeamId, fyHalf, roster);
      await fetchPlan();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveReleases = async (releases) => {
    if (!selectedTeamId || !fyHalf) return;
    setSaving(true);
    try {
      await capacityApi.saveReleases(selectedTeamId, fyHalf, releases);
      await fetchPlan();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (flagLoading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--muted)' }} data-testid="capacity-flag-loading">
        Checking capacity flag…
      </div>
    );
  }

  if (flagEnabled !== true) {
    return <FlagOffBanner />;
  }

  if (teamLoading && !hasTeamSelected) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <p style={{ color: 'var(--muted)' }}>Loading teams…</p>
      </div>
    );
  }

  if (!hasTeamSelected) {
    return <TeamRequiredGate selectorId="capacity-team-select" description="Capacity planning is per team and FY half. Pick a team to view its plan." />;
  }

  const fyOptions = listFyHalves(fyStartMonth, 6);

  const derived = planData?.derived || null;
  const plan = planData?.plan || null;
  const isEmpty = !loading && !planData;
  // Allow tab nav even when empty — EmptyState buttons setTab needs visible tablist
  const showTabs = !loading;

  return (
    <div className="ds-scope ds-page" data-testid="capacity-planning-page" style={{ padding: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
        <div>
          <h2 style={{ margin: 0 }}>Capacity Planning</h2>
          <p style={{ margin: '0.25rem 0 0 0', color: 'var(--muted)', fontSize: '0.9rem' }}>
            Team <strong>{selectedTeam?.name || selectedTeamId}</strong> · FY start month {fyStartMonth} · {derived?.half ? `${derived.half.start} → ${derived.half.end}` : fyHalf}
            <span style={{ marginLeft: '0.5rem', fontSize: '0.8rem', color: 'var(--muted)' }}>
              (change team via top-bar Team selector; FY month from Admin → Team Management → {selectedTeamId || 'team'} → Capacity)
            </span>
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            FY half
            <select value={fyHalf} onChange={(e) => setFyHalf(e.target.value)} data-testid="fy-half-select" style={{ padding: '0.35rem 0.5rem', minWidth: 120 }}>
              {fyOptions.map((fh) => (
                <option key={fh} value={fh}>{fh}</option>
              ))}
            </select>
          </label>
          {plan && !manualOnly && (
            <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
              <button type="button" onClick={handleSync} disabled={syncing} data-testid="sync-button" style={{ padding: '0.35rem 0.75rem', borderRadius: 6, border: '1px solid var(--accent)', background: syncing ? 'var(--border)' : 'var(--accent)', color: '#fff', cursor: syncing ? 'wait' : 'pointer', fontSize: '0.85rem' }}>
                {syncing ? 'Syncing…' : 'Sync from Jira'}
              </button>
              <label style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                <input type="checkbox" checked={forceSync} onChange={(e) => setForceSync(e.target.checked)} data-testid="sync-force" /> Force
              </label>
            </div>
          )}
          {manualOnly && (
            <span data-testid="manual-only-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', fontStyle: 'italic' }}>Manual only — set demandJql in Admin to enable Jira sync</span>
          )}
          {syncedAt && !manualOnly && (
            <span data-testid="synced-at" style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>Synced {new Date(syncedAt).toLocaleString()}</span>
          )}
          {plan ? (
            <a href={capacityApi.exportCsvUrl(selectedTeamId, fyHalf)} target="_blank" rel="noopener noreferrer" data-testid="export-csv" style={{ padding: '0.35rem 0.75rem', border: '1px solid var(--border)', borderRadius: 6, textDecoration: 'none', color: 'var(--text)', background: 'var(--surface-raised)', fontSize: '0.85rem' }}>
              Export CSV
            </a>
          ) : (
            <span data-testid="export-csv-disabled" title="Create a plan first (add roster/releases)" style={{ padding: '0.35rem 0.75rem', border: '1px solid var(--border)', borderRadius: 6, color: 'var(--muted)', background: 'var(--surface)', fontSize: '0.85rem', cursor: 'not-allowed', opacity: 0.6 }}>Export CSV</span>
          )}
        </div>
      </div>

      {syncBanner && (
        <div data-testid="sync-cached-banner" style={{ padding: '0.75rem 1rem', background: '#fff3cd', border: '1px solid #ffeaa7', borderRadius: 6, color: '#856404', marginBottom: '1rem', fontSize: '0.9rem' }}>
          {syncBanner}
        </div>
      )}

      {warnings && warnings.length > 0 && (
        <div data-testid="sync-warnings" style={{ marginBottom: '1rem', border: '1px solid var(--border)', borderRadius: 6, background: 'var(--surface)', overflow: 'hidden' }}>
          <button type="button" onClick={() => setShowWarnings((v) => !v)} data-testid="warnings-toggle" style={{ width: '100%', textAlign: 'left', padding: '0.5rem 0.75rem', background: 'var(--surface-hover, #f8f9fa)', border: 'none', borderBottom: showWarnings ? '1px solid var(--border)' : 'none', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}>
            Warnings ({warnings.length}) {showWarnings ? '▾' : '▸'}
          </button>
          {showWarnings && (
            <div data-testid="warnings-list" style={{ padding: '0.5rem 0.75rem', fontSize: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {Object.entries(warnings.reduce((acc, w) => { const k = w.type || 'other'; if (!acc[k]) acc[k] = []; acc[k].push(w); return acc; }, {})).map(([type, items]) => (
                <div key={type} data-testid={`warnings-group-${type}`}>
                  <strong style={{ textTransform: 'capitalize' }}>{type} ({items.length})</strong>
                  <ul style={{ margin: '0.25rem 0 0 1rem', padding: 0 }}>
                    {items.map((w, i) => (
                      <li key={i} data-testid={`warning-${type}-${i}`} style={{ marginBottom: '0.15rem' }}>{w.jiraKey ? `${w.jiraKey}: ` : ''}{w.message || w.type}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {error && (
        <div data-testid="capacity-error" style={{ padding: '0.75rem 1rem', background: 'var(--danger-soft, #f8d7da)', border: '1px solid var(--danger-border, #f5c6cb)', borderRadius: 6, color: 'var(--danger, #721c24)', marginBottom: '1rem', fontSize: '0.9rem' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--muted)' }}>Loading plan…</div>
      ) : (
        <>
          <div role="tablist" aria-label="Capacity planning tabs" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', borderBottom: '1px solid var(--border)', opacity: showTabs ? 1 : 0.5, pointerEvents: showTabs ? 'auto' : 'none' }}>
            {TABS.map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                data-testid={`tab-${t.toLowerCase()}`}
                onClick={() => setTab(t)}
                style={{
                  padding: '0.6rem 1rem',
                  border: 'none',
                  borderBottom: tab === t ? '2px solid var(--accent)' : '2px solid transparent',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontWeight: tab === t ? 600 : 400,
                  color: tab === t ? 'var(--text-strong)' : 'var(--muted)',
                }}
              >
                {t}
              </button>
            ))}
          </div>

          {isEmpty ? (
            <>
              <EmptyState teamId={selectedTeamId} fyHalf={fyHalf} onCreateRoster={() => setTab('Roster')} onCreateRelease={() => setTab('Releases')} reason={plansList.length === 0 ? 'No saved plans for this team yet. Start with a roster.' : 'No plan for this FY half yet.'} />
              <div style={{ display: 'none' }}>
                {/* Keep tab panels mounted so setTab works even when empty — hidden */}
                <div data-testid="capacity-tab-panels-hidden" />
              </div>
              {/* Render active tab even when empty so roster/releases forms are reachable */}
              <div style={{ marginTop: '1rem' }}>
                <SectionPanel>
                  {tab === 'Roster' && <RosterTab roster={[]} releases={[]} onSave={handleSaveRoster} saving={saving} />}
                  {tab === 'Releases' && <ReleasesTab releases={[]} derived={null} onSave={handleSaveReleases} saving={saving} />}
                  {tab === 'Overview' && <div style={{ padding: '1rem', color: 'var(--muted)', fontSize: '0.9rem' }}>Overview will appear after you add a roster and a release. Use the buttons above or the Roster/Releases tabs.</div>}
                  {tab === 'Backlog' && <div style={{ padding: '1rem', color: 'var(--muted)', fontSize: '0.9rem' }}>Backlog is empty — add items via Jira sync (set demandJql in Admin) or manual add after creating roster/releases.</div>}
                  {tab === 'Timeline' && <div style={{ padding: '1rem', color: 'var(--muted)', fontSize: '0.9rem' }}>Timeline needs a plan with roster + releases.</div>}
                </SectionPanel>
              </div>
            </>
          ) : (
            <SectionPanel>
              {tab === 'Overview' && <OverviewTab plan={plan} derived={derived} />}
              {tab === 'Roster' && <RosterTab roster={plan?.roster || []} releases={derived?.releasesDerived || []} onSave={handleSaveRoster} saving={saving} />}
              {tab === 'Releases' && <ReleasesTab releases={plan?.releases || []} derived={derived} onSave={handleSaveReleases} saving={saving} />}
              {tab === 'Backlog' && <BacklogTab plan={plan} derived={derived} onSave={async (items) => { setSaving(true); try { await capacityApi.saveItems(selectedTeamId, fyHalf, items); await fetchPlan(); } catch (e) { setError(e.message); throw e; } finally { setSaving(false); } }} saving={saving} />}
              {tab === 'Timeline' && <TimelineTab plan={plan} derived={derived} />}
            </SectionPanel>
          )}
        </>
      )}
    </div>
  );
}
