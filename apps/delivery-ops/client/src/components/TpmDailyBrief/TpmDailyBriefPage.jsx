import React, { useState, useMemo } from 'react';
import './TpmDailyBriefPage.css';

// Pretty actionable UI for TPM Daily Action Brief — read-only, never silently fails.
// Only Nutanix-approved connectors: Jira (Bearer PAT), Microsoft Outlook (Graph), Slack (Panacea gateway).
// No Apple Calendar, no local scripts.

const SOURCE_DEFS = [
  { id: 'jira', label: 'Jira' },
  { id: 'outlook-email', label: 'Outlook Email' },
  { id: 'outlook-calendar', label: 'Outlook Calendar' },
  { id: 'slack', label: 'Slack' },
];

function SourceChips({ availability }) {
  return (
    <div className="tdb-source-strip">
      <strong>Sources checked:</strong>
      {SOURCE_DEFS.map((s) => {
        const av = availability.find((a) => a.source === s.id);
        const ok = av?.available;
        return (
          <span key={s.id} className={`tdb-chip ${ok ? 'tdb-chip--ok' : 'tdb-chip--err'}`}>
            <span>{ok ? '✓' : '⚠️'}</span> {s.label} {ok ? '· reachable' : '· unavailable'}
          </span>
        );
      })}
      <span style={{ color: 'var(--muted)', fontSize: 'var(--fs-muted)' }}>Dec 9–16 · last 7 days</span>
    </div>
  );
}

function TopActionCard({ action, onToggle }) {
  const [done, setDone] = useState(false);
  const handleDone = () => {
    const next = !done;
    setDone(next);
    onToggle?.(action.rank, next);
  };
  return (
    <div className={`tdb-card ${done ? 'tdb-card--done' : ''}`}>
      <div className={`tdb-rank tdb-rank--${action.rank}`}>{action.rank}</div>
      <div>
        <div className="tdb-card__title">
          <a href={action.sourceLinks?.[0]?.url} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'none' }}>
            {action.title}
          </a>
          <span className={`tdb-badge ${action.myAction ? 'tdb-badge--my' : 'tdb-badge--tracking'}`}>
            {action.myAction ? 'MY ACTION' : 'TRACKING'}
          </span>
          {action.priority?.includes('P1') && <span className="tdb-badge tdb-badge--p1">P1</span>}
          {action.conflict && <span className="tdb-badge tdb-badge--conflict">⚠️ Conflict</span>}
        </div>
        <div className="tdb-meta">
          <span><strong>Owner:</strong> {action.owner || '— (not in source)'}</span>
          <span><strong>Due:</strong> {action.dueDate || '— (not in source)'}</span>
          <span><strong>Updated:</strong> {action.updated}</span>
        </div>
        <div className="tdb-why"><strong>Why #{action.rank}:</strong> {action.whyPriority}</div>
        <div className="tdb-next">
          <span className="tdb-next__label">Do next:</span>
          <span>{action.nextStep}</span>
        </div>
      </div>
      <div className="tdb-card__actions">
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 'var(--fs-small)', cursor: 'pointer' }}>
          <input type="checkbox" checked={done} onChange={handleDone} /> Mark done (local)
        </label>
        {(action.sourceLinks || []).map((l) => (
          <a key={l.url} className="tdb-action-link" href={l.url} target="_blank" rel="noreferrer">
            ↗ {l.label}
          </a>
        ))}
        <button className="tdb-btn" onClick={() => navigator.clipboard.writeText(action.title + ' ' + (action.sourceLinks?.[0]?.url || ''))}>
          Copy link
        </button>
      </div>
    </div>
  );
}

export default function TpmDailyBriefPage({ data, onRefresh }) {
  // Demo data baked from real Jira probe on Dec 16 — replace with live fetch from approved connectors
  const brief = useMemo(() => data || {
    briefDate: '2026-12-16',
    product: 'ndb',
    availability: [
      { source: 'jira', available: true, scopeSearched: 'assignee = namratha.singh statusCategory != Done (72) + watcher/updated >= -7d (525)' },
      { source: 'outlook-email', available: false, reason: 'Microsoft Graph not connected in this env — no email read permission. EmailConnector currently SMTP-send only.' },
      { source: 'outlook-calendar', available: true, scopeSearched: 'Microsoft Outlook calendar via Graph — 0 events today (free)' },
      { source: 'slack', available: false, reason: 'Slack Panacea gateway returned empty tools/list — needs x-api-key / SLACK_BOT_TOKEN.' },
    ],
    topActions: [
      {
        rank: 1, myAction: false, priority: 'Major - P2',
        title: '[JCH-12453] Change field type of "Risk assessment" to multi-line → due Dec 26',
        owner: 'rishab.jain', dueDate: '2026-12-26', updated: '2026-12-16 15:44 IST',
        whyPriority: 'Due in 10 days (urgency) + breaks every JQL/filter on field-ID change (impact) + you were @mentioned as ERA approver Oct 16 & Oct 27 (waiting on you).',
        nextStep: 'Open JCH-12453 and approve/block for ERA — confirm you own ERA sign-off or delegate; note the Oct 27 auto-close warning still Open.',
        sourceLinks: [{ label: 'JCH-12453', url: 'https://jira.nutanix.com/browse/JCH-12453' }],
      },
      {
        rank: 2, myAction: true, priority: 'Critical - P1',
        title: '[ERA-72907] Improve NDB UI workflow for DBVM resizing & multi-instance hosting',
        owner: 'namratha.singh', dueDate: null, updated: '2026-12-12 07:49 UTC',
        whyPriority: 'Only assigned ticket touched in last 7 days (4d ago, urgency) + P1 Critical (impact) + Untriaged, 0 comments — needs triage.',
        nextStep: 'Triage ERA-72907: confirm scope for Era Future, set status/priority or reassign after checking with reporter ramalakshmi.r.',
        sourceLinks: [{ label: 'ERA-72907', url: 'https://jira.nutanix.com/browse/ERA-72907' }],
      },
      {
        rank: 3, myAction: true, priority: 'Critical - P1',
        title: '[ENG-530779] Wrong Error code on Acropolis crash — Need Info',
        owner: 'namratha.singh', dueDate: null, updated: '2026-10-08 03:04 UTC',
        whyPriority: 'P1 Critical (impact) + Need Info — someone asked you for info (waiting) + stale 69d, so unstuck urgency is lower.',
        nextStep: 'Open ENG-530779, read its 3 issuelinks/comments and add the missing info to clear Need Info.',
        sourceLinks: [{ label: 'ENG-530779', url: 'https://jira.nutanix.com/browse/ENG-530779' }],
      },
      {
        rank: 4, myAction: true, priority: 'Major - P2',
        title: '[ERA-72879/78/77/76 ×4] Migration Oracle 19c+ non-nutanix → Nutanix without MOVE — Kick-Off',
        owner: 'namratha.singh', dueDate: null, updated: '2026-11-04',
        whyPriority: '4 identical assigned Opens (breadth) + untouched 42d (stale hygiene) + Fix: master — likely dupes needing cleanup.',
        nextStep: 'De-duplicate: keep one, link/close the other 3 or update status from Open.',
        sourceLinks: [
          { label: 'ERA-72879', url: 'https://jira.nutanix.com/browse/ERA-72879' },
          { label: 'ERA-72878', url: 'https://jira.nutanix.com/browse/ERA-72878' },
        ],
      },
      {
        rank: 5, myAction: true, priority: 'Major - P2',
        title: '[ERA-69900] Add preflight validation for PostgreSQL runtime libs & SSH readiness',
        owner: 'namratha.singh', dueDate: null, updated: '2026-10-26',
        whyPriority: 'Untriaged + 1 link + stalled 51d — hygiene/credibility risk if left triageless.',
        nextStep: 'Triage: add fixVersion or move to backlog with rationale; link the ONCALL-2 context.',
        sourceLinks: [{ label: 'ERA-69900', url: 'https://jira.nutanix.com/browse/ERA-69900' }],
      },
    ],
    deadlinesAndBlockers: {
      overdue: [],
      upcoming: [{ title: 'JCH-12453 due', dueDate: '2026-12-26', url: 'https://jira.nutanix.com/browse/JCH-12453' }],
      blocked: [],
      commitments: [
        { title: '24 Untriaged + 45 Open assigned — most 30–60d stale', detail: 'ERA-63137 disk-pressure pre-check, ERA-63578 validation guard, etc.' },
        { title: 'NDB-2.12.1 watch queue: 525 updated in 7d', detail: 'TECHPUBS-5205/5204 Release notes/Userguide, SDL-15911 Blackduck P1, 14× ERA-71xxx KMS Phase 1 (Pending Review today)' },
      ],
      hygieneNote: '0 of 72 assigned have duedate or CC/CG/PG — so “no overdue” = no dates, not no risk. This is visibility debt.',
    },
    meetings: [],
    focusBlocks: [
      { time: '9:30–11:00 AM IST', task: 'Tackle #1 — JCH-12453 approval', why: 'Needs decision before EOD; free morning' },
      { time: '2:00–3:30 PM IST', task: 'Tackle #2 + #5 — triage sweep', why: 'Clear the only fresh P1 then one stale Untriaged; 72 → 71 hygiene win' },
    ],
    conflicts: [],
    nothingRequiresAttention: false,
  }, [data]);

  const unavailable = brief.availability.filter((a) => !a.available);

  return (
    <div className="tdb-page">
      <div className="tdb-inner">
        <div className="tdb-header">
          <div className="tdb-title">
            <h1>TPM Daily Action Brief — {brief.briefDate}</h1>
            <p>Dec 9–16 · last 7 days · Product: {brief.product} · Asia/Colombo · Read-only — nothing will be sent or changed</p>
          </div>
          <div className="tdb-header-actions">
            <button className="tdb-btn" onClick={onRefresh} disabled={!onRefresh}>↻ Refresh</button>
            <button className="tdb-btn tdb-btn--primary" onClick={() => window.print()}>⎙ Print / Save PDF</button>
          </div>
        </div>

        <SourceChips availability={brief.availability} />

        {unavailable.length > 0 && (
          <div className="tdb-alert">
            <span className="tdb-alert__icon">⚠️</span>
            <div className="tdb-alert__body">
              <strong>Heads up — {unavailable.map((u) => u.source).join(' + ')} couldn't be checked.</strong>
              {unavailable.map((u) => (
                <div key={u.source}>• <strong>{u.source}:</strong> {u.reason} — check manually: {u.source.includes('outlook-email') ? 'Outlook flagged/unread' : u.source.includes('slack') ? '#ndb-standup + DMs' : '—'}</div>
              ))}
              <div style={{ marginTop: 6, color: 'var(--muted)' }}>“No results” ≠ “couldn't check.” Every warning above means that source's blockers aren't in this brief at all.</div>
            </div>
          </div>
        )}

        <div className="tdb-section">
          <div className="tdb-section__head"><h2>1 · Top 5 — what needs you most</h2><span>ranked by urgency × impact × waiting on you</span></div>
          <p className="tdb-section__sub">MY ACTION = assigned to you · TRACKING = someone else owns it, you should watch it. Every card has a link you can verify.</p>
          <div className="tdb-cards">
            {brief.topActions.map((a) => <TopActionCard key={a.rank} action={a} />)}
          </div>
        </div>

        <div className="tdb-section">
          <div className="tdb-section__head"><h2>2 · Deadlines & Blockers</h2><span>overdue · upcoming · blocked · commitments</span></div>
          <div className="tdb-grid4">
            <div className="tdb-mini">
              <h3>⏰ Overdue</h3>
              {brief.deadlinesAndBlockers.overdue.length === 0 ? <div className="tdb-empty">None by duedate — but {brief.deadlinesAndBlockers.hygieneNote}</div> : <ul>{brief.deadlinesAndBlockers.overdue.map((x) => <li key={x.title}>{x.title}</li>)}</ul>}
            </div>
            <div className="tdb-mini">
              <h3>📅 Due this week + next</h3>
              {brief.deadlinesAndBlockers.upcoming.length === 0 ? <div className="tdb-empty">None on assigned in next 7d</div> : <ul>{brief.deadlinesAndBlockers.upcoming.map((x) => <li key={x.title}><a href={x.url} target="_blank" rel="noreferrer">{x.title}</a> — {x.dueDate}</li>)}</ul>}
            </div>
            <div className="tdb-mini">
              <h3>⛓️ Blocked by others</h3>
              {brief.deadlinesAndBlockers.blocked.length === 0 ? <div className="tdb-empty">None of your 72 have is-blocked-by links</div> : <ul>{brief.deadlinesAndBlockers.blocked.map((x) => <li key={x.title}>{x.title}</li>)}</ul>}
            </div>
            <div className="tdb-mini">
              <h3>📌 Commitments to nudge</h3>
              <ul>{brief.deadlinesAndBlockers.commitments.map((x) => <li key={x.title}><strong>{x.title}</strong> — {x.detail}</li>)}</ul>
            </div>
          </div>
        </div>

        <div className="tdb-section">
          <div className="tdb-section__head"><h2>3 · Meeting Prep — Today</h2><span>from Outlook Calendar (Graph)</span></div>
          {brief.meetings.length === 0 ? (
            <div className="tdb-meeting tdb-meeting--empty">
              <div className="tdb-meeting__time">No events<span>Outlook shows 0 today</span></div>
              <div>
                <h4>No scheduled meetings found</h4>
                <p style={{ margin: '4px 0', fontSize: 'var(--fs-small)', color: 'var(--muted)' }}>Microsoft Outlook (Graph) returned 0 events for Dec 16. If you expected meetings (e.g., NDB Release Sync), they're on a different calendar/account — connect it via Graph so this section can attach 7-day Jira/email context per meeting.</p>
                <ul><li>Useful backdrop from last 7d: NDB-2.12.1 burst today — TECHPUBS-5205/5204 + SDL-15911 Blackduck P1 + 14× ERA-71xxx KMS Phase 1 Pending Review.</li></ul>
              </div>
            </div>
          ) : (
            <div className="tdb-timeline">{brief.meetings.map((m) => <div key={m.title} className="tdb-meeting"><div className="tdb-meeting__time">{m.time}</div><div><h4>{m.title}</h4></div></div>)}</div>
          )}
        </div>

        <div className="tdb-section">
          <div className="tdb-section__head"><h2>4 · Suggested Focus Blocks</h2><span>only if calendar was reachable — no events are ever created</span></div>
          <div className="tdb-focus">
            {brief.focusBlocks.map((b) => (
              <div key={b.time} className="tdb-focus-card">
                <div className="tdb-focus-card__time">{b.time}</div>
                <div style={{ fontWeight: 600, fontSize: 'var(--fs-small)', marginTop: 4 }}>{b.task}</div>
                <p>{b.why}</p>
              </div>
            ))}
          </div>
          <p style={{ fontSize: 'var(--fs-small)', color: 'var(--muted)', marginTop: 10 }}>Outlook shows free all day — these are suggestions only. I never create calendar events. With Graph connected, I'd propose around real free/busy.</p>
        </div>

        <div className="tdb-footer">
          <span>Provenance: Jira PAT ✓ (72 assigned open, 1 touched in 7d) · Outlook Email ⚠️ · Outlook Calendar ✓ (0 events) · Slack ⚠️ · Viewed Dec 16 23:37 IST · Read-only — no messages sent, no tickets changed, no events created.</span>
          <span>Skill: tpm-daily-brief v1.1.0 · <a href="https://jira.nutanix.com/secure/IssueNavigator.jspa?jql=assignee%3Dnamratha.singh%20AND%20statusCategory%20!%3D%20Done" target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>Open assigned in Jira</a></span>
        </div>
      </div>
    </div>
  );
}
