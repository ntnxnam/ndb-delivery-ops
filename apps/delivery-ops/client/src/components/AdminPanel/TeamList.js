import React, { useState } from 'react';

const card = {
  backgroundColor: 'white',
  border: '1px solid #e5e7eb',
  borderRadius: '8px',
  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.1)',
  padding: '16px',
};
const heading = { fontWeight: 600, color: '#111827', fontSize: '13px', margin: '0 0 8px', textTransform: 'uppercase', letterSpacing: '0.04em' };
const subHeading = { fontWeight: 600, color: '#374151', fontSize: '12px', margin: '0 0 4px' };
const muted = { color: '#6b7280' };
const codeBlockCollapsed = {
  display: 'block',
  backgroundColor: '#f9fafb',
  padding: '6px 8px',
  borderRadius: '4px',
  fontSize: '11px',
  fontFamily: 'monospace',
  wordBreak: 'break-all',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  maxWidth: '100%',
  border: '1px solid #f3f4f6',
};
const codeBlockExpanded = {
  ...codeBlockCollapsed,
  whiteSpace: 'pre-wrap',
  overflow: 'auto',
  maxHeight: '160px',
};
const chip = {
  display: 'inline-block',
  padding: '2px 8px',
  margin: '2px 4px 2px 0',
  borderRadius: '10px',
  backgroundColor: '#e0e7ff',
  color: '#3730a3',
  fontSize: '11px',
  fontWeight: 500,
};
const dlChip = {
  ...chip,
  backgroundColor: '#fef3c7',
  color: '#92400e',
};
const handleChip = {
  ...chip,
  backgroundColor: '#ede9fe',
  color: '#5b21b6',
};
const smallButton = (bg, color) => ({
  padding: '6px 12px',
  backgroundColor: bg,
  color,
  border: 'none',
  borderRadius: '6px',
  fontSize: '13px',
  cursor: 'pointer',
  fontWeight: 500,
});
const badge = (bg, color) => ({
  display: 'inline-block',
  padding: '2px 8px',
  borderRadius: '10px',
  fontSize: '11px',
  fontWeight: 600,
  backgroundColor: bg,
  color,
  verticalAlign: 'middle',
});

const CONTACT_LABELS = {
  team: 'Team',
  serv_team: 'Serv team',
  doc_team: 'Doc Team',
  security_team: 'Security',
  legal: 'Legal',
  documentation: 'Documentation',
  trade_compliance: 'Trade Compliance',
  others: 'Others',
};

const TEST_ROWS = [
  ['projectAccess', 'Project access', (r) => r.projectName],
  ['versionAccess', 'Release versions', (r) => `${r.totalVersions} unreleased`],
  ['baseFilter', 'Base filter', (r) => `${r.issueCount} tickets`],
  ['sprintScope', 'Sprint scope', (r) => `${r.issueCount} tickets`],
];

function getProjectDisplay(team) {
  if (team.is_shared_project === false && team.custom_project_key) {
    return team.custom_project_key;
  }
  if (team.custom_project_key) return team.custom_project_key;
  return team.projectKey || '—';
}

function getComponentsList(team) {
  if (Array.isArray(team.components) && team.components.length > 0) return team.components;
  if (team.featureComponents && typeof team.featureComponents === 'object') {
    return Object.keys(team.featureComponents);
  }
  return [];
}

function hasContacts(team) {
  if (!team.contacts || typeof team.contacts !== 'object') return false;
  return Object.values(team.contacts).some((r) => r && Array.isArray(r.entries) && r.entries.length > 0);
}

function TestResults({ result }) {
  if (result.error && !result.results) {
    return <div style={{ color: '#dc2626', fontSize: '13px' }}>{result.error}</div>;
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', fontSize: '13px' }}>
      {TEST_ROWS.map(([key, label, detail]) => {
        const row = result.results?.[key];
        if (!row) return null;
        return (
          <div key={key}>
            <div style={{ fontWeight: 500, color: '#374151' }}>{label}</div>
            <div style={{ color: row.valid ? '#059669' : '#dc2626' }}>
              {row.valid ? `✓ ${detail(row) || 'OK'}` : `✗ ${row.error || 'Failed'}`}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function JqlBlock({ label, jql }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!jql) return <code style={codeBlockCollapsed}>—</code>;
  const copy = async () => {
    try { await navigator.clipboard.writeText(jql); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch (_) {}
  };
  return (
    <div style={{ marginBottom: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
        <span style={{ fontSize: '11px', ...muted }}>{label}</span>
        <span style={{ display: 'flex', gap: '6px' }}>
          <button type="button" onClick={() => setExpanded((v) => !v)} style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '4px', border: '1px solid #e5e7eb', background: '#fff', cursor: 'pointer', color: '#374151' }}>
            {expanded ? 'Collapse' : 'Expand'}
          </button>
          <button type="button" onClick={copy} style={{ fontSize: '11px', padding: '1px 6px', borderRadius: '4px', border: '1px solid #e5e7eb', background: copied ? '#ecfdf5' : '#fff', cursor: 'pointer', color: copied ? '#065f46' : '#374151' }}>
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </span>
      </div>
      <code style={expanded ? codeBlockExpanded : codeBlockCollapsed} title={expanded ? undefined : jql}>{jql}</code>
    </div>
  );
}

function ContactsSection({ contacts, leaderDLs }) {
  const hasAny = hasContacts({ contacts }) || (leaderDLs && leaderDLs.length > 0);
  if (!hasAny) return <span style={{ color: '#9ca3af', fontStyle: 'italic', fontSize: '13px' }}>No contacts configured</span>;

  return (
    <div>
      {leaderDLs && leaderDLs.length > 0 && (
        <div style={{ marginBottom: '8px' }}>
          <div style={subHeading}>Leadership DLs (PM / Dev / QA)</div>
          <div>{leaderDLs.map((dl) => <span key={dl} style={dlChip}>{dl}</span>)}</div>
        </div>
      )}
      {contacts && Object.entries(contacts).map(([key, row]) => {
        if (!row || !Array.isArray(row.entries) || row.entries.length === 0) return null;
        return (
          <div key={key} style={{ marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', fontWeight: 600, color: '#374151', marginRight: '6px' }}>{CONTACT_LABELS[key] || key}:</span>
            {row.entries.map((e) => (
              <span key={e} style={row.isDL ? dlChip : handleChip} title={row.isDL ? 'membersOf(DL)' : 'handle'}>{e}{row.isDL ? ' ⊟' : ''}</span>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function LeadershipSection({ leadership }) {
  if (!leadership || !leadership.root) return <span style={{ color: '#9ca3af', fontStyle: 'italic', fontSize: '13px' }}>No leadership tree</span>;
  const { root, depth } = leadership;
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 600, color: '#111827', fontSize: '13px' }}>{root.displayName || root.handle}</span>
        {root.responsibility && <span style={badge('#ede9fe', '#6d28d9')}>{root.responsibility}</span>}
        {depth != null && <span style={{ fontSize: '11px', ...muted }}>depth {depth}</span>}
      </div>
      {root.handle && <div style={{ fontSize: '11px', ...muted }}>{root.handle}{root.orgGroup ? ` · ${root.orgGroup}` : ''}</div>}
      {Array.isArray(root.children) && root.children.length > 0 && (
        <div style={{ marginTop: '6px', paddingLeft: '12px', borderLeft: '2px solid #e5e7eb', fontSize: '12px' }}>
          {root.children.map((ch) => (
            <div key={ch.handle || ch.displayName} style={{ marginBottom: '4px' }}>
              <strong>{ch.displayName || ch.handle}</strong>{ch.responsibility ? <span style={{ ...muted, marginLeft: '6px' }}>{ch.responsibility}</span> : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TeamCard({ team, testing, testResult, onEdit, onTest }) {
  const cal = team.sprintCalendar;
  const projectDisplay = getProjectDisplay(team);
  const comps = getComponentsList(team);
  const isPrivate = team.is_shared_project === false;
  const leaderDLs = Array.isArray(team.leader_outlook_dls) ? team.leader_outlook_dls : [];

  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 320px', minWidth: '260px' }}>
          <h3 style={{ fontSize: '18px', fontWeight: 700, margin: '0 0 6px', color: '#111827' }}>{team.name}</h3>
          <div style={{ display: 'flex', gap: '8px', fontSize: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ ...muted }}>Code <code style={{ backgroundColor: '#f3f4f6', padding: '2px 6px', borderRadius: '4px', fontWeight: 600, color: '#111827' }}>{team.id}</code></span>
            <span>Project <strong style={{ color: '#111827' }}>{projectDisplay}</strong></span>
            <span>KPIs <strong style={{ color: '#111827' }}>{team.kpiCount ?? 0}</strong></span>
            {isPrivate ? <span style={badge('#fef3c7', '#92400e')}>Private · {projectDisplay}</span> : <span style={badge('#dbeafe', '#1e40af')}>Shared → ENG</span>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
          <button onClick={() => onEdit(team)} style={smallButton('#dbeafe', '#1d4ed8')} aria-label={`Edit ${team.name}`}>✏️ Edit</button>
          <button onClick={() => onTest(team)} disabled={testing} style={{ ...smallButton('#f3f4f6', '#374151'), opacity: testing ? 0.6 : 1 }} aria-label={`Test ${team.name}`}>
            {testing ? '⏳ Testing…' : '🔍 Test'}
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', fontSize: '13px', borderTop: '1px solid #e5e7eb', paddingTop: '14px' }}>
        <div>
          <h4 style={heading}>Sprints</h4>
          <div style={{ marginBottom: '4px' }}>Board <strong>{team.boardId || '—'}</strong></div>
          {cal?.s1StartIso
            ? <div style={{ display: 'inline-block', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '6px', padding: '4px 8px', fontSize: '12px', color: '#065f46', fontWeight: 600 }}>S1 {cal.s1StartIso} · {cal.sprintDays}d</div>
            : <div style={{ color: '#b45309', fontSize: '12px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px', padding: '6px 8px' }}>Missing calendar — edit team and run Load Calendar</div>}
        </div>
        <div>
          <h4 style={heading}>Filters</h4>
          <JqlBlock label="Base filter (base_jql)" jql={team.baseFilter || team.base_jql} />
          {team.sprintScope && team.sprintScope !== team.baseFilter && <JqlBlock label="Sprint scope (derived)" jql={team.sprintScope} />}
        </div>
        <div>
          <h4 style={heading}>Components · {comps.length}</h4>
          {comps.length === 0
            ? <span style={{ color: '#9ca3af', fontStyle: 'italic' }}>None detected</span>
            : <div>{comps.map((c) => <span key={c} style={chip}>{c}</span>)}</div>}
        </div>
      </div>

      {(leaderDLs.length > 0 || hasContacts(team) || team.leadership) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', fontSize: '13px', borderTop: '1px solid #e5e7eb', marginTop: '14px', paddingTop: '14px' }}>
          <div>
            <h4 style={heading}>People · JQL assignee</h4>
            <ContactsSection contacts={team.contacts} leaderDLs={leaderDLs} />
          </div>
          <div>
            <h4 style={heading}>Leadership</h4>
            <LeadershipSection leadership={team.leadership} />
          </div>
        </div>
      )}

      {testResult && (
        <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '12px', marginTop: '14px' }}>
          <h4 style={heading}>Configuration test</h4>
          <TestResults result={testResult} />
        </div>
      )}
    </div>
  );
}

function TeamList({ teams, onTest, onCreateTeam, onEditTeam }) {
  const [testingTeam, setTestingTeam] = useState(null);
  const [testResults, setTestResults] = useState({});

  const runTest = async (team) => {
    setTestingTeam(team.id);
    setTestResults((prev) => ({ ...prev, [team.id]: null }));
    const result = await onTest(team.id);
    setTestResults((prev) => ({ ...prev, [team.id]: result }));
    setTestingTeam(null);
  };

  if (teams.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '48px 16px' }}>
        <h3 style={{ fontSize: '20px', fontWeight: 600, color: '#111827', marginBottom: '8px' }}>No Teams Configured</h3>
        <p style={{ ...muted, maxWidth: '400px', margin: '0 auto 16px', fontSize: '14px' }}>
          Add a team by choosing its project type, picking components, and entering Leadership DLs — Base JQL is auto-generated.
        </p>
        <button onClick={onCreateTeam} style={smallButton('#3b82f6', 'white')}>+ Add team</button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{ fontSize: '13px', ...muted }}>
        {teams.length} teams · {teams.reduce((sum, t) => sum + (t.kpiCount || 0), 0)} KPIs
      </div>
      {teams.map((team) => (
        <TeamCard
          key={team.id}
          team={team}
          testing={testingTeam === team.id}
          testResult={testResults[team.id]}
          onEdit={onEditTeam}
          onTest={runTest}
        />
      ))}
    </div>
  );
}

export default TeamList;
