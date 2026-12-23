import React, { useState, useCallback, useMemo } from 'react';
import { useTeamDetect } from '../../hooks/useTeamDetect';
import { useComponentCoverage } from '../../hooks/useComponentCoverage';
import LeadershipTree from './LeadershipTree';
import ComponentCoverage from './ComponentCoverage';
import { useTeamAdmin } from '../../hooks/useTeamAdmin';
import {
  STANDARD_RELEASE_COMPANIONS,
  STANDARD_COMPANION_DISCIPLINES,
  STANDARD_COMPANION_COMPONENT_PROJECTS,
  STANDARD_GAP_PREFIXES,
} from '../../config/deliveryDefaults';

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
const readOnlyChip = { ...chipStyle, background: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db' };

// CONTACT_ROWS — deprecated legacy contacts for backward compat. Hidden behind Advanced;
// NOT included in buildPreview / contacts payload unless user explicitly opens Advanced.
// Default new payload: contacts: {} and leadership drives JQL.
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
  const m = jql.match(/component\s+in\s*\(([^)]+)\)/i);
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
function parsePrimaryComponentsFromJql(jql) {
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

// Leadership → DLs flattening: collects orgGroup from root + all children (directs + dotted once)
// Single table drives JQL; CONTACT_ROWS no longer in preview.
export function flattenLeadershipToDLs(leadership) {
  if (!leadership || !leadership.root) return [];
  const out = [];
  const visit = (node) => {
    if (!node) return;
    if (node.orgGroup && String(node.orgGroup).trim()) out.push(String(node.orgGroup).trim());
    const children = Array.isArray(node.children) ? node.children : [];
    for (const c of children) visit(c);
  };
  visit(leadership.root);
  return dedupeTrim(out);
}

// Companions helpers: standard inherited + additional only
function stripStandard(list, standard) {
  const stdLower = new Set((standard || []).map(s => String(s).toLowerCase()));
  return dedupeTrim(list).filter(v => !stdLower.has(String(v).toLowerCase()));
}
function extraBeyondStandard(current, standard) {
  return stripStandard(current || [], standard);
}
function disciplineKeys(list) { return (list || []).map(d => String(d.projectKey || d.key || '').trim().toUpperCase()).filter(Boolean); }
function stripStandardDisciplines(current, standard) {
  const stdKeys = new Set(disciplineKeys(standard).map(k => k.toLowerCase()));
  return (current || []).filter(d => {
    const pk = String(d.projectKey || d.key || '').trim().toUpperCase();
    return pk && !stdKeys.has(pk.toLowerCase());
  });
}

// Sub-teams helpers
function newSubTeamId() { return `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`; }
function normalizeSubTeams(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map(r => ({
    id: String(r.id || newSubTeamId()),
    name: String(r.name || '').trim(),
    lead: String(r.lead || r.leadHandle || '').trim(),
    counts: {
      SWE: Number.isFinite(Number(r.counts?.SWE ?? r.SWE)) ? Number(r.counts?.SWE ?? r.SWE) : 0,
      TL: Number.isFinite(Number(r.counts?.TL ?? r.TL)) ? Number(r.counts?.TL ?? r.TL) : 0,
      QA: Number.isFinite(Number(r.counts?.QA ?? r.QA)) ? Number(r.counts?.QA ?? r.QA) : 0,
    },
  })).filter(r => r.name || r.lead || r.counts.SWE || r.counts.TL || r.counts.QA);
}
function halfCapacityPreview(subTeams) {
  const sums = { SWE: 0, TL: 0, QA: 0 };
  for (const st of subTeams || []) {
    sums.SWE += Number(st.counts?.SWE) || 0;
    sums.TL += Number(st.counts?.TL) || 0;
    sums.QA += Number(st.counts?.QA) || 0;
  }
  return sums;
}

// TeamForm.js:buildPreview — now leadership-driven. Accepts leadership object and flattens orgGroup DLs.
// Backward compat: if contactRows/leaderDLs supplied (legacy tests), merge them for equivalence; default new path uses leadership only.
export function buildPreview({ isShared, customKey, components, primaryComponents, leadership, contactRows, leaderDLs, validPrimaryComponents }) {
  const comps = dedupeTrim((components || []).filter(Boolean));
  if (comps.length === 0) return '(add at least one component to preview)';
  const shared = 'ENG, FEAT, ONCALL, TH, SDL, TECHPUBS, SR, LEG, ACP, LBDR';
  const innerParts = [];
  innerParts.push(`component in (${comps.map(c => /\s/.test(c) || c.includes('"') ? `"${esc(c)}"` : c).join(', ')})`);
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
  // Primary source: leadership tree orgGroups
  if (leadership) {
    dl.push(...flattenLeadershipToDLs(leadership));
  }
  // Backward compat for fixture parity: merge legacy leaderDLs + contactRows DLs if supplied
  const legacyDLs = dedupeTrim(leaderDLs || []).map(v => String(v).trim()).filter(Boolean);
  dl.push(...legacyDLs);
  if (contactRows && typeof contactRows === 'object') {
    for (const r of Object.values(contactRows)) {
      if (!r || !r.entries || r.dotted) continue;
      if (r.isDL) dl.push(...dedupeTrim(r.entries));
    }
  }
  const handles = [];
  if (contactRows && typeof contactRows === 'object') {
    for (const r of Object.values(contactRows)) {
      if (!r || !r.entries || r.dotted) continue;
      if (!r.isDL) handles.push(...dedupeTrim(r.entries));
    }
  }
  const dlParts = dedupeTrim(dl).map(v => `membersOf("${esc(v)}")`);
  const handleParts = dedupeTrim(handles);
  const assignee = [...dlParts, ...handleParts];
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
  const [releasePrimary, setReleasePrimary] = useState(() => String(initialTeam?.releaseProjects?.primary || '').trim().toUpperCase());
  const [releaseCompanionsExtra, setReleaseCompanionsExtra] = useState(() => {
    const cur = (initialTeam?.releaseProjects?.companions || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean);
    return extraBeyondStandard(cur, STANDARD_RELEASE_COMPANIONS);
  });
  const [gapPrefixesExtra, setGapPrefixesExtra] = useState(() => {
    const cur = (initialTeam?.gapProjectPrefixes || []).map((v) => String(v).trim()).filter(Boolean);
    return extraBeyondStandard(cur, STANDARD_GAP_PREFIXES);
  });
  const [suggestedComponents, setSuggestedComponents] = useState(() => (initialTeam?.suggestedComponents || []).map((v) => String(v).trim()).filter(Boolean));
  const [dedicatedComponents, setDedicatedComponents] = useState(() => (initialTeam?.dedicatedComponents || []).map((v) => String(v).trim()).filter(Boolean));
  const [homeProjects, setHomeProjects] = useState(() => (initialTeam?.homeProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
  const [companionDisciplinesExtra, setCompanionDisciplinesExtra] = useState(() => {
    const cur = (initialTeam?.companionDisciplines || []).map((d) => ({ projectKey: String(d.projectKey || d.key || '').trim().toUpperCase(), label: String(d.label || '').trim(), hardGate: String(d.hardGate || 'GA').trim().toUpperCase() })).filter((d) => d.projectKey);
    return stripStandardDisciplines(cur, STANDARD_COMPANION_DISCIPLINES);
  });
  const [companionComponentProjectsExtra, setCompanionComponentProjectsExtra] = useState(() => {
    const cur = (initialTeam?.companionComponentProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean);
    return extraBeyondStandard(cur, STANDARD_COMPANION_COMPONENT_PROJECTS);
  });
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
  const [capacityEnabled, setCapacityEnabled] = useState(() => Boolean(initialTeam?.capacity?.enabled));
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
  const [subTeams, setSubTeams] = useState(() => normalizeSubTeams(initialTeam?.subTeams || initialTeam?.sub_teams || []));
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [contactsLegacyOpen, setContactsLegacyOpen] = useState(false);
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

  const primarySuggestions = useMemo(() => {
    const customKeys = dedupeTrim(String(customKey || '').split(/[,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean));
    const isDedicatedERA = !isShared && customKeys.includes('ERA');
    if (isDedicatedERA) return dedicatedList;
    return dedupeTrim(components);
  }, [components, customKey, isShared, dedicatedList]);

  const filteredPrimarySuggestions = useMemo(() => {
    if (!primaryParentFilter) return primarySuggestions;
    const token = primaryParentFilter.toLowerCase();
    return primarySuggestions.filter(s => s.toLowerCase().includes(token));
  }, [primarySuggestions, primaryParentFilter]);

  // Preview uses leadership-driven DLs; contactRows only for backward-compat fixture parity
  const leadershipDLs = useMemo(() => flattenLeadershipToDLs(leadership), [leadership]);
  const previewJql = buildPreview({ isShared, customKey, components, primaryComponents, leadership, validPrimaryComponents });
  // For fixture equivalence check, also compute legacy-included preview (used only in comment/verification, not save)
  // const _legacyParityPreview = buildPreview({ isShared, customKey, components, primaryComponents, leadership, contactRows, leaderDLs: [], validPrimaryComponents });

  const [baseFilterTouched, setBaseFilterTouched] = useState(false);
  React.useEffect(() => { if (!baseFilterTouched) setBaseFilter(previewJql); }, [previewJql]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    setComponents(initialComponentsFor(initialTeam));
    setPrimaryComponents(initialPrimaryComponentsFor(initialTeam));
    setPrimaryParentFilter('');
    setReleasePrimary(String(initialTeam?.releaseProjects?.primary || '').trim().toUpperCase());
    const curCompanions = (initialTeam?.releaseProjects?.companions || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean);
    setReleaseCompanionsExtra(extraBeyondStandard(curCompanions, STANDARD_RELEASE_COMPANIONS));
    const curGap = (initialTeam?.gapProjectPrefixes || []).map((v) => String(v).trim()).filter(Boolean);
    setGapPrefixesExtra(extraBeyondStandard(curGap, STANDARD_GAP_PREFIXES));
    setSuggestedComponents((initialTeam?.suggestedComponents || []).map((v) => String(v).trim()).filter(Boolean));
    setDedicatedComponents((initialTeam?.dedicatedComponents || []).map((v) => String(v).trim()).filter(Boolean));
    setHomeProjects((initialTeam?.homeProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
    const curDisciplines = (initialTeam?.companionDisciplines || []).map((d) => ({ projectKey: String(d.projectKey || d.key || '').trim().toUpperCase(), label: String(d.label || '').trim(), hardGate: String(d.hardGate || 'GA').trim().toUpperCase() })).filter((d) => d.projectKey);
    setCompanionDisciplinesExtra(stripStandardDisciplines(curDisciplines, STANDARD_COMPANION_DISCIPLINES));
    const curCompProjects = (initialTeam?.companionComponentProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean);
    setCompanionComponentProjectsExtra(extraBeyondStandard(curCompProjects, STANDARD_COMPANION_COMPONENT_PROJECTS));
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
    setSubTeams(normalizeSubTeams(initialTeam?.subTeams || initialTeam?.sub_teams || []));
    setSelection({
      projectKey: initialTeam?.projectKey || initialTeam?.custom_project_key?.split(',')[0]?.trim() || '',
      boardId: initialTeam?.boardId != null ? String(initialTeam.boardId) : '',
      sprintCalendar: initialTeam?.sprintCalendar || null,
      calendarError: '',
      calendarManual: false,
    });
    const cap = initialTeam?.capacity || {};
    setCapacityEnabled(Boolean(cap.enabled));
    setCapacityDemandJql(String(cap.demandJql||''));
    setCapacityFields(cap.fields && typeof cap.fields==='object' && !Array.isArray(cap.fields) ? { size: String(cap.fields.size||''), priority: String(cap.fields.priority||''), workstream: String(cap.fields.workstream||''), qaEffort: String(cap.fields.qaEffort||cap.fields.qaEffortDays||'') } : { size: '', priority: '', workstream: '', qaEffort: '' });
    setCapacityKtloJql(String(cap.ktloJql||''));
    setCapacityKtloAvgEffortDays(Number.isFinite(cap.ktloAvgEffortDays) ? Number(cap.ktloAvgEffortDays) : 0);
    setCapacityWorkstreams(Array.isArray(cap.workstreams) ? cap.workstreams.map((v)=>String(v).trim()).filter(Boolean) : []);
  }, [initialTeam?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nameError = triedSave && !name.trim() ? 'Team name is required' : '';
  const compError = triedSave && components.length === 0 ? 'Add at least one component' : '';
  const customError = triedSave && !isShared && !customKey.trim() ? 'Custom project key is required' : '';
  const sprintCalendarWarning = !selection.sprintCalendar ? 'Sprint calendar not set — team can be created, but add board + S1 before Capacity.' : '';
  const releasePrimaryError = triedSave && !releasePrimary.trim() ? 'Primary release project is required' : (releasePrimary.trim() && !/^[A-Z][A-Z0-9_]+$/.test(releasePrimary.trim().toUpperCase()) ? 'Invalid project key (A-Z, 0-9, _)' : '');
  const releaseCompanionsError = (() => {
    const bad = (releaseCompanionsExtra || []).filter((v) => !/^[A-Z][A-Z0-9_]+$/.test(String(v || '').trim().toUpperCase()));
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

  React.useEffect(() => {
    if (releasePrimary.trim()) return;
    const inferred = !isShared
      ? (dedupeTrim(String(customKey || '').split(/[,;]+/))[0] || String(selection.projectKey || '').trim().toUpperCase() || '')
      : (String(selection.projectKey || '').trim().toUpperCase() || '');
    if (inferred && /^[A-Z][A-Z0-9_]+$/.test(inferred)) setReleasePrimary(inferred);
  }, [isShared, customKey, selection.projectKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // canSave — sprintCalendar optional at create (warn not block); releasePrimary + name + components mandatory
  const canSave = Boolean(name.trim() && teamId && components.length > 0 && (!isShared ? customKey.trim() : true) && releasePrimary.trim() && !releasePrimaryError && !releaseCompanionsError && !featureProjectKeyError && !labelPrefixError && !releasePrefixError && !confluenceSpaceKeyError && !tcmsError) && !saving;

  const handleSave = async () => {
    setTriedSave(true);
    if (!canSave) {
      setSaveError('Fix the highlighted fields before saving.');
      return;
    }
    setSaving(true);
    setSaveError('');
    // Contacts: default {} (leadership drives JQL). Only include if legacy section explicitly opened.
    const contacts = contactsLegacyOpen ? (() => {
      const out = {};
      for (const r of CONTACT_ROWS) {
        const row = contactRows[r.key];
        if (row && row.entries && row.entries.length) out[r.key] = row;
      }
      return out;
    })() : {};
    const boardIdNum = selection.boardId ? Number(String(selection.boardId).trim()) : null;
    // Companions: send only additional beyond standard (empty [] = inherited). Comment for reviewers.
    // Standard managed in Delivery Defaults (global) — see server/config/deliveryDefaults.json
    const payload = {
      name: name.trim(),
      is_shared_project: isShared,
      custom_project_key: isShared ? null : customKey.trim().toUpperCase(),
      components,
      primaryComponents: dedupeTrim(primaryComponents),
      // Deprecated: leadership DLs now via flattenLeadershipToDLs; keep empty for new teams (inherited = none)
      leader_outlook_dls: [],
      contacts,
      leadership,
      subTeams: subTeams.length ? subTeams : undefined,
      // Companions — only extra beyond Standard (Standard = inherited). Empty [] means inherited.
      releaseProjects: releasePrimary.trim() ? { primary: releasePrimary.trim().toUpperCase(), companions: dedupeTrim(releaseCompanionsExtra.map((v) => String(v || '').trim().toUpperCase()).filter(Boolean)) } : null,
      gapProjectPrefixes: dedupeTrim(gapPrefixesExtra),
      suggestedComponents: dedupeTrim(suggestedComponents),
      dedicatedComponents: dedupeTrim(dedicatedComponents),
      emailSenders: dedupeTrim(emailSenders),
      aiUsers: dedupeTrim(aiUsers),
      homeProjects: dedupeTrim(homeProjects.map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
      companionDisciplines: companionDisciplinesExtra.map((d) => ({ projectKey: String(d.projectKey).trim().toUpperCase(), label: String(d.label).trim(), hardGate: String(d.hardGate).trim().toUpperCase() === 'PG' ? 'PG' : 'GA' })).filter((d) => d.projectKey && d.label),
      companionComponentProjects: dedupeTrim(companionComponentProjectsExtra.map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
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
        const fields = {};
        if (capacityFields.size.trim()) fields.size = capacityFields.size.trim();
        if (capacityFields.priority.trim()) fields.priority = capacityFields.priority.trim();
        if (capacityFields.workstream.trim()) fields.workstream = capacityFields.workstream.trim();
        if (capacityFields.qaEffort.trim()) fields.qaEffort = capacityFields.qaEffort.trim();
        return {
          enabled: Boolean(capacityEnabled),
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

  const halfCap = useMemo(() => halfCapacityPreview(subTeams), [subTeams]);

  return (
    <div style={{ backgroundColor: 'white', border: '1px solid #e5e7eb', borderRadius: '8px', padding: '20px' }}>
      <h2 style={{ fontSize: '20px', fontWeight: 600, margin: '0 0 16px' }}>{editMode ? `Edit ${initialTeam.name}` : 'Add team'}</h2>

      {/* ── Core: Row 1 — Team Name + Team Code (slug) ── */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
        <div style={{ flex: '2 1 240px', minWidth: '200px' }}>
          <label htmlFor="team-name" style={fieldLabel}>Team Name *</label>
          <input id="team-name" aria-required="true" aria-invalid={Boolean(nameError)} style={nameError ? inputError : input} value={name} onChange={e => handleName(e.target.value)} placeholder="NDB, DR" />
          {nameError && <div style={fieldError}>{nameError}</div>}
        </div>
        <div style={{ flex: '1 1 160px', minWidth: '140px' }}>
          <label htmlFor="team-code" style={fieldLabel}>Team Code (slug)</label>
          <input id="team-code" aria-label="Team code" style={{ ...input, backgroundColor: editMode ? '#f3f4f6' : 'white' }} value={teamId} readOnly={editMode} onChange={e => { setIdTouched(true); setTeamId(slugifyTeamId(e.target.value)); }} />
          <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '4px' }}>{editMode ? 'Code cannot be changed after creation' : 'Auto-generated from name'}</div>
        </div>
      </div>

      {/* ── Core: Row 2 — Project Type + Custom Project Keys ── */}
      <div style={{ marginBottom: '12px' }}>
        <label style={fieldLabel}>Project = Shared vs Custom + Custom Project Keys</label>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}><input type="radio" checked={isShared} onChange={() => setIsShared(true)} /> Shared Project</label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}><input type="radio" checked={!isShared} onChange={() => setIsShared(false)} /> Custom</label>
          {!isShared && (
            <div style={{ flex: '1 1 260px' }}>
              <input id="custom-project" aria-required="true" aria-invalid={Boolean(customError)} style={customError ? inputError : input} value={customKey} onChange={e => setCustomKey(e.target.value)} placeholder="ERA, NDBECO" />
              {customError && <div style={fieldError}>{customError}</div>}
            </div>
          )}
        </div>
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>{isShared ? 'Shared → project in (ENG, FEAT, ONCALL …) 10' : 'Custom Project Keys (csv, e.g. ERA, NDBECO) — first key becomes projectKey'} Not shared requires key.</p>
      </div>

      {/* ── Core: Row 3 — Components + Primary Component (cascading, optional) ── */}
      <div style={{ marginBottom: '12px' }}>
        <label style={fieldLabel}>Components *</label>
        <ChipInput value={components} onChange={setComponents} placeholder="Type component and press Enter, or pick suggestion" suggestions={suggestedList} error={Boolean(compError)} />
        {compError ? <div style={fieldError}>{compError}</div> : <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Press Enter or comma to add. Paste comma-separated. Suggestions from Atlas. Component is mandatory.</p>}
      </div>
      {components.length > 0 && (
        <div style={{ marginBottom: '12px', border: '1px dashed #a5b4fc', borderRadius: '6px', padding: '12px', background: '#eef2ff' }}>
          <label style={fieldLabel}>Primary Component (cascading, optional)</label>
          <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>
            First dropdown = parent Component; second = primary component values under parent. Leave empty for <code>component in (...)</code> only; if picked, JQL adds <code>"primary component" in (...)</code>.
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
            <div style={{ flex: '1 1 180px' }}>
              <label htmlFor="primary-parent" style={{ fontSize: '12px', fontWeight: 500 }}>Parent Component filter (Level 1)</label>
              <select id="primary-parent" value={primaryParentFilter} onChange={e => setPrimaryParentFilter(e.target.value)} style={input}>
                <option value="">All parents ({primarySuggestions.length})</option>
                {dedupeTrim(components).map(c => <option key={c} value={c}>{c} (FEAT)</option>)}
              </select>
            </div>
            <div style={{ flex: '2 1 280px' }}>
              <label style={{ fontSize: '12px', fontWeight: 500 }}>Primary Component values (Level 2) — optional</label>
              <ChipInput value={primaryComponents} onChange={setPrimaryComponents} placeholder={primarySuggestions.length ? `Pick from ${primarySuggestions.length} options or type` : 'Type primary component'} suggestions={filteredPrimarySuggestions} />
            </div>
          </div>
        </div>
      )}

      {/* ── Core: Row 4 — Board + Sprint Calendar (S1 + days) with Detect/Load ── */}
      <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '12px', background: '#f9fafb' }}>
        <label style={fieldLabel}>Board + Sprint Calendar (S1 + days)</label>
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>One board number + sprint duration + base date (S1 start). S1 optional at create — warned not blocked.</p>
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
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Enter board number from Jira board URL, or auto-detect from project key.</p>
        {detectError && <div role="alert" style={{ color: '#dc2626', fontSize: '13px', marginTop: '6px' }}>{detectError}</div>}
        {selection.calendarError && <div role="alert" style={{ color: '#b45309', fontSize: '12px', marginTop: '6px' }}>{selection.calendarError}</div>}
        {selection.sprintCalendar && <div style={{ fontSize: '12px', color: '#065f46', marginTop: '6px', background: '#ecfdf5', padding: '6px 8px', borderRadius: '4px' }}>S1 {selection.sprintCalendar.s1StartIso} · {selection.sprintCalendar.sprintDays} days</div>}
        {!selection.sprintCalendar && selection.calendarManual && <div style={{ fontSize: '12px', color: '#92400e', marginTop: '6px' }}>Could not detect calendar — fill manually or check board ID.</div>}
        {sprintCalendarWarning && <div style={{ fontSize: '11px', color: '#92400e', marginTop: '6px' }}>{sprintCalendarWarning}</div>}
        {editMode && <div style={{ fontSize: '12px', color: '#374151', marginTop: '6px' }}>Current: {summary(initialTeam)}</div>}
      </div>

      {/* ── Core: Row 5 — Release Primary Project * ── */}
      <div style={{ marginBottom: '12px' }}>
        <label htmlFor="release-primary" style={fieldLabel}>Release Primary Project *</label>
        <input id="release-primary" aria-required="true" aria-invalid={Boolean(releasePrimaryError)} style={releasePrimaryError ? inputError : input} value={releasePrimary} onChange={(e) => setReleasePrimary(e.target.value.toUpperCase())} placeholder="ERA" />
        {releasePrimaryError && <div style={fieldError}>{releasePrimaryError}</div>}
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Primary JIRA project for fixVersion/release cascade. Saved as teams[].releaseProjects.primary.</p>
      </div>

      {/* ── Core: Leadership — single table ── */}
      <div style={{ marginBottom: '12px' }}>
        <LeadershipTree value={leadership} onChange={setLeadership} validateLeader={validateLeader} triedSave={triedSave} teamId={initialTeam?.id || teamId} />
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Leaders and their directs + dotted once — single table. DLs auto → <code>assignee in (membersOf(...))</code> via orgGroup.</p>
        {leadershipDLs.length > 0 && <p style={{ fontSize: '11px', color: '#065f46', margin: '4px 0 0' }}>Flattened DLs: {leadershipDLs.join(', ')}</p>}
      </div>

      {/* ── Core: Sub-teams + Capacity preview ── */}
      <div style={{ marginBottom: '12px', border: '1px solid #c7d2fe', borderRadius: '6px', padding: '12px', background: '#eef2ff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <label style={{ fontSize: '14px', fontWeight: 600 }}>Sub-teams — SWE/TL/QA counts</label>
          <span style={{ fontSize: '11px', color: '#6b7280' }}>Half-capacity preview: SWE {halfCap.SWE} · TL {halfCap.TL} · QA {halfCap.QA}</span>
        </div>
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Each sub-team: Name | Lead (handle) | SWE # | TL # | QA #. Saved as teams[].subTeams; capacityStore derives roster.</p>
        {subTeams.length === 0 && <p style={{ fontSize: '12px', color: '#6b7280', margin: '0 0 8px' }}>No sub-teams yet — add one.</p>}
        {subTeams.map((st, idx) => (
          <div key={st.id} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' }}>
            <input aria-label={`Sub-team ${idx} name`} style={{ ...input, flex: '1 1 140px' }} value={st.name} onChange={e => setSubTeams(prev => prev.map(x => x.id === st.id ? { ...x, name: e.target.value } : x))} placeholder="Storage" />
            <input aria-label={`Sub-team ${idx} lead`} style={{ ...input, flex: '0 0 140px' }} value={st.lead} onChange={e => setSubTeams(prev => prev.map(x => x.id === st.id ? { ...x, lead: e.target.value } : x))} placeholder="lead.handle" />
            <input aria-label={`Sub-team ${idx} SWE`} type="number" min={0} style={{ ...input, flex: '0 0 70px' }} value={st.counts.SWE} onChange={e => setSubTeams(prev => prev.map(x => x.id === st.id ? { ...x, counts: { ...x.counts, SWE: Number(e.target.value) } } : x))} placeholder="SWE" />
            <input aria-label={`Sub-team ${idx} TL`} type="number" min={0} style={{ ...input, flex: '0 0 70px' }} value={st.counts.TL} onChange={e => setSubTeams(prev => prev.map(x => x.id === st.id ? { ...x, counts: { ...x.counts, TL: Number(e.target.value) } } : x))} placeholder="TL" />
            <input aria-label={`Sub-team ${idx} QA`} type="number" min={0} style={{ ...input, flex: '0 0 70px' }} value={st.counts.QA} onChange={e => setSubTeams(prev => prev.map(x => x.id === st.id ? { ...x, counts: { ...x.counts, QA: Number(e.target.value) } } : x))} placeholder="QA" />
            <button type="button" onClick={() => setSubTeams(prev => prev.filter(x => x.id !== st.id))} style={button('#fee2e2', '#991b1b')} aria-label={`Remove sub-team ${st.name}`}>×</button>
          </div>
        ))}
        <button type="button" onClick={() => setSubTeams(prev => [...prev, { id: newSubTeamId(), name: '', lead: '', counts: { SWE: 0, TL: 0, QA: 0 } }])} style={button('#e0e7ff', '#3730a3')}>+ Add sub-team</button>
      </div>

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
          Primary component check: <strong>{primaryValidation.invalid.join(', ')}</strong> not found in JIRA — omitted from <code>"primary component"</code> clause. {primaryValidation.checking ? 'Checking…' : ''}
        </div>
      )}
      {primaryValidation.checking && <div style={{ fontSize: '11px', color: '#6b7280', marginBottom: '8px' }}>Checking primary component options in JIRA…</div>}
      <div style={{ marginBottom: '12px', background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
          <div style={{ fontSize: '12px', fontWeight: 600 }}>Auto-generated Base JQL (preview)</div>
          <button type="button" onClick={copyPreview} style={button(copyOk ? '#15803d' : '#e5e7eb', copyOk ? 'white' : '#374151')}>{copyOk ? 'Copied!' : 'Copy'}</button>
        </div>
        <pre style={{ fontFamily: 'monospace', fontSize: '12px', background: 'white', padding: '8px', borderRadius: '4px', border: '1px solid #e5e7eb', whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowX: 'auto', maxHeight: '240px', margin: 0 }}>{formatJql(previewJql)}</pre>
        <div style={{ fontSize: '11px', color: '#6b7280', marginTop: '4px' }}>Saved as <code>base_jql</code> + <code>baseFilter</code> (compat). Leadership DLs → assignee.{primaryValidation.invalid.length > 0 ? ` Filtered ${primaryValidation.invalid.length} invalid value(s).` : ''}</div>
      </div>

      <div style={{ marginBottom: '12px' }}>
        <label htmlFor="team-base-filter" style={fieldLabel}>Base Filter (editable override)</label>
        <textarea id="team-base-filter" rows={3} aria-label="Base Filter" style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={baseFilter} onChange={e => { setBaseFilter(e.target.value); setBaseFilterTouched(true); }} placeholder='project in (ENG,FEAT...) AND (component in (...))' />
        <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Defaults to preview. Edit only to override. <button type="button" onClick={() => { setBaseFilter(previewJql); setBaseFilterTouched(false); }} style={{ padding: 0, border: 'none', background: 'none', color: '#2563eb', cursor: 'pointer', fontSize: '11px' }}>Reset to preview</button></p>
      </div>

      {/* ── Advanced (collapsed by default) ── */}
      <div style={{ marginBottom: '12px', border: '1px solid #dbeafe', borderRadius: '6px', padding: '12px', background: '#f0f9ff' }}>
        <button type="button" onClick={() => setAdvancedOpen((v) => !v)} aria-expanded={advancedOpen} style={{ ...button('#e0e7ff', '#3730a3'), fontWeight: 600 }}>{advancedOpen ? '▾ Advanced' : '▸ Advanced'}</button>
        {advancedOpen && (
          <div style={{ marginTop: '12px' }}>
            {/* Delivery defaults note — gates/roles/tshirt global */}
            <div style={{ marginBottom: '12px', border: '1px solid #a5b4fc', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Delivery Defaults — global</label>
              <p style={{ fontSize: '12px', color: '#374151', margin: 0 }}>Standard — managed in Delivery Defaults (global). Gates, T-shirt, Roles, FY start month, Reserve % are not per-team editable. Companions below show Standard (inherited) + Add extra.</p>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Source: <code>server/config/deliveryDefaults.json</code> via <code>GET /api/config/delivery-defaults</code> (fallback local <code>client/src/config/deliveryDefaults.js</code>).</p>
            </div>

            {/* Companions → Standard inherited */}
            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Companion Release Projects — Standard + Add extra</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '6px' }}>
                {STANDARD_RELEASE_COMPANIONS.map(k => <span key={k} style={readOnlyChip}>{k} <span style={{ fontSize: '10px', color: '#6b7280' }}>std</span></span>)}
              </div>
              <ChipInput value={releaseCompanionsExtra} onChange={setReleaseCompanionsExtra} placeholder="+ Add extra companion project (e.g. FEAT)" suggestions={[]} error={Boolean(releaseCompanionsError)} />
              {releaseCompanionsError && <div style={fieldError}>{releaseCompanionsError}</div>}
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Standard chips are inherited. Only "Add extra" beyond standard is saved; empty = inherited.</p>
            </div>

            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Gap Project Prefixes — Standard + Add extra</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '6px' }}>
                {STANDARD_GAP_PREFIXES.map(k => <span key={k} style={readOnlyChip}>{k} <span style={{ fontSize: '10px', color: '#6b7280' }}>std</span></span>)}
              </div>
              <ChipInput value={gapPrefixesExtra} onChange={setGapPrefixesExtra} placeholder="+ Add extra gap prefix" suggestions={[]} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Prefixes for OnCall gap taxonomy. Standard inherited; only extra saved.</p>
            </div>

            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Companion Component Projects — Standard + Add extra</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '6px' }}>
                {STANDARD_COMPANION_COMPONENT_PROJECTS.map(k => <span key={k} style={readOnlyChip}>{k} <span style={{ fontSize: '10px', color: '#6b7280' }}>std</span></span>)}
              </div>
              <ChipInput value={companionComponentProjectsExtra} onChange={setCompanionComponentProjectsExtra} placeholder="+ Add extra companion component project" suggestions={[]} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Projects for component coverage. Standard inherited; only extra saved.</p>
            </div>

            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Companion Disciplines — Standard + Add extra</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 6px' }}>Standard (inherited) shown read-only; add extra only.</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '8px' }}>
                {STANDARD_COMPANION_DISCIPLINES.map(d => <span key={d.projectKey} style={readOnlyChip}>{d.projectKey} ({d.hardGate}) <span style={{ fontSize: '10px', color: '#6b7280' }}>std</span></span>)}
              </div>
              {companionDisciplinesExtra.map((d, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                  <input aria-label={`Discipline ${idx} projectKey`} style={{ ...input, flex: '0 0 110px' }} value={d.projectKey} onChange={(e) => setCompanionDisciplinesExtra((prev) => prev.map((x, i) => i === idx ? { ...x, projectKey: e.target.value.toUpperCase() } : x))} placeholder="TECHPUBS" />
                  <input aria-label={`Discipline ${idx} label`} style={{ ...input, flex: '1 1 160px' }} value={d.label} onChange={(e) => setCompanionDisciplinesExtra((prev) => prev.map((x, i) => i === idx ? { ...x, label: e.target.value } : x))} placeholder="TechPubs / Docs" />
                  <select aria-label={`Discipline ${idx} hardGate`} value={d.hardGate} onChange={(e) => setCompanionDisciplinesExtra((prev) => prev.map((x, i) => i === idx ? { ...x, hardGate: e.target.value } : x))} style={{ ...input, flex: '0 0 80px' }}>
                    <option value="GA">GA</option>
                    <option value="PG">PG</option>
                  </select>
                  <button type="button" onClick={() => setCompanionDisciplinesExtra((prev) => prev.filter((_, i) => i !== idx))} style={button('#fee2e2', '#991b1b')} aria-label={`Remove discipline ${d.projectKey}`}>×</button>
                </div>
              ))}
              <button type="button" onClick={() => setCompanionDisciplinesExtra((prev) => [...prev, { projectKey: '', label: '', hardGate: 'GA' }])} style={button('#e0e7ff', '#3730a3')}>+ Add extra discipline</button>
            </div>

            {/* Release additional */}
            <div style={{ marginBottom: '12px' }}>
              <label style={fieldLabel}>Suggested Components (autocomplete)</label>
              <ChipInput value={suggestedComponents} onChange={setSuggestedComponents} placeholder="Add suggested component" suggestions={suggestedList} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Per-product autocomplete list. Saved as teams[].suggestedComponents.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label style={fieldLabel}>Dedicated Components (private project inventory)</label>
              <ChipInput value={dedicatedComponents} onChange={setDedicatedComponents} placeholder="Add dedicated component" suggestions={dedicatedList} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Private-project component inventory. Saved as teams[].dedicatedComponents.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label style={fieldLabel}>Home Projects</label>
              <ChipInput value={homeProjects} onChange={setHomeProjects} placeholder="Add home project" suggestions={[]} />
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>JIRA projects considered home. Saved as teams[].homeProjects.</p>
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="feature-project-key" style={fieldLabel}>Feature Project Key</label>
              <input id="feature-project-key" aria-invalid={Boolean(featureProjectKeyError)} style={featureProjectKeyError ? inputError : input} value={featureProjectKey} onChange={(e) => setFeatureProjectKey(e.target.value.toUpperCase())} placeholder="FEAT" />
              {featureProjectKeyError && <div style={fieldError}>{featureProjectKeyError}</div>}
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="label-prefix" style={fieldLabel}>Label Prefix</label>
              <input id="label-prefix" aria-invalid={Boolean(labelPrefixError)} style={labelPrefixError ? inputError : input} value={labelPrefix} onChange={(e) => setLabelPrefix(e.target.value)} placeholder="ndb-ew-issue" />
              {labelPrefixError && <div style={fieldError}>{labelPrefixError}</div>}
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="release-prefix" style={fieldLabel}>Release Prefix</label>
              <input id="release-prefix" aria-invalid={Boolean(releasePrefixError)} style={releasePrefixError ? inputError : input} value={releasePrefix} onChange={(e) => setReleasePrefix(e.target.value)} placeholder="NDB-" />
              {releasePrefixError && <div style={fieldError}>{releasePrefixError}</div>}
            </div>
            <div style={{ marginBottom: '12px' }}>
              <label htmlFor="confluence-space" style={fieldLabel}>Confluence Space Key</label>
              <input id="confluence-space" aria-invalid={Boolean(confluenceSpaceKeyError)} style={confluenceSpaceKeyError ? inputError : input} value={confluenceSpaceKey} onChange={(e) => setConfluenceSpaceKey(e.target.value.toUpperCase())} placeholder="NDB" />
              {confluenceSpaceKeyError && <div style={fieldError}>{confluenceSpaceKeyError}</div>}
            </div>

            {/* Capacity (Advanced) — only enabled + demandJql etc; gates/roles global */}
            <div style={{ marginBottom: '12px', border: capacityEnabled ? '1px solid #a5b4fc' : '1px solid #e5e7eb', borderRadius: '6px', padding: '12px', background: capacityEnabled ? '#eef2ff' : '#f9fafb' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>Capacity Planning {capacityEnabled ? '· enabled' : '· off'}</span>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600 }}><input type="checkbox" checked={capacityEnabled} onChange={(e)=>setCapacityEnabled(e.target.checked)} /> Enable for this team</label>
              </div>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '6px 0 0' }}>Standard — managed in Delivery Defaults (global): FY start, Roles, T-shirt, Gates, Reserve %. Only demand/fields/KTLO/workstreams editable per-team.</p>
              {capacityEnabled && (
                <div style={{ marginTop: '10px' }}>
                  <div style={{ marginBottom: '12px' }}>
                    <label htmlFor="capacity-demand" style={fieldLabel}>Demand JQL (optional)</label>
                    <textarea id="capacity-demand" rows={2} style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={capacityDemandJql} onChange={(e)=>setCapacityDemandJql(e.target.value)} placeholder='project = ENG AND fixVersion = "Release A"' />
                  </div>
                  <div style={{ marginBottom: '12px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
                    <div><label htmlFor="capacity-field-size" style={{ fontSize: '12px', fontWeight: 500 }}>Jira field — size</label><input id="capacity-field-size" style={input} value={capacityFields.size} onChange={(e)=>setCapacityFields((p)=>({ ...p, size:e.target.value }))} placeholder="customfield_…" /></div>
                    <div><label htmlFor="capacity-field-priority" style={{ fontSize: '12px', fontWeight: 500 }}>Jira field — priority</label><input id="capacity-field-priority" style={input} value={capacityFields.priority} onChange={(e)=>setCapacityFields((p)=>({ ...p, priority:e.target.value }))} placeholder="priority" /></div>
                    <div><label htmlFor="capacity-field-workstream" style={{ fontSize: '12px', fontWeight: 500 }}>Jira field — workstream</label><input id="capacity-field-workstream" style={input} value={capacityFields.workstream} onChange={(e)=>setCapacityFields((p)=>({ ...p, workstream:e.target.value }))} placeholder="customfield_…" /></div>
                    <div><label htmlFor="capacity-field-qa" style={{ fontSize: '12px', fontWeight: 500 }}>Jira field — QA effort</label><input id="capacity-field-qa" style={input} value={capacityFields.qaEffort} onChange={(e)=>setCapacityFields((p)=>({ ...p, qaEffort:e.target.value }))} placeholder="customfield_…" /></div>
                  </div>
                  <div style={{ marginBottom: '12px' }}>
                    <label htmlFor="capacity-ktlo" style={fieldLabel}>KTLO JQL (optional)</label>
                    <textarea id="capacity-ktlo" rows={2} style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={capacityKtloJql} onChange={(e)=>setCapacityKtloJql(e.target.value)} placeholder='labels = ktlo AND fixVersion = "Release A"' />
                  </div>
                  <div style={{ marginBottom: '12px' }}>
                    <label htmlFor="capacity-ktlo-avg" style={fieldLabel}>KTLO avg effort days (optional)</label>
                    <input id="capacity-ktlo-avg" type="number" min={0} step={0.5} style={input} value={capacityKtloAvgEffortDays} onChange={(e)=>setCapacityKtloAvgEffortDays(Number(e.target.value))} placeholder="0 (= show count only)" />
                  </div>
                  <div style={{ marginBottom: '12px' }}>
                    <label style={fieldLabel}>Workstreams (optional)</label>
                    <ChipInput value={capacityWorkstreams} onChange={setCapacityWorkstreams} placeholder="Add workstream and press Enter" suggestions={[]} />
                  </div>
                </div>
              )}
            </div>

            {/* TCMS */}
            <div style={{ marginBottom: '12px', border: '1px solid #e0e7ff', borderRadius: '6px', padding: '10px', background: '#f5f3ff' }}>
              <label style={fieldLabel}>TCMS (per-product) — Base URL + Project Segment</label>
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
            </div>

            {/* Contacts legacy — deprecated read-only hidden behind Advanced */}
            <div style={{ marginBottom: '12px', border: '1px dashed #fca5a5', borderRadius: '6px', padding: '10px', background: '#fef2f2' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ fontSize: '13px', fontWeight: 600 }}>Contacts — deprecated (legacy)</label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}><input type="checkbox" checked={contactsLegacyOpen} onChange={e => setContactsLegacyOpen(e.target.checked)} /> Show legacy contacts</label>
              </div>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Deprecated — leadership drives JQL. Only visible when explicitly opened. Default <code>contacts: {`{}`}</code>.</p>
              {contactsLegacyOpen && CONTACT_ROWS.map(row => (
                <div key={row.key} style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '6px', marginTop: '6px' }}>
                  <div style={{ flex: '1 1 220px', minWidth: '200px' }}>
                    <label htmlFor={`contact-${row.key}`} style={{ fontSize: '12px', fontWeight: 500 }}>{row.label}</label>
                    <ChipInput value={contactRows[row.key].entries} onChange={v => handleContactChange(row.key, v)} placeholder={`Add ${row.label} handles/DLs`} suggestions={[]} />
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', flex: '0 0 100px' }}>
                    <input id={`contact-${row.key}-dl`} type="checkbox" checked={contactRows[row.key].isDL} onChange={() => handleContactToggle(row.key, 'isDL')} /> DL
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', flex: '0 0 80px' }}>
                    <input id={`contact-${row.key}-dotted`} type="checkbox" checked={Boolean(contactRows[row.key].dotted)} onChange={() => handleContactToggle(row.key, 'dotted')} /> Dotted
                  </label>
                </div>
              ))}
            </div>

            <div style={{ marginBottom: '12px', border: '1px solid #c7d2fe', borderRadius: '6px', padding: '10px', background: '#eef2ff' }}>
              <label style={fieldLabel}>Access — Email Senders & AI Users (SEC-1 default-deny)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Empty → only admins can send / use AI for this team. Saved as teams[].emailSenders / aiUsers.</p>
              <div style={{ marginBottom: '8px' }}>
                <label style={{ fontSize: '12px', fontWeight: 500 }}>Email Senders</label>
                <ChipInput value={emailSenders} onChange={setEmailSenders} placeholder="Add sender username" suggestions={[]} />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 500 }}>AI Users</label>
                <ChipInput value={aiUsers} onChange={setAiUsers} placeholder="Add AI user" suggestions={[]} />
              </div>
            </div>
            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Component Ownership (pattern → owner)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Regex or exact component → owner handle. Saved as teams[].componentOwnership.</p>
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
