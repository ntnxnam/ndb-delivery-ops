import React, { useState, useEffect, useCallback } from 'react';
import { PageLoading } from '../../shared/components/PageLoading';
import { useTeam } from '../../contexts/TeamContext';
import { useTeamAdmin } from '../../hooks/useTeamAdmin';
import { useTeamOrg } from '../../hooks/useTeamOrg';
import TeamForm from './TeamForm';
import TeamList from './TeamList';
import OrgView from '../TeamOrg/OrgView';
import LeadershipTree from '../TeamOrg/LeadershipTree';
import { authenticatedGet, authenticatedPut } from '../../utils/api';
import { adminAuth, adminErrorMessage } from '../../hooks/useTeamAdmin';
import './AdminPanel.css';

function pickerTeam(team) {
  if (!team) return team;
  const { kpiCount: _kpiCount, sprintScope: _sprintScope, ...rest } = team;
  return rest;
}

const headerButton = (bg, color = 'white') => ({
  padding: '8px 16px', backgroundColor: bg, color, border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '14px',
});

function ProductAdminsBox({ teamId }) {
  const [users, setUsers] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    authenticatedGet('/api/admin/product-admins', {}, adminAuth()).then((res) => {
      const list = res.data?.productAdminUsers?.[teamId] || [];
      setUsers(list.join(', '));
    }).catch(() => {});
  }, [teamId]);
  const save = async () => {
    try {
      await authenticatedPut('/api/admin/product-admins', { teamId, users: users.split(',').map((s) => s.trim()).filter(Boolean) }, adminAuth());
      setMsg('Saved');
      setTimeout(() => setMsg(''), 3000);
    } catch (err) { setMsg(adminErrorMessage(err, 'Save failed')); }
  };
  return (
    <div style={{ marginTop: '16px', padding: '12px', border: '1px solid #e5e7eb', borderRadius: '8px', backgroundColor: '#f9fafb' }}>
      <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '6px' }}>Product admins for {teamId}</div>
      <div style={{ display: 'flex', gap: '8px' }}>
        <input value={users} onChange={(e) => setUsers(e.target.value)} placeholder="usernames, comma-separated" style={{ flex: 1, padding: '6px 10px', fontSize: '13px', border: '1px solid #d1d5db', borderRadius: '4px' }} />
        <button type="button" onClick={save} style={headerButton('#2563eb')}>Save</button>
      </div>
      {msg && <div style={{ fontSize: '12px', color: '#065f46', marginTop: '4px' }}>{msg}</div>}
    </div>
  );
}

function AdminPanel() {
  const { replaceTeams, upsertTeam, updateTeam } = useTeam();
  const { teams, loading, error, loadTeams, saveTeam, testTeam } = useTeamAdmin();
  const { org, loadOrg } = useTeamOrg();
  const [overviewTeams, setOverviewTeams] = useState(null);
  const [activeView, setActiveView] = useState('org');
  const [editingTeam, setEditingTeam] = useState(null);
  const [syncNotice, setSyncNotice] = useState('');

  const refresh = useCallback(async () => {
    const list = await loadTeams();
    if (list) replaceTeams(list.map(pickerTeam));
  }, [loadTeams, replaceTeams]);

  useEffect(() => { refresh(); }, [refresh]);

  // Load overview + org for non-admin users
  useEffect(() => {
    if (error) {
      authenticatedGet('/api/teams-overview', {}, adminAuth()).then((res) => {
        setOverviewTeams(res.data?.teams || []);
      }).catch(() => {});
    }
  }, [error]);

  useEffect(() => {
    if (activeView === 'org' && !org) {
      const pid = teams[0]?.id || overviewTeams?.[0]?.id || 'ndb';
      loadOrg(pid).catch(() => {});
    }
  }, [activeView, org, teams, overviewTeams, loadOrg]);

  useEffect(() => {
    if (activeView === 'org' && !org) {
      const pid = teams[0]?.id || 'ndb';
      loadOrg(pid).catch(() => {});
    }
  }, [activeView, org, teams, loadOrg]);

  useEffect(() => {
    if (!syncNotice) return undefined;
    const id = setTimeout(() => setSyncNotice(''), 6000);
    return () => clearTimeout(id);
  }, [syncNotice]);

  const closeForm = () => { setActiveView('teams'); setEditingTeam(null); };

  const handleSave = async (payload, editId) => {
    const team = await saveTeam(payload, editId);
    if (editId) { updateTeam(team.id, pickerTeam(team)); setSyncNotice(`${team.name || 'Team'} was updated in the Team dropdown.`); }
    else { upsertTeam(pickerTeam(team)); setSyncNotice(`${team.name || 'New team'} is now in the Team dropdown. Click Fetch to load it.`); }
    closeForm();
  };

  const isReadOnlyView = !!error && overviewTeams !== null;
  const displayTeams = isReadOnlyView ? overviewTeams : teams;
  const canEditAny = (displayTeams || []).some((t) => t.canEdit !== false);
  const showTeamsTab = !isReadOnlyView || canEditAny;

  // Viewer sees Org only
  if (isReadOnlyView) {
    return (
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '16px' }}>
        <h1 style={{ fontSize: '26px', fontWeight: 'bold', margin: 0 }}>Team Management</h1>
        <p style={{ color: '#6b7280', margin: '0 0 16px' }}>Organization view</p>
        <OrgView org={org} teams={overviewTeams || []} />
      </div>
    );
  }

  if (loading && teams.length === 0) {
    return <PageLoading message="Loading teams…" />;
  }

  if (error && !overviewTeams) {
    return (
      <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fca5a5', borderRadius: '6px', padding: '16px' }}>
        <h3 style={{ fontWeight: '500', color: '#991b1b', margin: 0 }}>Access Denied</h3>
        <p style={{ color: '#dc2626', fontSize: '14px', marginTop: '4px' }}>{error}</p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 'bold', margin: 0 }}>Team Management</h1>
          <p style={{ color: '#6b7280', margin: 0 }}>Add and edit teams</p>
        </div>
        {activeView === 'teams' ? (
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={refresh}
              disabled={loading}
              style={{ ...headerButton('#f3f4f6', '#374151'), opacity: loading ? 0.6 : 1, cursor: loading ? 'not-allowed' : 'pointer' }}
            >
              {loading ? 'Loading…' : '🔄 Refresh'}
            </button>
            <button onClick={() => setActiveView('create')} style={headerButton('#3b82f6')}>+ Add team</button>
          </div>
        ) : activeView === 'org' ? (
          <button onClick={() => setActiveView('teams')} style={headerButton('#2563eb')}>Teams</button>
        ) : (
          <button onClick={closeForm} style={headerButton('#6b7280')}>Back to Teams</button>
        )}
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <button onClick={() => setActiveView('org')} style={{ padding: '6px 14px', borderRadius: '6px', border: '1px solid #d1d5db', backgroundColor: activeView === 'org' ? '#2563eb' : 'white', color: activeView === 'org' ? 'white' : '#374151', cursor: 'pointer', fontSize: '14px', minHeight: '2rem' }}>Org</button>
        {showTeamsTab && <button onClick={() => setActiveView('teams')} style={{ padding: '6px 14px', borderRadius: '6px', border: '1px solid #d1d5db', backgroundColor: activeView === 'teams' ? '#2563eb' : 'white', color: activeView === 'teams' ? 'white' : '#374151', cursor: 'pointer', fontSize: '14px', minHeight: '2rem' }}>Teams</button>}
      </div>

      {syncNotice && <div role="status" style={{ marginBottom: '16px', padding: '10px 14px', backgroundColor: '#ecfdf5', border: '1px solid #6ee7b7', borderRadius: '6px', color: '#065f46', fontSize: '14px' }}>{syncNotice}</div>}

      {activeView === 'org' && <OrgView org={org} teams={displayTeams} />}

      {activeView === 'org' && <OrgView org={org} teams={teams} />}

      {activeView === 'teams' && (
        <TeamList teams={teams} onTest={testTeam} onCreateTeam={() => setActiveView('create')} onEditTeam={(team) => { setEditingTeam(team); setActiveView('edit'); }} />
      )}
      {activeView === 'create' && <TeamForm onSave={handleSave} onTest={testTeam} onCancel={closeForm} />}
      {activeView === 'edit' && editingTeam && (
        <>
          <TeamForm key={editingTeam.id} initialTeam={editingTeam} onSave={handleSave} onTest={testTeam} onCancel={closeForm} />
          <LeadershipTree teamId={editingTeam.id} />
        </>
      )}
      {(activeView === 'teams' || activeView === 'edit') && editingTeam && <ProductAdminsBox teamId={editingTeam.id} />}
      {activeView === 'teams' && !editingTeam && teams.length > 0 && <ProductAdminsBox teamId={teams[0].id} />}
    </div>
  );
}

export default AdminPanel;
