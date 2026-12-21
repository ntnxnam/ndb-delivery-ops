import React, { useState, useCallback, useMemo } from 'react';
import { useTeamDetect } from '../../hooks/useTeamDetect';
import { useComponentCoverage } from '../../hooks/useComponentCoverage';
import LeadershipTree from './LeadershipTree';
import ComponentCoverage from './ComponentCoverage';
import { useTeamAdmin } from '../../hooks/useTeamAdmin';

export function slugifyTeamId(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

const fieldLabel = { display: 'block', fontSize: '14px', fontWeight: 500, marginBottom: '4px' };
const fieldError = { fontSize: '12px', color: '#dc2626', margin: '4px 0 0' };
const input = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '6px 10px',
  fontSize: '14px',
  border: '1px solid #d1d5db',
  borderRadius: '4px',
};
const inputError = { ...input, borderColor: '#fca5a5', backgroundColor: '#fef2f2' };
const button = (bg, color = 'white') => ({
  padding: '6px 14px',
  minHeight: '2rem',
  backgroundColor: bg,
  color,
  border: 'none',
  borderRadius: '6px',
  fontSize: '14px',
  cursor: 'pointer',
});
const chipStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  background: '#e0e7ff',
  color: '#3730a3',
  borderRadius: '12px',
  padding: '2px 8px',
  fontSize: '12px',
  margin: '2px',
};
const chipRemove = { cursor: 'pointer', fontWeight: 700, marginLeft: '4px', padding: '2px 6px', minWidth: '24px', minHeight: '24px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: '8px' };

const CONTACT_ROWS = [
  { key: 'team', label: 'Team' },
  { key: 'serv_team', label: 'Serv team' },
  { key: 'doc_team', label: 'Doc Team' },
  { key: 'security_team', label: 'Security team' },
  { key: 'legal', label: 'Legal' },
  { key: 'documentation', label: 'Documentation' },
  { key: 'trade_compliance', label: 'Trade Compliance' },
  { key: 'others', label: 'Others' },
];

function ChipInput({ value, onChange, placeholder, suggestions = [], error }) {
  const [inputVal, setInputVal] = useState('');
  const [showSug, setShowSug] = useState(false);
  const filtered = useMemo(() => {
    const q = inputVal.toLowerCase().trim();
    if (!q) return suggestions.slice(0, 8);
    return suggestions.filter(s => s.toLowerCase().includes(q) && !value.includes(s)).slice(0, 8);
  }, [inputVal, value, suggestions]);

  const addChip = (chip) => {
    const vals = String(chip).split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
    const next = [...value];
    for (const v of vals) if (!next.includes(v)) next.push(v);
    onChange(next);
    setInputVal('');
    setShowSug(false);
  };
  const removeChip = (chip) => onChange(value.filter(v => v !== chip));
  const onKeyDown = (e) => {
    if ((e.key === 'Enter' || e.key === ',') && inputVal.trim()) {
      e.preventDefault();
      addChip(inputVal.trim());
    } else if (e.key === 'Backspace' && !inputVal && value.length) {
      removeChip(value[value.length - 1]);
    }
  };
  const onPaste = (e) => {
    const text = e.clipboardData.getData('text');
    if (text && /[,;\n]/.test(text)) {
      e.preventDefault();
      addChip(text);
    }
  };
  const onBlurAdd = () => {
    if (inputVal.trim()) addChip(inputVal.trim());
    setTimeout(() => setShowSug(false), 150);
  };
  return (
    <div style={{ border: `1px solid ${error ? '#fca5a5' : '#d1d5db'}`, borderRadius: '4px', padding: '4px', minHeight: '34px', background: error ? '#fef2f2' : 'white' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center' }}>
        {value.map(v => (
          <span key={v} style={chipStyle}>{v}<span role="button" tabIndex={0} aria-label={`Remove ${v}`} style={chipRemove} onClick={() => removeChip(v)} onKeyDown={(e) => e.key === 'Enter' && removeChip(v)}>×</span></span>
        ))}
        <input
          value={inputVal}
          onChange={e => { setInputVal(e.target.value); setShowSug(true); }}
          onFocus={() => setShowSug(true)}
          onBlur={onBlurAdd}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          placeholder={value.length === 0 ? placeholder : ''}
          aria-label={placeholder}
          style={{ border: 'none', outline: 'none', fontSize: '14px', flex: '1 0 120px', minWidth: '80px', padding: '4px' }}
        />
      </div>
      {showSug && filtered.length > 0 && (
        <div role="listbox" style={{ borderTop: '1px solid #e5e7eb', marginTop: '4px', maxHeight: '120px', overflowY: 'auto' }}>
          {filtered.map(s => (
            <div key={s} role="option" aria-selected={value.includes(s)} onMouseDown={() => addChip(s)} style={{ padding: '4px 8px', cursor: 'pointer', fontSize: '13px', background: value.includes(s) ? '#f3f4f6' : 'white' }}>{s}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function summary(team) {
  const comps = team.components || Object.keys(team.featureComponents || {});
  const cal = team.sprintCalendar;
  return [
    `Project ${team.projectKey || team.custom_project_key || '—'}`,
    `board ${team.boardId || '—'}`,
    cal ? `S1 ${cal.s1StartIso} · ${cal.sprintDays}d` : 'no sprint calendar',
    comps.length ? `components ${comps.join(', ')}` : 'no components',
  ].join(' · ');
}

function parseComponentsFromJql(jql) {
  if (!jql || typeof jql !== 'string') return [];
  // Match component in (...) handling quoted strings with commas
  const m = jql.match(/component\s+in\s*\(([^)]+)\)/i);
  if (!m) return [];
  const raw = m[1];
  // Split respecting quoted values: "NDB Databases" stays together
  const parts = [];
  let cur = '';
  let inQuote = false;
  let escapeNext = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (escapeNext) { cur += ch; escapeNext = false; continue; }
    if (ch === '\\') { escapeNext = true; cur += ch; continue; }
    if (ch === '"') { inQuote = !inQuote; cur += ch; continue; }
    if (ch === ',' && !inQuote) { parts.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts.map(s => s.trim().replace(/^"|"$/g, '').replace(/\\"/g, '"')).filter(Boolean);
}
function parsePrimaryComponentsFromJql(jql) {
  // TeamForm.js:parsePrimaryComponentsFromJql — extract "primary component" in (...) values (spec 2026-12-16)
  if (!jql || typeof jql !== 'string') return [];
  const m = jql.match(/"primary component"\s+in\s*\(([^)]+)\)/i);
  if (!m) return [];
  const raw = m[1];
  const parts = [];
  let cur = '';
  let inQuote = false;
  let escapeNext = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (escapeNext) { cur += ch; escapeNext = false; continue; }
    if (ch === '\\') { escapeNext = true; cur += ch; continue; }
    if (ch === '"') { inQuote = !inQuote; cur += ch; continue; }
    if (ch === ',' && !inQuote) { parts.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts.map(s => s.trim().replace(/^"|"$/g, '').replace(/\\"/g, '"')).filter(Boolean);
}
function esc(v) { return String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"'); }
function dedupeTrim(arr) { const seen = new Set(); const out = []; for (const v of arr) { const s = String(v || '').trim(); if (!s) continue; const k = s.toLowerCase(); if (seen.has(k)) continue; seen.add(k); out.push(s); } return out; }
function initialComponentsFor(team) {
  if (!team) return [];
  if (Array.isArray(team.components) && team.components.length) return team.components;
  const fromJql = parseComponentsFromJql(team.baseFilter || team.base_jql || team.baseJql || '');
  if (fromJql.length) return fromJql;
  if (team.featureComponents && typeof team.featureComponents === 'object') {
    const keys = Object.keys(team.featureComponents);
    if (keys.length) return keys;
  }
  return [];
}
function initialPrimaryComponentsFor(team) {
  // TeamForm.js:initialPrimaryComponentsFor — resolve primaryComponents from team field or JQL (spec 2026-12-16)
  if (!team) return [];
  if (Array.isArray(team.primaryComponents) && team.primaryComponents.length) return team.primaryComponents;
  if (Array.isArray(team.primary_components) && team.primary_components.length) return team.primary_components;
  const fromJql = parsePrimaryComponentsFromJql(team.baseFilter || team.base_jql || team.baseJql || '');
  if (fromJql.length) return fromJql;
  return [];
}
function formatJql(jql) {
  if (!jql || jql.startsWith('(add ')) return jql;
  let out = String(jql);
  out = out.replace(/\s+OR\s+/g, '\nOR\n');
  out = out.replace(/\s+AND\s+/g, '\nAND\n');
  out = out.replace(/\(\s*/g, '(\n  ');
  out = out.replace(/\s*\)/g, '\n)');
  out = out.replace(/,\s*/g, ', ');
  const lines = out.split('\n');
  let indent = 0;
  const formatted = lines.map(l => {
    const t = l.trim();
    if (!t) return '';
    if (t === ')') indent = Math.max(0, indent - 1);
    const res = '  '.repeat(indent) + t;
    if (t.endsWith('(')) indent += 1;
    return res;
  }).filter(l => l !== '').join('\n');
  return formatted;
}

// TeamForm.js:204 buildPreview — takes primaryComponents param, only adds primary clause if non-empty and valid (spec 2026-12-16)
export function buildPreview({ isShared, customKey, components, primaryComponents, contactRows, leaderDLs, validPrimaryComponents }) {
  const comps = dedupeTrim((components || []).filter(Boolean));
  if (comps.length === 0) return '(add at least one component to preview)';
  const shared = 'ENG, FEAT, ONCALL, TH, SDL, TECHPUBS, SR, LEG, ACP, LBDR';
  const innerParts = [];
  innerParts.push(`component in (${comps.map(c => /\s/.test(c) || c.includes('"') ? `"${esc(c)}"` : c).join(', ')})`);
  // Primary component: optional — only include if primaryComponents non-empty (validated via /validate-field-values)
  // If validPrimaryComponents allowlist supplied (filtered by JIRA), use it; otherwise use primaryComponents directly
  const primRaw = dedupeTrim((primaryComponents || []).filter(Boolean));
  let primaryCandidates = [];
  if (Array.isArray(validPrimaryComponents)) {
    primaryCandidates = dedupeTrim(validPrimaryComponents);
  } else if (primRaw.length > 0) {
    primaryCandidates = primRaw;
  }
  if (primaryCandidates.length > 0) {
    innerParts.push(`"primary component" in (${primaryCandidates.map(c => `"${esc(c)}"`).join(', ')})`);
  }
  const dl = [];
  const handles = [];
  // Leadership DLs (PM/Dev/QA - 3) auto-included
  const leaderDLParts = dedupeTrim(leaderDLs || []).map(v => `membersOf("${esc(v)}")`);
  dl.push(...leaderDLParts);
  for (const r of Object.values(contactRows || {})) {
    if (!r || !r.entries || r.dotted) continue; // dotted = display/escalation only, not JQL
    if (r.isDL) dl.push(...dedupeTrim(r.entries).map(v => `membersOf("${esc(v)}")`));
    else handles.push(...dedupeTrim(r.entries));
  }
  const assignee = [...dl, ...handles];
  if (assignee.length) innerParts.push(`assignee in (${assignee.join(', ')})`);
  innerParts.push(`issuetype in ("Era Oncall", "ERA Oncall")`);
  const inner = innerParts.join(' OR ');
  if (isShared) return `project in (${shared}) AND (${inner})`;
  const customKeys = dedupeTrim(String(customKey || '').split(/[,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean));
  const custom = customKeys.length ? customKeys.join(', ') : 'ERA';
  return `(project in (${custom}) OR (project in (${shared}) AND (${inner})))`;
}

export default function TeamForm({ initialTeam = null, onSave, onCancel }) {
  const editMode = Boolean(initialTeam);
  const { detecting, detectError, calendarLoading, loadProject, loadBoardCalendar } = useTeamDetect();
  const { validateLeader } = useTeamAdmin();
  const { coverage, loading: coverageLoading, error: coverageError, check: checkCoverage } = useComponentCoverage();
  const [name, setName] = useState(initialTeam?.name || '');
  const [teamId, setTeamId] = useState(initialTeam?.id || '');
  const [idTouched, setIdTouched] = useState(editMode);
  const [isShared, setIsShared] = useState(() => {
    if (initialTeam?.is_shared_project !== undefined) return initialTeam.is_shared_project;
    if (initialTeam?.custom_project_key) return false;
    if (initialTeam?.projectKey && initialTeam.projectKey !== 'ENG') return false;
    return true;
  });
  const [customKey, setCustomKey] = useState(() => {
    if (initialTeam?.custom_project_key) return initialTeam.custom_project_key;
    if (initialTeam?.projectKey && initialTeam.projectKey !== 'ENG') return initialTeam.projectKey;
    return '';
  });
  const [components, setComponents] = useState(() => initialComponentsFor(initialTeam));
  const [primaryComponents, setPrimaryComponents] = useState(() => initialPrimaryComponentsFor(initialTeam));
  const [primaryParentFilter, setPrimaryParentFilter] = useState('');
  const [pmDL, setPmDL] = useState(() => (initialTeam?.leader_outlook_dls || [])[0] || '');
  const [devDL, setDevDL] = useState(() => (initialTeam?.leader_outlook_dls || [])[1] || '');
  const [qaDL, setQaDL] = useState(() => (initialTeam?.leader_outlook_dls || [])[2] || '');
  const leaderDLs = [pmDL, devDL, qaDL].map(s => String(s || '').trim()).filter(Boolean);
  const [releasePrimary, setReleasePrimary] = useState(() => String(initialTeam?.releaseProjects?.primary || '').trim().toUpperCase());
  const [releaseCompanions, setReleaseCompanions] = useState(() => (initialTeam?.releaseProjects?.companions || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
  const [gapPrefixes, setGapPrefixes] = useState(() => (initialTeam?.gapProjectPrefixes || []).map((v) => String(v).trim()).filter(Boolean));
  const [suggestedComponents, setSuggestedComponents] = useState(() => (initialTeam?.suggestedComponents || []).map((v) => String(v).trim()).filter(Boolean));
  const [dedicatedComponents, setDedicatedComponents] = useState(() => (initialTeam?.dedicatedComponents || []).map((v) => String(v).trim()).filter(Boolean));
  const [homeProjects, setHomeProjects] = useState(() => (initialTeam?.homeProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
  const [companionDisciplines, setCompanionDisciplines] = useState(() => (initialTeam?.companionDisciplines || []).map((d) => ({ projectKey: String(d.projectKey || d.key || '').trim().toUpperCase(), label: String(d.label || '').trim(), hardGate: String(d.hardGate || 'GA').trim().toUpperCase() })).filter((d) => d.projectKey));
  const [companionComponentProjects, setCompanionComponentProjects] = useState(() => (initialTeam?.companionComponentProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
  const [featureProjectKey, setFeatureProjectKey] = useState(() => String(initialTeam?.featureProjectKey || '').trim().toUpperCase());
  const [labelPrefix, setLabelPrefix] = useState(() => String(initialTeam?.labelPrefix || '').trim());
  const [releasePrefix, setReleasePrefix] = useState(() => String(initialTeam?.releasePrefix || '').trim());
  const [confluenceSpaceKey, setConfluenceSpaceKey] = useState(() => String(initialTeam?.confluenceSpaceKey || '').trim().toUpperCase());
  const [componentOwnership, setComponentOwnership] = useState(() => {
    const raw = initialTeam?.componentOwnership || {};
    return Object.entries(raw).map(([k, v]) => ({ pattern: String(k).trim(), owner: String(v?.owner || v || '').trim(), ownerDisplayName: String(v?.ownerDisplayName || v?.owner || v || '').trim() })).filter((r) => r.pattern);
  });
  const [emailSenders, setEmailSenders] = useState(() => (initialTeam?.emailSenders || []).map(v => String(v).trim()).filter(Boolean));
  const [aiUsers, setAiUsers] = useState(() => (initialTeam?.aiUsers || []).map(v => String(v).trim()).filter(Boolean));
  const [tcmsBaseUrl, setTcmsBaseUrl] = useState(() => String(initialTeam?.tcms?.baseUrl || '').trim());
  const [tcmsProjectSegment, setTcmsProjectSegment] = useState(() => String(initialTeam?.tcms?.projectSegment || '').trim());
  // ── Capacity Planning (§6, Inc 3) ─────────────────────────────────────────
  const DEFAULT_CAPACITY = {
    enabled: false,
    fyStartMonth: 8,
    roles: [
      { key: 'SWE', label: 'SWE', pct: 0.8, kind: 'dev' },
      { key: 'TL', label: 'TL', pct: 0.4, kind: 'dev' },
      { key: 'QA', label: 'QA', pct: 0.8, kind: 'qa' },
    ],
    tshirt: [
      { size: 'XS', minWeeks: 0, maxWeeks: 1 },
      { size: 'S', minWeeks: 1, maxWeeks: 3 },
      { size: 'M', minWeeks: 3, maxWeeks: 5 },
      { size: 'L', minWeeks: 5, maxWeeks: 8 },
      { size: 'XL', minWeeks: 8, maxWeeks: 13 },
      { size: 'XXL', minWeeks: 13, maxWeeks: 26 },
      { size: 'XXXL', minWeeks: 26, maxWeeks: 52 },
    ],
    gates: [
      { key: 'allocationStart', label: 'EC' },
      { key: 'commitGate', label: 'CG' },
      { key: 'codeComplete', label: 'CC' },
      { key: 'ship', label: 'PG' },
    ],
    reservePct: 20,
    demandJql: '',
    fields: {},
    ktloJql: '',
    ktloAvgEffortDays: 0,
    doneRules: { dev: [{ statuses: ['Closed'] }, { types: ['Bug', 'Improvement'], statuses: ['Resolved'] }], qa: [{ types: ['Bug', 'Improvement', 'Test', 'Test Plan'], statuses: ['Closed'] }] },
    workstreams: [],
  };
  const [capacityEnabled, setCapacityEnabled] = useState(() => Boolean(initialTeam?.capacity?.enabled));
  const [capacityFyStartMonth, setCapacityFyStartMonth] = useState(() => {
    const v = initialTeam?.capacity?.fyStartMonth;
    return Number.isFinite(v) && v >= 1 && v <= 12 ? v : DEFAULT_CAPACITY.fyStartMonth;
  });
  const [capacityReservePct, setCapacityReservePct] = useState(() => {
    const v = initialTeam?.capacity?.reservePct;
    return Number.isFinite(v) ? v : DEFAULT_CAPACITY.reservePct;
  });
  const [capacityRoles, setCapacityRoles] = useState(() => {
    const r = initialTeam?.capacity?.roles;
    return Array.isArray(r) && r.length ? r.map((x) => ({ key: String(x.key||'').trim(), label: String(x.label||x.key||'').trim(), pct: Number(x.pct), kind: String(x.kind||'dev').trim().toLowerCase() })) : DEFAULT_CAPACITY.roles;
  });
  const [capacityTshirt, setCapacityTshirt] = useState(() => {
    const t = initialTeam?.capacity?.tshirt;
    return Array.isArray(t) && t.length ? t.map((x) => ({ size: String(x.size||'').trim(), minWeeks: Number(x.minWeeks), maxWeeks: Number(x.maxWeeks) })) : DEFAULT_CAPACITY.tshirt;
  });
  const [capacityGates, setCapacityGates] = useState(() => {
    const g = initialTeam?.capacity?.gates;
    return Array.isArray(g) && g.length ? g.map((x) => ({ key: String(x.key||'').trim(), label: String(x.label||x.key||'').trim() })) : DEFAULT_CAPACITY.gates;
  });
  const [capacityDemandJql, setCapacityDemandJql] = useState(() => String(initialTeam?.capacity?.demandJql || ''));
  const [capacityFields, setCapacityFields] = useState(() => {
    const f = initialTeam?.capacity?.fields;
    return f && typeof f === 'object' && !Array.isArray(f) ? { size: String(f.size||''), priority: String(f.priority||''), workstream: String(f.workstream||''), qaEffort: String(f.qaEffort||f.qaEffortDays||'') } : { size: '', priority: '', workstream: '', qaEffort: '' };
  });
  const [capacityKtloJql, setCapacityKtloJql] = useState(() => String(initialTeam?.capacity?.ktloJql || ''));
  const [capacityKtloAvgEffortDays, setCapacityKtloAvgEffortDays] = useState(() => Number.isFinite(initialTeam?.capacity?.ktloAvgEffortDays) ? Number(initialTeam.capacity.ktloAvgEffortDays) : 0);
  const [capacityWorkstreams, setCapacityWorkstreams] = useState(() => {
    const w = initialTeam?.capacity?.workstreams;
    return Array.isArray(w) ? w.map((v)=>String(v).trim()).filter(Boolean) : [];
  });
  const [capacityAdvancedOpen, setCapacityAdvancedOpen] = useState(() => Boolean(initialTeam?.capacity));
  const [advancedOpen, setAdvancedOpen] = useState(false);
  // Per-team component registry via productService/teamBoardConfig (D1) — replaces global teamComponentsConfig constants
  // For ndb: 23 suggested / 40 dedicated; for ncn/prism-infra empty → [] (no fallback, empty list for teams with none)
  // NDB Databases / NDB Service removed — not valid in JIRA primary component as of 2026-12 (enforced by jqlBlacklist gate)
  const suggestedList = useMemo(() => dedupeTrim(suggestedComponents), [suggestedComponents]);
  const dedicatedList = useMemo(() => dedupeTrim(dedicatedComponents), [dedicatedComponents]);
  const [baseFilter, setBaseFilter] = useState(initialTeam?.baseFilter || initialTeam?.base_jql || '');
  const [leadership, setLeadership] = useState(() => initialTeam?.leadership || null);
  const [contactRows, setContactRows] = useState(() => {
    const init = {};
    for (const r of CONTACT_ROWS) {
      const existing = initialTeam?.contacts?.[r.key];
      if (existing) init[r.key] = { entries: existing.entries || [], isDL: Boolean(existing.isDL), dotted: Boolean(existing.dotted) };
      else init[r.key] = { entries: [], isDL: false, dotted: false };
    }
    return init;
  });
  const [selection, setSelection] = useState({
    projectKey: initialTeam?.projectKey || initialTeam?.custom_project_key?.split(',')[0]?.trim() || '',
    boardId: initialTeam?.boardId != null ? String(initialTeam.boardId) : '',
    sprintCalendar: initialTeam?.sprintCalendar || null,
    calendarError: '',
    calendarManual: false,
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [triedSave, setTriedSave] = useState(false);
  const [copyOk, setCopyOk] = useState(false);

  const handleName = (value) => {
    setName(value);
    if (!idTouched) setTeamId(slugifyTeamId(value));
  };

  const handleContactChange = (key, entries) => {
    setContactRows(prev => ({ ...prev, [key]: { ...prev[key], entries } }));
  };
  const handleContactToggle = (key, field = 'isDL') => {
    setContactRows(prev => ({ ...prev, [key]: { ...prev[key], [field]: !prev[key][field] } }));
  };

  // Validate primary component options exist in JIRA before including — check first, then construct
  // TeamForm.js:primaryValidation — validates primaryComponents via POST /api/admin/validate-field-values (spec 2026-12-16)
  const [validPrimaryComponents, setValidPrimaryComponents] = useState(null);
  const [primaryValidation, setPrimaryValidation] = useState({ invalid: [], checking: false });
  React.useEffect(() => {
    const prims = dedupeTrim((primaryComponents || []).filter(Boolean));
    if (prims.length === 0) { setValidPrimaryComponents(null); setPrimaryValidation({ invalid: [], checking: false }); return; }
    const jiraToken = localStorage.getItem('jiraToken') || '';
    const username = localStorage.getItem('username') || localStorage.getItem('userEmail') || '';
    if (!jiraToken || !username) { setValidPrimaryComponents(null); return; }
    let cancelled = false;
    setPrimaryValidation({ invalid: [], checking: true });
    // Debounce to avoid hammering on every keystroke
    const id = setTimeout(async () => {
      try {
        const { getApiBase, authenticatedPost } = await import('../../shared/services/apiService');
        const base = getApiBase();
        const res = await authenticatedPost(
          `${base}/api/admin/validate-field-values`,
          { field: 'primary component', values: prims },
          { jiraToken, username },
          { timeout: 10000 }
        );
        if (cancelled) return;
        const data = res?.data || res;
        if (data?.success) {
          setValidPrimaryComponents(data.valid || prims);
          setPrimaryValidation({ invalid: data.invalid || [], checking: false });
        } else {
          setValidPrimaryComponents(null);
          setPrimaryValidation({ invalid: [], checking: false });
        }
      } catch {
        if (!cancelled) { setValidPrimaryComponents(null); setPrimaryValidation({ invalid: [], checking: false }); }
      }
    }, 600);
    return () => { cancelled = true; clearTimeout(id); };
  }, [primaryComponents]);

  // Cascading select logic for Primary Component suggestions (spec 2026-12-16)
  // - For dedicated-project teams (ERA has 39 dedicated components), show all ERA components
  // - For shared-project teams (no dedicated project, e.g., NCN in ENG), same chosen Component list applies to both FEAT and ENG
  const primarySuggestions = useMemo(() => {
    const customKeys = dedupeTrim(String(customKey || '').split(/[,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean));
    const isDedicatedERA = !isShared && customKeys.includes('ERA');
    if (isDedicatedERA) return dedicatedList;
    return dedupeTrim(components);
  }, [components, customKey, isShared, dedicatedList]);

  const filteredPrimarySuggestions = useMemo(() => {
    if (!primaryParentFilter) return primarySuggestions;
    // Two-level cascading: first dropdown = parent component group (FEAT parent), second level filtered by parent
    // For MVP, parent filter narrows suggestions to those containing parent token or exact group; we keep simple includes filter
    // In full JIRA cascading, parent would map to child list via featureComponents; here we simulate with substring match
    const token = primaryParentFilter.toLowerCase();
    return primarySuggestions.filter(s => s.toLowerCase().includes(token));
  }, [primarySuggestions, primaryParentFilter]);

  const previewJql = buildPreview({ isShared, customKey, components, primaryComponents, contactRows, leaderDLs, validPrimaryComponents });

  // Keep baseFilter in sync with preview unless user has manually edited it
  const [baseFilterTouched, setBaseFilterTouched] = useState(false);
  React.useEffect(() => { if (!baseFilterTouched) setBaseFilter(previewJql); }, [previewJql]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { // re-init if initialTeam changes (edit switch)
    setComponents(initialComponentsFor(initialTeam));
    setPrimaryComponents(initialPrimaryComponentsFor(initialTeam));
    setPrimaryParentFilter('');
    setReleasePrimary(String(initialTeam?.releaseProjects?.primary || '').trim().toUpperCase());
    setReleaseCompanions((initialTeam?.releaseProjects?.companions || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
    setGapPrefixes((initialTeam?.gapProjectPrefixes || []).map((v) => String(v).trim()).filter(Boolean));
    setSuggestedComponents((initialTeam?.suggestedComponents || []).map((v) => String(v).trim()).filter(Boolean));
    setDedicatedComponents((initialTeam?.dedicatedComponents || []).map((v) => String(v).trim()).filter(Boolean));
    setHomeProjects((initialTeam?.homeProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
    setCompanionDisciplines((initialTeam?.companionDisciplines || []).map((d) => ({ projectKey: String(d.projectKey || d.key || '').trim().toUpperCase(), label: String(d.label || '').trim(), hardGate: String(d.hardGate || 'GA').trim().toUpperCase() })).filter((d) => d.projectKey));
    setCompanionComponentProjects((initialTeam?.companionComponentProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
    setFeatureProjectKey(String(initialTeam?.featureProjectKey || '').trim().toUpperCase());
    setLabelPrefix(String(initialTeam?.labelPrefix || '').trim());
    setReleasePrefix(String(initialTeam?.releasePrefix || '').trim());
    setConfluenceSpaceKey(String(initialTeam?.confluenceSpaceKey || '').trim().toUpperCase());
    setComponentOwnership(() => {
      const raw = initialTeam?.componentOwnership || {};
      return Object.entries(raw).map(([k, v]) => ({ pattern: String(k).trim(), owner: String(v?.owner || v || '').trim(), ownerDisplayName: String(v?.ownerDisplayName || v?.owner || v || '').trim() })).filter((r) => r.pattern);
    });
    setEmailSenders((initialTeam?.emailSenders || []).map(v => String(v).trim()).filter(Boolean));
    setAiUsers((initialTeam?.aiUsers || []).map(v => String(v).trim()).filter(Boolean));
    setTcmsBaseUrl(String(initialTeam?.tcms?.baseUrl || '').trim());
    setTcmsProjectSegment(String(initialTeam?.tcms?.projectSegment || '').trim());
    setBaseFilter(initialTeam?.baseFilter || initialTeam?.base_jql || '');
    setLeadership(initialTeam?.leadership || null);
    setBaseFilterTouched(false);
    setContactRows(() => {
      const init = {};
      for (const r of CONTACT_ROWS) {
        const existing = initialTeam?.contacts?.[r.key];
        if (existing) init[r.key] = { entries: existing.entries || [], isDL: Boolean(existing.isDL), dotted: Boolean(existing.dotted) };
        else init[r.key] = { entries: [], isDL: false, dotted: false };
      }
      return init;
    });
    setSelection({
      projectKey: initialTeam?.projectKey || initialTeam?.custom_project_key?.split(',')[0]?.trim() || '',
      boardId: initialTeam?.boardId != null ? String(initialTeam.boardId) : '',
      sprintCalendar: initialTeam?.sprintCalendar || null,
      calendarError: '',
      calendarManual: false,
    });
    // Capacity (Inc 3, §6) — re-init from teamBoardConfig.capacity; missing → defaults
    const cap = initialTeam?.capacity || {};
    setCapacityEnabled(Boolean(cap.enabled));
    setCapacityFyStartMonth(Number.isFinite(cap.fyStartMonth) && cap.fyStartMonth >=1 && cap.fyStartMonth <=12 ? cap.fyStartMonth : DEFAULT_CAPACITY.fyStartMonth);
    setCapacityReservePct(Number.isFinite(cap.reservePct) ? cap.reservePct : DEFAULT_CAPACITY.reservePct);
    setCapacityRoles(Array.isArray(cap.roles) && cap.roles.length ? cap.roles.map((x)=>({ key: String(x.key||'').trim(), label: String(x.label||x.key||'').trim(), pct: Number(x.pct), kind: String(x.kind||'dev').trim().toLowerCase() })) : DEFAULT_CAPACITY.roles);
    setCapacityTshirt(Array.isArray(cap.tshirt) && cap.tshirt.length ? cap.tshirt.map((x)=>({ size: String(x.size||'').trim(), minWeeks: Number(x.minWeeks), maxWeeks: Number(x.maxWeeks) })) : DEFAULT_CAPACITY.tshirt);
    setCapacityGates(Array.isArray(cap.gates) && cap.gates.length ? cap.gates.map((x)=>({ key: String(x.key||'').trim(), label: String(x.label||x.key||'').trim() })) : DEFAULT_CAPACITY.gates);
    setCapacityDemandJql(String(cap.demandJql||''));
    setCapacityFields(cap.fields && typeof cap.fields==='object' && !Array.isArray(cap.fields) ? { size: String(cap.fields.size||''), priority: String(cap.fields.priority||''), workstream: String(cap.fields.workstream||''), qaEffort: String(cap.fields.qaEffort||cap.fields.qaEffortDays||'') } : { size: '', priority: '', workstream: '', qaEffort: '' });
    setCapacityKtloJql(String(cap.ktloJql||''));
    setCapacityKtloAvgEffortDays(Number.isFinite(cap.ktloAvgEffortDays) ? Number(cap.ktloAvgEffortDays) : 0);
    setCapacityWorkstreams(Array.isArray(cap.workstreams) ? cap.workstreams.map((v)=>String(v).trim()).filter(Boolean) : []);
    setCapacityAdvancedOpen(Boolean(initialTeam?.capacity));
  }, [initialTeam?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nameError = triedSave && !name.trim() ? 'Team name is required' : '';
  const compError = triedSave && components.length === 0 ? 'Add at least one component' : '';
  const customError = triedSave && !isShared && !customKey.trim() ? 'Custom project key is required' : '';
  const sprintCalendarError = triedSave && !selection.sprintCalendar ? 'Sprint calendar is required — set board and load S1 start + sprint length' : '';
  const releasePrimaryError = triedSave && !releasePrimary.trim() ? 'Primary release project is required' : (releasePrimary.trim() && !/^[A-Z][A-Z0-9_]+$/.test(releasePrimary.trim().toUpperCase()) ? 'Invalid project key (A-Z, 0-9, _)' : '');
  const releaseCompanionsError = (() => {
    const bad = (releaseCompanions || []).filter((v) => !/^[A-Z][A-Z0-9_]+$/.test(String(v || '').trim().toUpperCase()));
    return bad.length ? `Invalid companion keys: ${bad.join(', ')}` : '';
  })();
  const featureProjectKeyError = featureProjectKey.trim() && !/^[A-Z][A-Z0-9_]+$/.test(featureProjectKey.trim().toUpperCase()) ? 'Invalid project key (A-Z, 0-9, _)' : '';
  const labelPrefixError = labelPrefix.trim() && !/^[a-z0-9-]+$/.test(labelPrefix.trim()) ? 'Must be lowercase letters, numbers, hyphen' : '';
  const releasePrefixError = releasePrefix.trim() && !/^[A-Z0-9\- ]+$/.test(releasePrefix.trim()) ? 'Must be uppercase letters, numbers, hyphen, space' : '';
  const confluenceSpaceKeyError = confluenceSpaceKey.trim() && !/^[A-Z][A-Z0-9]+$/.test(confluenceSpaceKey.trim().toUpperCase()) ? 'Invalid space key (A-Z, 0-9, start with letter)' : '';
  const tcmsBaseUrlError = (() => {
    const v = tcmsBaseUrl.trim();
    if (!v) return '';
    try { new URL(v); return ''; } catch { return 'Must be a valid URL (https://…)'; }
  })();
  const tcmsProjectSegmentError = tcmsProjectSegment.trim() && !/^[A-Z0-9_-]+$/i.test(tcmsProjectSegment.trim()) ? 'Alphanumeric, hyphen, underscore only' : '';
  const tcmsError = (tcmsBaseUrl.trim() || tcmsProjectSegment.trim()) && (!tcmsBaseUrl.trim() || !tcmsProjectSegment.trim()) ? 'Both TCMS Base URL and Project Segment are required when either is set' : (tcmsBaseUrlError || tcmsProjectSegmentError);

  // Prefill primary from projectKey/custom_project_key when empty (A11): infer from first custom key or projectKey
  React.useEffect(() => {
    if (releasePrimary.trim()) return;
    const inferred = !isShared
      ? (dedupeTrim(String(customKey || '').split(/[,;]+/))[0] || String(selection.projectKey || '').trim().toUpperCase() || '')
      : (String(selection.projectKey || '').trim().toUpperCase() || '');
    if (inferred && /^[A-Z][A-Z0-9_]+$/.test(inferred)) setReleasePrimary(inferred);
  }, [isShared, customKey, selection.projectKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // TeamForm.js:canSave — Component + sprintCalendar + releasePrimary mandatory (pre-A11)
  const canSave = Boolean(name.trim() && teamId && components.length > 0 && (!isShared ? customKey.trim() : true) && releasePrimary.trim() && selection.sprintCalendar && !sprintCalendarError && !releasePrimaryError && !releaseCompanionsError && !featureProjectKeyError && !labelPrefixError && !releasePrefixError && !confluenceSpaceKeyError && !tcmsError) && !saving;

  const handleSave = async () => {
    setTriedSave(true);
    if (!canSave) {
      setSaveError('Fix the highlighted fields before saving.');
      return;
    }
    setSaving(true);
    setSaveError('');
    const contacts = {};
    for (const r of CONTACT_ROWS) {
      contacts[r.key] = contactRows[r.key];
    }
    const boardIdNum = selection.boardId ? Number(String(selection.boardId).trim()) : null;
    const payload = {
      name: name.trim(),
      is_shared_project: isShared,
      custom_project_key: isShared ? null : customKey.trim().toUpperCase(),
      components,
      primaryComponents: dedupeTrim(primaryComponents),
      leader_outlook_dls: leaderDLs,
      contacts,
      leadership,
      releaseProjects: releasePrimary.trim() ? { primary: releasePrimary.trim().toUpperCase(), companions: dedupeTrim(releaseCompanions.map((v) => String(v || '').trim().toUpperCase()).filter(Boolean)) } : null,
      gapProjectPrefixes: dedupeTrim(gapPrefixes),
      suggestedComponents: dedupeTrim(suggestedComponents),
      dedicatedComponents: dedupeTrim(dedicatedComponents),
      emailSenders: dedupeTrim(emailSenders),
      aiUsers: dedupeTrim(aiUsers),
      homeProjects: dedupeTrim(homeProjects.map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
      companionDisciplines: companionDisciplines.map((d) => ({ projectKey: String(d.projectKey).trim().toUpperCase(), label: String(d.label).trim(), hardGate: String(d.hardGate).trim().toUpperCase() === 'PG' ? 'PG' : 'GA' })).filter((d) => d.projectKey && d.label),
      companionComponentProjects: dedupeTrim(companionComponentProjects.map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
      featureProjectKey: featureProjectKey.trim() ? featureProjectKey.trim().toUpperCase() : null,
      labelPrefix: labelPrefix.trim() ? labelPrefix.trim() : null,
      releasePrefix: releasePrefix.trim() ? releasePrefix.trim() : null,
      confluenceSpaceKey: confluenceSpaceKey.trim() ? confluenceSpaceKey.trim().toUpperCase() : null,
      tcms: (tcmsBaseUrl.trim() || tcmsProjectSegment.trim()) ? { baseUrl: tcmsBaseUrl.trim() || null, projectSegment: tcmsProjectSegment.trim() || null } : null,
      componentOwnership: (() => {
        const out = {};
        for (const r of componentOwnership) {
          const pat = String(r.pattern || '').trim();
          const own = String(r.owner || '').trim();
          if (!pat || !own) continue;
          out[pat] = { owner: own, ownerDisplayName: String(r.ownerDisplayName || own).trim() || own };
        }
        return Object.keys(out).length ? out : null;
      })(),
      capacity: (() => {
        // Inc 3, §6 — optional per-team capacity config; missing fields → defaults on read, never throw
        const roles = (capacityRoles || []).map((r)=>({ key: String(r.key||'').trim(), label: String(r.label||r.key||'').trim(), pct: Number(r.pct), kind: String(r.kind||'dev').trim().toLowerCase() })).filter((r)=>r.key && Number.isFinite(r.pct));
        const tshirt = (capacityTshirt || []).map((t)=>({ size: String(t.size||'').trim(), minWeeks: Number(t.minWeeks), maxWeeks: Number(t.maxWeeks) })).filter((t)=>t.size && Number.isFinite(t.minWeeks) && Number.isFinite(t.maxWeeks));
        const gates = (capacityGates || []).map((g)=>({ key: String(g.key||'').trim(), label: String(g.label||g.key||'').trim() })).filter((g)=>g.key);
        const fields = {};
        if (capacityFields.size.trim()) fields.size = capacityFields.size.trim();
        if (capacityFields.priority.trim()) fields.priority = capacityFields.priority.trim();
        if (capacityFields.workstream.trim()) fields.workstream = capacityFields.workstream.trim();
        if (capacityFields.qaEffort.trim()) fields.qaEffort = capacityFields.qaEffort.trim();
        const fy = Number(capacityFyStartMonth);
        const rp = Number(capacityReservePct);
        return {
          enabled: Boolean(capacityEnabled),
          fyStartMonth: Number.isFinite(fy) && fy>=1 && fy<=12 ? Math.round(fy) : 8,
          roles: roles.length ? roles : undefined,
          tshirt: tshirt.length ? tshirt : undefined,
          gates: gates.length ? gates : undefined,
          reservePct: Number.isFinite(rp) ? rp : 20,
          demandJql: String(capacityDemandJql||'').trim(),
          fields: Object.keys(fields).length ? fields : {},
          ktloJql: String(capacityKtloJql||'').trim(),
          ktloAvgEffortDays: Number.isFinite(Number(capacityKtloAvgEffortDays)) ? Number(capacityKtloAvgEffortDays) : 0,
          workstreams: dedupeTrim(capacityWorkstreams || []),
        };
      })(),
      boardId: Number.isInteger(boardIdNum) && boardIdNum > 0 ? boardIdNum : null,
      sprintCalendar: selection.sprintCalendar,
      baseFilter: baseFilter.trim() || previewJql,
      base_jql: baseFilter.trim() || previewJql,
      projectKey: isShared ? 'ENG' : customKey.trim().split(',')[0].toUpperCase(),
    };
    if (!editMode) payload.id = teamId;
    // Keep legacy fields for compat
    payload.projectKey = isShared ? 'ENG' : customKey.trim().split(',')[0].toUpperCase();
    try {
      await onSave(payload, editIdRef);
    } catch (err) {
      setSaveError(err.message || 'Failed to save team');
    } finally {
      setSaving(false);
    }
  };

  const editIdRef = editMode ? initialTeam.id : null;

  const copyPreview = async () => {
    try { await navigator.clipboard.writeText(previewJql); setCopyOk(true); setTimeout(() => setCopyOk(false), 2000); } catch (_) { /* ignore */ }
  };

  // Keep sprint calendar detection for board
  const runDetectForBoard = useCallback(async () => {
    const pk = isShared ? 'ENG' : customKey.trim().split(',')[0].trim().toUpperCase();
    if (!pk) return;
    const out = await loadProject(pk, name);
    if (!out?.board) return;
    setSelection(prev => ({
      ...prev,
      projectKey: pk,
      boardId: out.board.boardId != null ? String(out.board.boardId) : prev.boardId,
      sprintCalendar: out.board.sprintCalendar || prev.sprintCalendar,
      calendarError: out.board.calendarError || '',
      calendarManual: !out.board.sprintCalendar,
    }));
  }, [isShared, customKey, name, loadProject]);

  return (
    <div style={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
      <h2 style={{ fontSize: '20px', fontWeight: 600, margin: '0 0 16px' }}>{editMode ? `Edit ${initialTeam.name}` : 'Add team'}</h2>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
        <div style={{ flex: '2 1 240px', minWidth: '200px' }}>
          <label htmlFor="team-name" style={fieldLabel}>Team Name *</label>
          <input id="team-name" aria-required="true" aria-invalid={Boolean(nameError)} style={nameError ? inputError : input} value={name} onChange={e => handleName(e.target.value)} placeholder="NDB, DR" />
          {nameError && <div style={fieldError}>{nameError}</div>}
        </div>
        <div style={{ flex: '1 1 160px', minWidth: '140px' }}>
          <label htmlFor="team-code" style={fieldLabel}>Team code</label>
          <input id="team-code" aria-label="Team code" style={{ ...input, backgroundColor: editMode ? '#f3f4f6' : 'white' }} value={teamId} readOnly={editMode} onChange={e => { setIdTouched(true); setTeamId(slugifyTeamId(e.target.value)); }} />
          <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '4px' }}>{editMode ? 'Code cannot be changed after creation' : 'Auto-generated from name'}</div>
        </div>
      </div>

      <div style={{ marginBottom: '12px' }}>
        <label style={fieldLabel}>Project Type *</label>
        <div style={{ display: 'flex', gap: '16px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}><input type="radio" checked={isShared} onChange={() => setIsShared(true)} /> Shared Project</label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}><input type="radio" checked={!isShared} onChange={() => setIsShared(false)} /> Not Shared / Custom Project</label>
        </div>
      </div>

      {!isShared && (
        <div style={{ marginBottom: '12px' }}>
          <label htmlFor="custom-project" style={fieldLabel}>Custom Project Key * (comma-separated for multiple, e.g. ERA, NDBECO)</label>
          <input id="custom-project" aria-required="true" aria-invalid={Boolean(customError)} style={customError ? inputError : input} value={customKey} onChange={e => setCustomKey(e.target.value)} placeholder="ERA" />
          {customError && <div style={fieldError}>{customError}</div>}
        </div>
      )}

      <div style={{ marginBottom: '12px' }}>
        <label style={fieldLabel}>Components * (validated across ENG + FEAT/ONCALL/TH/SDL/TECHPUBS/SR/LEG/ACP/LBDR)</label>
        <ChipInput value={components} onChange={setComponents} placeholder="Type component and press Enter, or pick suggestion" suggestions={suggestedList} error={Boolean(compError)} />
        {compError ? <div style={fieldError}>{compError}</div> : <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Press Enter or comma to add. Paste comma-separated. Suggestions from Atlas. Component is mandatory for every team — no save without ≥1 component.</p>}
      </div>

      {components.length > 0 && (
        <div style={{ marginBottom: '12px', border: '1px dashed #a5b4fc', borderRadius: '6px', padding: '12px', background: '#eef2ff' }}>
          <label style={fieldLabel}>Primary Component (optional) — cascading select, two-level</label>
          <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>
            First dropdown = parent Component for FEAT project ({isShared ? 'shared team: same list as Components' : 'dedicated ERA: 39 ERA components'}).
            Second level = primary component values under parent. Leave empty for JQL <code>component in (...)</code> only; if picked, JQL adds <code>"primary component" in (...)</code> (validated live via <code>POST /api/admin/validate-field-values</code> and stored as <code>primaryComponents</code>).
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
            <div style={{ flex: '1 1 180px' }}>
              <label htmlFor="primary-parent" style={{ fontSize: '12px', fontWeight: 500 }}>Parent Component filter (Level 1)</label>
              <select id="primary-parent" value={primaryParentFilter} onChange={e => setPrimaryParentFilter(e.target.value)} style={input}>
                <option value="">All parents ({primarySuggestions.length})</option>
                {dedupeTrim(components).map(c => <option key={c} value={c}>{c} (FEAT)</option>)}
                {!isShared && dedupeTrim(String(customKey||'').split(/[,;]+/)).includes('ERA') && <option disabled>— ERA dedicated: 39 components —</option>}
              </select>
            </div>
            <div style={{ flex: '2 1 280px' }}>
              <label style={{ fontSize: '12px', fontWeight: 500 }}>Primary Component values (Level 2) — optional</label>
              <ChipInput value={primaryComponents} onChange={setPrimaryComponents} placeholder={primarySuggestions.length ? `Pick from ${primarySuggestions.length} options or type` : 'Type primary component'} suggestions={filteredPrimarySuggestions} />
            </div>
          </div>
          <p style={{ fontSize: '11px', color: '#6b7280', margin: 0 }}>
            For shared-project teams (e.g., NCN in ENG) same chosen Component list applies to both FEAT and ENG. For dedicated-project teams (ERA) show all ERA components (39). Stored as <code>primaryComponents: string[]</code> in <code>teamBoardConfig.json</code> alongside <code>components</code>.
          </p>
        </div>
      )}

      <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '12px', background: '#f9fafb' }}>
        <div style={{ fontSize: '13px', fontWeight: 600, marginBottom: '8px' }}>Leadership DLs — PM / Dev / QA (3) — auto-included in JQL</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div>
            <label htmlFor="pm-dl" style={fieldLabel}>PM DL *</label>
            <input id="pm-dl" style={input} value={pmDL} onChange={e => setPmDL(e.target.value)} placeholder="Team-PM-Org@nutanix.com" />
          </div>
          <div>
            <label htmlFor="dev-dl" style={fieldLabel}>Dev DL *</label>
            <input id="dev-dl" style={input} value={devDL} onChange={e => setDevDL(e.target.value)} placeholder="Team-Dev-Org@nutanix.com" />
          </div>
          <div>
            <label htmlFor="qa-dl" style={fieldLabel}>QA DL *</label>
            <input id="qa-dl" style={input} value={qaDL} onChange={e => setQaDL(e.target.value)} placeholder="Team-QA-Org@nutanix.com" />
          </div>
        </div>
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '8px 0 0' }}>Auto → <code>assignee in (membersOf("PM") OR membersOf("Dev") OR membersOf("QA"))</code> inner OR — no re-typing in Contacts. Also for email distribution.</p>
      </div>

      <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '12px' }}>
        <h3 style={{ fontSize: '14px', fontWeight: 600, margin: '0 0 8px' }}>Role / Function Contacts — affects JQL assignee</h3>
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Each row → <code>assignee in (membersOf("DL") OR handle)</code> unless Dotted (display only). Tick DL for distribution lists.</p>
        {CONTACT_ROWS.map(row => (
          <div key={row.key} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '6px' }}>
            <div style={{ flex: '1 1 220px', minWidth: '200px' }}>
              <label htmlFor={`contact-${row.key}`} style={{ fontSize: '12px', fontWeight: 500 }}>{row.label}</label>
              <ChipInput value={contactRows[row.key].entries} onChange={v => handleContactChange(row.key, v)} placeholder={`Add ${row.label} handles/DLs`} suggestions={[]} />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', flex: '0 0 100px' }}>
              <input id={`contact-${row.key}-dl`} type="checkbox" checked={contactRows[row.key].isDL} onChange={() => handleContactToggle(row.key, 'isDL')} /> DL
              <span style={{ color: '#6b7280' }} title={contactRows[row.key].isDL ? 'Will use membersOf("DL")' : 'Will use assignee in (handle)'}>{contactRows[row.key].isDL ? '→ membersOf' : '→ handle'}</span>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', flex: '0 0 80px' }} title="Skip this row in team JQL (escalation / display only)">
              <input id={`contact-${row.key}-dotted`} type="checkbox" checked={Boolean(contactRows[row.key].dotted)} onChange={() => handleContactToggle(row.key, 'dotted')} /> Dotted
            </label>
          </div>
        ))}
      </div>

      <LeadershipTree value={leadership} onChange={setLeadership} validateLeader={validateLeader} />

      {editMode && initialTeam?.id && (
        <ComponentCoverage
          coverage={coverage}
          loading={coverageLoading}
          error={coverageError}
          disabled={!components.length}
          onCheck={() => checkCoverage(initialTeam.id, components)}
        />
      )}

      {primaryValidation.invalid.length > 0 && (
        <div role="alert" style={{ marginBottom: '12px', padding: '8px 10px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '6px', color: '#92400e', fontSize: '12px' }}>
          Primary component check: <strong>{primaryValidation.invalid.join(', ')}</strong> not found in JIRA — omitted from <code>"primary component"</code> clause (still in <code>component</code>). {primaryValidation.checking ? 'Checking…' : ''}
        </div>
      )}
      {primaryValidation.checking && <div style={{ fontSize: '11px', color: '#6b7280', marginBottom: '8px' }}>Checking primary component options in JIRA…</div>}
      <div style={{ marginBottom: '12px', background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
          <div style={{ fontSize: '12px', fontWeight: 600 }}>Auto-generated Base JQL (preview)</div>
          <button type="button" onClick={copyPreview} style={button(copyOk ? '#15803d' : '#e5e7eb', copyOk ? 'white' : '#374151')}>{copyOk ? 'Copied!' : 'Copy'}</button>
        </div>
        <pre style={{ fontFamily: 'monospace', fontSize: '12px', background: 'white', padding: '8px', borderRadius: '4px', border: '1px solid #e5e7eb', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowX: 'auto', maxHeight: '240px', margin: 0 }}>{formatJql(previewJql)}</pre>
        <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '4px' }}>Saved as <code>base_jql</code> + <code>baseFilter</code> (compat). Rest of app reads it unchanged.{primaryValidation.invalid.length > 0 ? ` Filtered ${primaryValidation.invalid.length} invalid primary component value(s).` : ''}</div>
      </div>

      <div style={{ marginBottom: '12px' }}>
        <label htmlFor="team-base-filter" style={fieldLabel}>Base Filter (editable override)</label>
        <textarea id="team-base-filter" rows={3} aria-label="Base Filter" style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={baseFilter} onChange={e => { setBaseFilter(e.target.value); setBaseFilterTouched(true); }} placeholder='project in (ENG,FEAT...) AND (component in (...))' />
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Defaults to preview. Edit only to override. <button type="button" onClick={() => { setBaseFilter(previewJql); setBaseFilterTouched(false); }} style={{ padding: 0, border: 'none', background: 'none', color: '#2563eb', cursor: 'pointer', fontSize: '11px' }}>Reset to preview</button></p>
      </div>

      <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '12px' }}>
        <label style={fieldLabel}>Sprint Board — for full team</label>
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>One board number + sprint duration + base date (S1 start) applies to whole team.</p>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <input aria-label="Sprint board ID" style={{ ...input, flex: '1 1 120px' }} value={selection.boardId} onChange={e => setSelection(p => ({ ...p, boardId: e.target.value.replace(/[^0-9]/g, '') }))} placeholder="Board #" inputMode="numeric" />
          <input aria-label="Sprint duration days" type="number" min="1" max="90" style={{ ...input, flex: '0 0 110px' }} value={selection.sprintCalendar?.sprintDays || ''} onChange={e => setSelection(p => ({ ...p, sprintCalendar: p.sprintCalendar ? { ...p.sprintCalendar, sprintDays: Number(e.target.value) || 21 } : { s1StartIso: new Date().toISOString().slice(0,10), sprintDays: Number(e.target.value) || 21 } }))} placeholder="21 days" />
          <input aria-label="Base date S1 start" type="date" style={{ ...input, flex: '0 0 150px' }} value={selection.sprintCalendar?.s1StartIso || ''} onChange={e => setSelection(p => ({ ...p, sprintCalendar: { s1StartIso: e.target.value, sprintDays: p.sprintCalendar?.sprintDays || 21 } }))} />
          <button type="button" onClick={async () => {
            const id = selection.boardId;
            if (!id) return;
            const out = await loadBoardCalendar(id);
            setSelection(p => ({ ...p, sprintCalendar: out?.sprintCalendar || null, calendarError: out?.calendarError || '', calendarManual: !out?.sprintCalendar }));
          }} disabled={!selection.boardId || calendarLoading} style={button(!selection.boardId || calendarLoading ? '#9ca3af' : '#0ea5e9')}>{calendarLoading ? 'Loading…' : 'Load Calendar'}</button>
          <button type="button" onClick={runDetectForBoard} disabled={detecting} style={button(detecting ? '#9ca3af' : '#2563eb')}>{detecting ? 'Detecting…' : 'Auto-detect from project'}</button>
        </div>
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Enter board number from Jira Agility board URL, or auto-detect from project key.</p>
        {detectError && <div role="alert" style={{ color: '#dc2626', fontSize: '13px', marginTop: '6px' }}>{detectError}</div>}
        {selection.calendarError && <div role="alert" style={{ color: '#b45309', fontSize: '12px', marginTop: '6px' }}>{selection.calendarError}</div>}
        {selection.sprintCalendar && <div style={{ fontSize: '12px', color: '#065f46', marginTop: '6px', background: '#ecfdf5', padding: '6px 8px', borderRadius: '4px' }}>S1 {selection.sprintCalendar.s1StartIso} · {selection.sprintCalendar.sprintDays} days</div>}
        {!selection.sprintCalendar && selection.calendarManual && <div style={{ fontSize: '12px', color: '#92400e', marginTop: '6px' }}>Could not detect calendar — fill manually below or check board ID.</div>}
        {sprintCalendarError && <div style={fieldError}>{sprintCalendarError}</div>}
        {editMode && <div style={{ fontSize: '12px', color: '#374151', marginTop: '6px' }}>Current: {summary(initialTeam)}</div>}
      </div>

      {/* Capacity Planning — §6, Inc 3: optional per-team, loader defaults for missing */}
      <div style={{ marginBottom: '12px', border: capacityEnabled ? '1px solid #a5b4fc' : '1px solid #e5e7eb', borderRadius: '6px', padding: '12px', background: capacityEnabled ? '#eef2ff' : '#f9fafb' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <button type="button" onClick={() => setCapacityAdvancedOpen((v) => !v)} aria-expanded={capacityAdvancedOpen} style={{ ...button(capacityEnabled ? '#6366f1' : '#e0e7ff', capacityEnabled ? 'white' : '#3730a3'), fontWeight: 600 }}>{capacityAdvancedOpen ? '▾ Capacity Planning' : '▸ Capacity Planning'} {capacityEnabled ? '· enabled' : '· off'}</button>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600 }}><input type="checkbox" checked={capacityEnabled} onChange={(e)=>setCapacityEnabled(e.target.checked)} /> Enable for this team</label>
        </div>
        {capacityAdvancedOpen && (
          <div style={{ marginTop: '12px' }}>
            <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 10px' }}>Per-team FY-half planning config (§6). Missing fields → defaults on read, never throw. Gate labels EC/CG/CC/PG configurable; dates per release live in Capacity page (RM + EM). Saved as <code>teams[].capacity</code> in <code>teamBoardConfig.json</code>.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '12px' }}>
              <div>
                <label htmlFor="capacity-fy" style={fieldLabel}>FY start month (1–12) *</label>
                <input id="capacity-fy" type="number" min={1} max={12} style={input} value={capacityFyStartMonth} onChange={(e)=>setCapacityFyStartMonth(Number(e.target.value))} />
                <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>8 = Aug → H1 Aug-Jan, H2 Feb-Jul (default).</p>
              </div>
              <div>
                <label htmlFor="capacity-reserve" style={fieldLabel}>Reserve % for KTLO (0–100)</label>
                <input id="capacity-reserve" type="number" min={0} max={100} style={input} value={capacityReservePct} onChange={(e)=>setCapacityReservePct(Number(e.target.value))} />
                <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Default 20. History hint read-only in page (Inc 7).</p>
              </div>
            </div>
            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Roles — {"{key,label,pct,kind: dev|qa|lead}"} (teamBoardConfig.capacity.roles)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>pct 0.8 = 80% focus. Default SWE .8 dev, TL .4 dev, QA .8 qa. Used for devBW/qaBW.</p>
              {capacityRoles.map((r, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                  <input aria-label={`Role ${idx} key`} style={{ ...input, flex: '0 0 80px' }} value={r.key} onChange={(e)=>setCapacityRoles((prev)=>prev.map((x,i)=>i===idx?{...x, key:e.target.value.toUpperCase()}:x))} placeholder="SWE" />
                  <input aria-label={`Role ${idx} label`} style={{ ...input, flex: '1 1 100px' }} value={r.label} onChange={(e)=>setCapacityRoles((prev)=>prev.map((x,i)=>i===idx?{...x, label:e.target.value}:x))} placeholder="SWE" />
                  <input aria-label={`Role ${idx} pct`} type="number" step="0.1" min={0} max={1} style={{ ...input, flex: '0 0 80px' }} value={r.pct} onChange={(e)=>setCapacityRoles((prev)=>prev.map((x,i)=>i===idx?{...x, pct:Number(e.target.value)}:x))} placeholder="0.8" />
                  <select aria-label={`Role ${idx} kind`} value={r.kind} onChange={(e)=>setCapacityRoles((prev)=>prev.map((x,i)=>i===idx?{...x, kind:e.target.value}:x))} style={{ ...input, flex: '0 0 90px' }}><option value="dev">dev</option><option value="qa">qa</option><option value="lead">lead</option></select>
                  <button type="button" onClick={()=>setCapacityRoles((prev)=>prev.filter((_,i)=>i!==idx))} style={button('#fee2e2','#991b1b')} aria-label={`Remove role ${r.key}`}>×</button>
                </div>
              ))}
              <button type="button" onClick={()=>setCapacityRoles((prev)=>[...prev, { key:'', label:'', pct:0.8, kind:'dev' }])} style={button('#e0e7ff','#3730a3')}>+ Add role</button>
            </div>
            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>T-shirt → weeks (teamBoardConfig.capacity.tshirt)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Default XS 0-1 S 1-3 M 3-5 L 5-8 XL 8-13 XXL 13-26 XXXL 26-52. Mid ×5 ×(1+buffer) = effortDays.</p>
              {capacityTshirt.map((t, idx)=>(
                <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                  <input aria-label={`Tshirt ${idx} size`} style={{ ...input, flex: '0 0 80px' }} value={t.size} onChange={(e)=>setCapacityTshirt((prev)=>prev.map((x,i)=>i===idx?{...x, size:e.target.value.toUpperCase()}:x))} placeholder="M" />
                  <input aria-label={`Tshirt ${idx} minWeeks`} type="number" step="1" style={{ ...input, flex: '0 0 90px' }} value={t.minWeeks} onChange={(e)=>setCapacityTshirt((prev)=>prev.map((x,i)=>i===idx?{...x, minWeeks:Number(e.target.value)}:x))} placeholder="3" />
                  <input aria-label={`Tshirt ${idx} maxWeeks`} type="number" step="1" style={{ ...input, flex: '0 0 90px' }} value={t.maxWeeks} onChange={(e)=>setCapacityTshirt((prev)=>prev.map((x,i)=>i===idx?{...x, maxWeeks:Number(e.target.value)}:x))} placeholder="5" />
                  <button type="button" onClick={()=>setCapacityTshirt((prev)=>prev.filter((_,i)=>i!==idx))} style={button('#fee2e2','#991b1b')} aria-label={`Remove tshirt ${t.size}`}>×</button>
                </div>
              ))}
              <button type="button" onClick={()=>setCapacityTshirt((prev)=>[...prev, { size:'', minWeeks:0, maxWeeks:1 }])} style={button('#e0e7ff','#3730a3')}>+ Add size</button>
            </div>
            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Gates — ordered {'[{"key":"allocationStart",label:"EC"}, …]'}</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Labels configurable (EC=estimate commit, CG=commit gate, CC=code complete, PG=promotion/ship). Dates per release in Capacity page.</p>
              {capacityGates.map((g, idx)=>(
                <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                  <input aria-label={`Gate ${idx} key`} style={{ ...input, flex: '1 1 140px' }} value={g.key} onChange={(e)=>setCapacityGates((prev)=>prev.map((x,i)=>i===idx?{...x, key:e.target.value}:x))} placeholder="allocationStart" />
                  <input aria-label={`Gate ${idx} label`} style={{ ...input, flex: '0 0 100px' }} value={g.label} onChange={(e)=>setCapacityGates((prev)=>prev.map((x,i)=>i===idx?{...x, label:e.target.value}:x))} placeholder="EC" />
                  <button type="button" onClick={()=>setCapacityGates((prev)=>prev.filter((_,i)=>i!==idx))} style={button('#fee2e2','#991b1b')}>×</button>
                </div>
              ))}
              <button type="button" onClick={()=>setCapacityGates((prev)=>[...prev, { key:'', label:'' }])} style={button('#e0e7ff','#3730a3')}>+ Add gate</button>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="capacity-demand" style={fieldLabel}>Demand JQL (optional) — teamBoardConfig.capacity.demandJql</label>
              <textarea id="capacity-demand" rows={2} style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={capacityDemandJql} onChange={(e)=>setCapacityDemandJql(e.target.value)} placeholder='project = ENG AND fixVersion = "Release A"' />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Empty = manual only (Inc 5 sync uses this).</p>
            </div>
            <div style={{ marginBottom: '12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
              <div><label htmlFor="capacity-field-size" style={{ fontSize: '12px', fontWeight: 500 }}>Jira field — size</label><input id="capacity-field-size" style={input} value={capacityFields.size} onChange={(e)=>setCapacityFields((p)=>({ ...p, size:e.target.value }))} placeholder="customfield_…" /></div>
              <div><label htmlFor="capacity-field-priority" style={{ fontSize: '12px', fontWeight: 500 }}>Jira field — priority</label><input id="capacity-field-priority" style={input} value={capacityFields.priority} onChange={(e)=>setCapacityFields((p)=>({ ...p, priority:e.target.value }))} placeholder="priority" /></div>
              <div><label htmlFor="capacity-field-workstream" style={{ fontSize: '12px', fontWeight: 500 }}>Jira field — workstream</label><input id="capacity-field-workstream" style={input} value={capacityFields.workstream} onChange={(e)=>setCapacityFields((p)=>({ ...p, workstream:e.target.value }))} placeholder="customfield_…" /></div>
              <div><label htmlFor="capacity-field-qa" style={{ fontSize: '12px', fontWeight: 500 }}>Jira field — QA effort</label><input id="capacity-field-qa" style={input} value={capacityFields.qaEffort} onChange={(e)=>setCapacityFields((p)=>({ ...p, qaEffort:e.target.value }))} placeholder="customfield_…" /></div>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="capacity-ktlo" style={fieldLabel}>KTLO JQL (optional) — teamBoardConfig.capacity.ktloJql</label>
              <textarea id="capacity-ktlo" rows={2} style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={capacityKtloJql} onChange={(e)=>setCapacityKtloJql(e.target.value)} placeholder='labels = ktlo AND fixVersion = "Release A"' />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Used for suggested reserve % hint (Inc 7, read-only).</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="capacity-ktlo-avg" style={fieldLabel}>KTLO avg effort days (optional) — teamBoardConfig.capacity.ktloAvgEffortDays</label>
              <input id="capacity-ktlo-avg" type="number" min={0} step={0.5} style={input} value={capacityKtloAvgEffortDays} onChange={(e)=>setCapacityKtloAvgEffortDays(Number(e.target.value))} placeholder="0 (= show count only)" />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>If &gt;0: suggestedReservePct = count × avg / halfCap ×100. If 0 → show count only, no %.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label style={fieldLabel}>Workstreams (optional) — teamBoardConfig.capacity.workstreams</label>
              <ChipInput value={capacityWorkstreams} onChange={setCapacityWorkstreams} placeholder="Add workstream and press Enter" suggestions={[]} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Filters in Backlog/Timeline. Empty = no filter.</p>
            </div>
          </div>
        )}
      </div>
      <div style={{ marginBottom: '12px', border: '1px solid #dbeafe', borderRadius: '6px', padding: '12px', background: '#f0f9ff' }}>
        <button type="button" onClick={() => setAdvancedOpen((v) => !v)} aria-expanded={advancedOpen} style={{ ...button('#e0e7ff', '#3730a3'), fontWeight: 600 }}>{advancedOpen ? '▾ Advanced — Release, Gap & Components' : '▸ Advanced — Release, Gap & Components'}</button>
        {advancedOpen && (
          <div style={{ marginTop: '12px' }}>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="release-primary" style={fieldLabel}>Release Primary Project *</label>
              <input id="release-primary" aria-required="true" aria-invalid={Boolean(releasePrimaryError)} style={releasePrimaryError ? inputError : input} value={releasePrimary} onChange={(e) => setReleasePrimary(e.target.value.toUpperCase())} placeholder="ERA" />
              {releasePrimaryError && <div style={fieldError}>{releasePrimaryError}</div>}
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Primary JIRA project for fixVersion/release cascade (e.g. ERA, ENG, NCN). Saved as teams[].releaseProjects.primary.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label style={fieldLabel}>Companion Release Projects</label>
              <ChipInput value={releaseCompanions} onChange={setReleaseCompanions} placeholder="Add companion project and press Enter (e.g. FEAT)" suggestions={[]} error={Boolean(releaseCompanionsError)} />
              {releaseCompanionsError && <div style={fieldError}>{releaseCompanionsError}</div>}
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Additional projects for version cascade (NDB: FEAT, SDL, LBDR, TECHPUBS, LEG, SR). Saved as teams[].releaseProjects.companions.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label style={fieldLabel}>Gap Project Prefixes</label>
              <ChipInput value={gapPrefixes} onChange={setGapPrefixes} placeholder="Add gap prefix and press Enter (e.g. NDB)" suggestions={[]} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Prefixes that indicate NDB-family linked fixes for OnCall gap taxonomy (NDB: NDB, NDB-, ERA; others: empty). Saved as teams[].gapProjectPrefixes.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label style={fieldLabel}>Suggested Components (autocomplete)</label>
              <ChipInput value={suggestedComponents} onChange={setSuggestedComponents} placeholder="Add suggested component and press Enter (e.g. NDB-API-Infra)" suggestions={suggestedList} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Per-product autocomplete list replacing DEFAULT_KNOWN_COMPONENTS (NDB: 23). Served via ProductService.getSuggestedComponents; empty allowed for new product. Saved as teams[].suggestedComponents.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label style={fieldLabel}>Dedicated Components (private project inventory)</label>
              <ChipInput value={dedicatedComponents} onChange={setDedicatedComponents} placeholder="Add dedicated component and press Enter (e.g. NDB-CP-Availability)" suggestions={dedicatedList} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Private-project component inventory replacing DEFAULT_ERA_DEDICATED_COMPONENTS (NDB: 40 for ERA). Served via ProductService.getDedicatedComponents; empty for shared-project teams. Saved as teams[].dedicatedComponents.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label style={fieldLabel}>Home Projects</label>
              <ChipInput value={homeProjects} onChange={setHomeProjects} placeholder="Add home project and press Enter (e.g. ERA)" suggestions={[]} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>JIRA projects considered home for dependency view (NDB: NDB, ERA, FEAT). Served via ProductService.getHomeProjects; used by isHomeIssue/isHomeProject. Saved as teams[].homeProjects.</p>
            </div>
            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Companion Disciplines (retro readiness)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Non-engineering projects for retro PG/GA gates (NDB: TECHPUBS, SDL, LEG, SR, NDBQUAL). Each needs projectKey, label, hardGate GA/PG. Saved as teams[].companionDisciplines.</p>
              {companionDisciplines.map((d, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                  <input aria-label={`Discipline ${idx} projectKey`} style={{ ...input, flex: '0 0 110px' }} value={d.projectKey} onChange={(e) => setCompanionDisciplines((prev) => prev.map((x, i) => i === idx ? { ...x, projectKey: e.target.value.toUpperCase() } : x))} placeholder="TECHPUBS" />
                  <input aria-label={`Discipline ${idx} label`} style={{ ...input, flex: '1 1 160px' }} value={d.label} onChange={(e) => setCompanionDisciplines((prev) => prev.map((x, i) => i === idx ? { ...x, label: e.target.value } : x))} placeholder="TechPubs / Docs" />
                  <select aria-label={`Discipline ${idx} hardGate`} value={d.hardGate} onChange={(e) => setCompanionDisciplines((prev) => prev.map((x, i) => i === idx ? { ...x, hardGate: e.target.value } : x))} style={{ ...input, flex: '0 0 80px' }}>
                    <option value="GA">GA</option>
                    <option value="PG">PG</option>
                  </select>
                  <button type="button" onClick={() => setCompanionDisciplines((prev) => prev.filter((_, i) => i !== idx))} style={button('#fee2e2', '#991b1b')} aria-label={`Remove discipline ${d.projectKey}`}>×</button>
                </div>
              ))}
              <button type="button" onClick={() => setCompanionDisciplines((prev) => [...prev, { projectKey: '', label: '', hardGate: 'GA' }])} style={button('#e0e7ff', '#3730a3')}>+ Add discipline</button>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label style={fieldLabel}>Companion Component Projects</label>
              <ChipInput value={companionComponentProjects} onChange={setCompanionComponentProjects} placeholder="Add companion project and press Enter (e.g. ENG)" suggestions={[]} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Projects for component coverage check (NDB: ENG, ONCALL, TH, SDL, TECHPUBS, SR, LEG, ACP, LBDR, PAT). Used by componentCoverage. Saved as teams[].companionComponentProjects.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="feature-project-key" style={fieldLabel}>Feature Project Key</label>
              <input id="feature-project-key" aria-invalid={Boolean(featureProjectKeyError)} style={featureProjectKeyError ? inputError : input} value={featureProjectKey} onChange={(e) => setFeatureProjectKey(e.target.value.toUpperCase())} placeholder="FEAT" />
              {featureProjectKeyError && <div style={fieldError}>{featureProjectKeyError}</div>}
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Dedicated feature tracking project (NDB: FEAT). Used by JQL autocomplete and feature linkage. Saved as teams[].featureProjectKey.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="label-prefix" style={fieldLabel}>Label Prefix</label>
              <input id="label-prefix" aria-invalid={Boolean(labelPrefixError)} style={labelPrefixError ? inputError : input} value={labelPrefix} onChange={(e) => setLabelPrefix(e.target.value)} placeholder="ndb-ew-issue" />
              {labelPrefixError && <div style={fieldError}>{labelPrefixError}</div>}
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Prefix for early-warning / POR labels (NDB: ndb-ew-issue, ndb-por). Used by label discovery. Saved as teams[].labelPrefix.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="release-prefix" style={fieldLabel}>Release Prefix</label>
              <input id="release-prefix" aria-invalid={Boolean(releasePrefixError)} style={releasePrefixError ? inputError : input} value={releasePrefix} onChange={(e) => setReleasePrefix(e.target.value)} placeholder="NDB-" />
              {releasePrefixError && <div style={fieldError}>{releasePrefixError}</div>}
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Prefix for release version strings (NDB: NDB-, AOS uses &quot;AOS &quot;). Used by version regex. Saved as teams[].releasePrefix.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="confluence-space" style={fieldLabel}>Confluence Space Key</label>
              <input id="confluence-space" aria-invalid={Boolean(confluenceSpaceKeyError)} style={confluenceSpaceKeyError ? inputError : input} value={confluenceSpaceKey} onChange={(e) => setConfluenceSpaceKey(e.target.value.toUpperCase())} placeholder="NDB" />
              {confluenceSpaceKeyError && <div style={fieldError}>{confluenceSpaceKeyError}</div>}
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Confluence space for release docs (NDB: NDB, ENG: ENG). Used by publish. Saved as teams[].confluenceSpaceKey.</p>
            </div>
            <div style={{ marginBottom: '12px', border: '1px solid #e0e7ff', borderRadius: '6px', padding: '10px', background: '#f5f3ff' }}>
              <label style={fieldLabel}>TCMS (per-product) — Base URL + Project Segment</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>When both are set, Release TCMS enrichment is enabled for this product. When cleared, TCMS tables/links hide (server returns null). Saved as teams[].tcms {`{ baseUrl, projectSegment }`}.</p>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ flex: '2 1 240px' }}>
                  <label htmlFor="tcms-base-url" style={{ fontSize: '12px', fontWeight: 500 }}>TCMS Base URL</label>
                  <input id="tcms-base-url" aria-invalid={Boolean(tcmsBaseUrlError)} style={tcmsBaseUrlError ? inputError : input} value={tcmsBaseUrl} onChange={(e) => setTcmsBaseUrl(e.target.value.trim())} placeholder="https://tcms.eng.nutanix.com" />
                  {tcmsBaseUrlError && <div style={fieldError}>{tcmsBaseUrlError}</div>}
                </div>
                <div style={{ flex: '1 1 160px' }}>
                  <label htmlFor="tcms-segment" style={{ fontSize: '12px', fontWeight: 500 }}>Project Segment</label>
                  <input id="tcms-segment" aria-invalid={Boolean(tcmsProjectSegmentError)} style={tcmsProjectSegmentError ? inputError : input} value={tcmsProjectSegment} onChange={(e) => setTcmsProjectSegment(e.target.value.trim())} placeholder="NDB" />
                  {tcmsProjectSegmentError && <div style={fieldError}>{tcmsProjectSegmentError}</div>}
                </div>
              </div>
              {tcmsError && <div style={fieldError}>{tcmsError}</div>}
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Both required when set. Leave both empty to disable TCMS for this product.</p>
            </div>
            <div style={{ marginBottom: '12px', border: '1px solid #c7d2fe', borderRadius: '6px', padding: '10px', background: '#eef2ff' }}>
              <label style={fieldLabel}>Access — Email Senders & AI Users (SEC-1 default-deny)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Empty → only admins can send / use AI for this team. Add usernames to grant. Seed from releaseVersionsEmailSenders on migration. Saved as teams[].emailSenders / aiUsers.</p>
              <div style={{ marginBottom: '8px' }}>
                <label style={{ fontSize: '12px', fontWeight: 500 }}>Email Senders (can send release/SOS/generic/scheduled)</label>
                <ChipInput value={emailSenders} onChange={setEmailSenders} placeholder="Add sender username and press Enter (e.g. namratha.singh)" suggestions={[]} />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 500 }}>AI Users (can use crystal-ball / AI briefings)</label>
                <ChipInput value={aiUsers} onChange={setAiUsers} placeholder="Add AI user and press Enter" suggestions={[]} />
              </div>
            </div>
            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Component Ownership (pattern → owner)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Regex or exact component → owner handle (NDB owns via ERA project mappings). Saved as teams[].componentOwnership.</p>
              {componentOwnership.map((r, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                  <input aria-label={`Ownership ${idx} pattern`} style={{ ...input, flex: '1 1 160px' }} value={r.pattern} onChange={(e) => setComponentOwnership((prev) => prev.map((x, i) => i === idx ? { ...x, pattern: e.target.value } : x))} placeholder="NDB-.* or exact name" />
                  <input aria-label={`Ownership ${idx} owner`} style={{ ...input, flex: '0 0 140px' }} value={r.owner} onChange={(e) => setComponentOwnership((prev) => prev.map((x, i) => i === idx ? { ...x, owner: e.target.value } : x))} placeholder="owner.handle" />
                  <button type="button" onClick={() => setComponentOwnership((prev) => prev.filter((_, i) => i !== idx))} style={button('#fee2e2', '#991b1b')} aria-label={`Remove ownership ${r.pattern}`}>×</button>
                </div>
              ))}
              <button type="button" onClick={() => setComponentOwnership((prev) => [...prev, { pattern: '', owner: '', ownerDisplayName: '' }])} style={button('#e0e7ff', '#3730a3')}>+ Add ownership</button>
            </div>
          </div>
        )}
      </div>

      {saveError && <div role="alert" style={{ color: '#dc2626', fontSize: '14px', marginTop: '8px', background: '#fef2f2', border: '1px solid #fca5a5', padding: '8px', borderRadius: '4px' }}>{saveError}</div>}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
        <button type="button" onClick={onCancel} style={button('#f3f4f6', '#374151')}>Cancel</button>
        <button type="button" onClick={handleSave} disabled={!canSave || saving} style={{ ...button((!canSave || saving) ? '#9ca3af' : '#15803d'), opacity: (!canSave || saving) ? 0.9 : 1 }} title={!canSave && triedSave ? 'Fix highlighted fields' : ''}>{saving ? 'Saving…' : editMode ? 'Save changes' : 'Create team'}</button>
      </div>
    </div>
  );
}
