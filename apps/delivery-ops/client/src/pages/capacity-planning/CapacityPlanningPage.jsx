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

const TABS = ['Overview', 'Roster', 'Releases', 'Backlog'];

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
    } catch (e) {
      if (e.status === 404) {
        // No plan yet — not an error, show empty state
        setPlanData(null);
        // If 404 is "Capacity planning not enabled" vs "Plan not found", distinguish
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

  return (
    <div className="ds-scope ds-page" data-testid="capacity-planning-page" style={{ padding: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
        <div>
          <h2 style={{ margin: 0 }}>Capacity Planning</h2>
          <p style={{ margin: '0.25rem 0 0 0', color: 'var(--muted)', fontSize: '0.9rem' }}>
            Team <strong>{selectedTeam?.name || selectedTeamId}</strong> · FY start month {fyStartMonth} · {derived?.half ? `${derived.half.start} → ${derived.half.end}` : ''}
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
          {plan && (
            <a href={capacityApi.exportCsvUrl(selectedTeamId, fyHalf)} target="_blank" rel="noopener noreferrer" data-testid="export-csv" style={{ padding: '0.35rem 0.75rem', border: '1px solid var(--border)', borderRadius: 6, textDecoration: 'none', color: 'var(--text)', background: 'var(--surface-raised)', fontSize: '0.85rem' }}>
              Export CSV
            </a>
          )}
        </div>
      </div>

      {error && (
        <div data-testid="capacity-error" style={{ padding: '0.75rem 1rem', background: 'var(--danger-soft, #f8d7da)', border: '1px solid var(--danger-border, #f5c6cb)', borderRadius: 6, color: 'var(--danger, #721c24)', marginBottom: '1rem', fontSize: '0.9rem' }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--muted)' }}>Loading plan…</div>
      ) : isEmpty ? (
        <EmptyState teamId={selectedTeamId} fyHalf={fyHalf} onCreateRoster={() => setTab('Roster')} onCreateRelease={() => setTab('Releases')} reason={plansList.length === 0 ? 'No saved plans for this team yet. Start with a roster.' : 'No plan for this FY half yet.'} />
      ) : (
        <>
          <div role="tablist" aria-label="Capacity planning tabs" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', borderBottom: '1px solid var(--border)' }}>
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

          <SectionPanel>
            {tab === 'Overview' && <OverviewTab plan={plan} derived={derived} />}
            {tab === 'Roster' && <RosterTab roster={plan?.roster || []} releases={derived?.releasesDerived || []} onSave={handleSaveRoster} saving={saving} />}
            {tab === 'Releases' && <ReleasesTab releases={plan?.releases || []} derived={derived} onSave={handleSaveReleases} saving={saving} />}
            {tab === 'Backlog' && <BacklogTab plan={plan} derived={derived} onSave={async (items) => { setSaving(true); try { await capacityApi.saveItems(selectedTeamId, fyHalf, items); await fetchPlan(); } catch (e) { setError(e.message); throw e; } finally { setSaving(false); } }} saving={saving} />}
          </SectionPanel>
        </>
      )}
    </div>
  );
}
