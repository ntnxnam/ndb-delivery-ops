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

// Contacts retired — reporter/component covers; payload always contacts: {}. Leadership tree drives assignee JQL.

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
// Single table drives JQL.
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

// A30 universal delivery defaults — companions (release/gap/disciplines/componentProjects) are global SoT
// (server/config/deliveryDefaults.json via GET /api/config/deliveryDefaults.json). Per-team overrides removed;
// Standard displayed read-only below. Empty per-team value = inherited from global.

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

// TeamForm.js:buildPreview — leadership-driven. Contacts retired (reporter/component covers).
export function buildPreview({ isShared, customKey, components, primaryComponents, leadership, validPrimaryComponents }) {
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
  const dl = leadership ? flattenLeadershipToDLs(leadership) : [];
  const dlParts = dedupeTrim(dl).map(v => `membersOf("${esc(v)}")`);
  if (dlParts.length) innerParts.push(`assignee in (${dlParts.join(', ')})`);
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
  const [suggestedComponents, setSuggestedComponents] = useState(() => (initialTeam?.suggestedComponents || []).map((v) => String(v).trim()).filter(Boolean));
  const [dedicatedComponents, setDedicatedComponents] = useState(() => (initialTeam?.dedicatedComponents || []).map((v) => String(v).trim()).filter(Boolean));
  const [homeProjects, setHomeProjects] = useState(() => (initialTeam?.homeProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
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
  const [onCallProject, setOnCallProject] = useState(() => String(initialTeam?.oncall?.onCallProject || '').trim().toUpperCase());
  const [oncallReportTo, setOncallReportTo] = useState(() => (initialTeam?.oncall?.reportDefaults?.to || []).map((v)=>String(v).trim()).filter(Boolean));
  const [oncallReportCc, setOncallReportCc] = useState(() => (initialTeam?.oncall?.reportDefaults?.cc || []).map((v)=>String(v).trim()).filter(Boolean));
  const [cfdcfiTeamsJson, setCfdcfiTeamsJson] = useState(() => { try { const t=initialTeam?.cfdcfi?.teams; return t && typeof t==='object' && Object.keys(t).length ? JSON.stringify(t,null,2) : ''; } catch { return ''; } });
  const [qualityLoopProducts, setQualityLoopProducts] = useState(() => { const p=initialTeam?.qualityLoop?.products; if(!p||typeof p!=='object'||Array.isArray(p)) return []; return Object.entries(p).map(([k,v])=>({ key:String(k).trim().toLowerCase(), jiraProjectsForVersions: Array.isArray(v?.jiraProjectsForVersions)? v.jiraProjectsForVersions.map(s=>String(s).trim().toUpperCase()).filter(Boolean):[], releasePrefix: String(v?.releasePrefix||'').trim(), labelPrefix: String(v?.labelPrefix||'').trim(), displayName: String(v?.displayName||'').trim() })).filter(r=>r.key); });
  const [systemTestReleases, setSystemTestReleases] = useState(() => (initialTeam?.systemTest?.releases || []).map(v=>String(v).trim()).filter(Boolean));
  const [systemTestTeamCode, setSystemTestTeamCode] = useState(() => String(initialTeam?.systemTest?.teamCode||'').trim().toUpperCase());
  const [systemTestStPulseLabels, setSystemTestStPulseLabels] = useState(() => (initialTeam?.systemTest?.stPulse?.labels || []).map(v=>String(v).trim()).filter(Boolean));
  const [systemTestCarryPairsJson, setSystemTestCarryPairsJson] = useState(() => { try { const p=initialTeam?.systemTest?.carryPairs; return Array.isArray(p)&&p.length?JSON.stringify(p,null,2):''; } catch { return ''; }});
  const [dependencyViewNdbProjects, setDependencyViewNdbProjects] = useState(() => (initialTeam?.dependencyView?.ndbProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
  const [dependencyViewReleases, setDependencyViewReleases] = useState(() => (initialTeam?.dependencyView?.releases || []).map((v) => String(v).trim()).filter(Boolean));
  const [dependencyViewAlignedTrains, setDependencyViewAlignedTrains] = useState(() => { try { const a = initialTeam?.dependencyView?.alignedTrains; return a && typeof a==='object' && Object.keys(a).length ? JSON.stringify(a,null,2) : ''; } catch { return ''; } });
  const [dependencyViewProjectSpanHints, setDependencyViewProjectSpanHints] = useState(() => { try { const h = initialTeam?.dependencyView?.projectSpanHints; return h && typeof h==='object' && Object.keys(h).length ? JSON.stringify(h,null,2) : ''; } catch { return ''; } });
  const [releaseGateDates, setReleaseGateDates] = useState(() => {
    const raw = initialTeam?.releaseGateDates || {};
    return Object.entries(raw).map(([version, g]) => ({ version, ecDate: g.ecDate || '', cgDate: g.commitGate1?.date || g.cgDate || '', ccDate: g.ccm1Gate?.date || g.ccDate || '', pgDate: g.promotionGate1?.date || g.pgDate || '', gaDate: g.ga1?.date || '' }));
  });
  const [releaseDefaultVersion, setReleaseDefaultVersion] = useState(() => String(initialTeam?.releaseColumns?.defaultReleaseVersion || initialTeam?.defaultReleaseVersion || ''));
  const [releaseBaseFilters, setReleaseBaseFilters] = useState(() => {
    const raw = initialTeam?.releaseColumns?.releaseBaseFilters || {};
    return Object.entries(raw).map(([k, v]) => ({ version: k, filter: String(v) }));
  });
  const [releaseEmailCCDefault, setReleaseEmailCCDefault] = useState(() => (initialTeam?.releaseEmailCC?.defaultCC || []).map((v) => String(v).trim()).filter(Boolean));
  const [releaseEmailCCMustFix, setReleaseEmailCCMustFix] = useState(() => (initialTeam?.releaseEmailCC?.mustFixLeadershipCC || []).map((v) => String(v).trim()).filter(Boolean));
  const [releaseEmailCCVersionDRIs, setReleaseEmailCCVersionDRIs] = useState(() => { const r = initialTeam?.releaseEmailCC?.versionDRIs||{}; return Object.entries(r).map(([version, list])=>({ version, emails: Array.isArray(list)? list.map((s)=>String(s).trim()).filter(Boolean):[] })); });
  const [emailSenderCC, setEmailSenderCC] = useState(() => (initialTeam?.emailSenderCC?.defaultCC || []).map((v) => String(v).trim()).filter(Boolean));
  const [emailCC, setEmailCC] = useState(() => (initialTeam?.email?.defaultCC || []).map((v) => String(v).trim()).filter(Boolean));
  const [emailTo, setEmailTo] = useState(() => (initialTeam?.email?.defaultTo || []).map((v) => String(v).trim()).filter(Boolean));
  const [emailFrom, setEmailFrom] = useState(() => String(initialTeam?.email?.smtp?.from || '').trim());
  const [genericEmailerCCDefault, setGenericEmailerCCDefault] = useState(() => (initialTeam?.genericEmailerCC?.defaultCC || []).map((v)=>String(v).trim()).filter(Boolean));
  const [genericEmailerCCOptional, setGenericEmailerCCOptional] = useState(() => (initialTeam?.genericEmailerCC?.optionalCCRecipients || []).map((v)=>String(v).trim()).filter(Boolean));
  const [tcmsQiFallback, setTcmsQiFallback] = useState(() => { const m=initialTeam?.tcmsQiFallback; return m && typeof m==='object' && !Array.isArray(m) ? Object.entries(m).map(([version, qi])=>({ version: String(version).trim(), qi: String(qi).trim() })).filter(r=>r.version) : []; });
  const [companionTemplates, setCompanionTemplates] = useState(() => Array.isArray(initialTeam?.companionTemplates) ? initialTeam.companionTemplates.map((t)=>({ id: String(t.id||'').trim(), projectKey: String(t.projectKey||t.project||'').trim().toUpperCase(), summaryTpl: String(t.summaryTpl||t.template||'').trim(), descriptionTpl: String(t.descriptionTpl||'').trim(), issuetype: String(t.issuetype||'').trim(), fixVersionFromRelease: Boolean(t.fixVersionFromRelease), labels: Array.isArray(t.labels)? t.labels.map((s)=>String(s).trim()).filter(Boolean):[], priority: String(t.priority||'').trim() })).filter((r)=>r.projectKey && r.summaryTpl) : []);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const suggestedList = useMemo(() => dedupeTrim(suggestedComponents), [suggestedComponents]);
  const dedicatedList = useMemo(() => dedupeTrim(dedicatedComponents), [dedicatedComponents]);
  const [baseFilter, setBaseFilter] = useState(initialTeam?.baseFilter || initialTeam?.base_jql || '');
  const [leadership, setLeadership] = useState(() => initialTeam?.leadership || null);
  const [leaderOrgJson, setLeaderOrgJson] = useState(() => { try { const v=initialTeam?.leaderOrg; return v && typeof v==='object' && Object.keys(v).length ? JSON.stringify(v,null,2) : ''; } catch { return ''; } });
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

  const leadershipDLs = useMemo(() => flattenLeadershipToDLs(leadership), [leadership]);
  const previewJql = buildPreview({ isShared, customKey, components, primaryComponents, leadership, validPrimaryComponents });

  const [baseFilterTouched, setBaseFilterTouched] = useState(false);
  React.useEffect(() => { if (!baseFilterTouched) setBaseFilter(previewJql); }, [previewJql]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    setComponents(initialComponentsFor(initialTeam));
    setPrimaryComponents(initialPrimaryComponentsFor(initialTeam));
    setPrimaryParentFilter('');
    setReleasePrimary(String(initialTeam?.releaseProjects?.primary || '').trim().toUpperCase());
    setSuggestedComponents((initialTeam?.suggestedComponents || []).map((v) => String(v).trim()).filter(Boolean));
    setDedicatedComponents((initialTeam?.dedicatedComponents || []).map((v) => String(v).trim()).filter(Boolean));
    setHomeProjects((initialTeam?.homeProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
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
    setReleaseDefaultVersion(String(initialTeam?.releaseColumns?.defaultReleaseVersion || initialTeam?.defaultReleaseVersion || ''));
    { const r=initialTeam?.releaseColumns?.releaseBaseFilters||{}; setReleaseBaseFilters(Object.entries(r).map(([k,v])=>({version:k,filter:String(v)}))); }
    setBaseFilter(initialTeam?.baseFilter || initialTeam?.base_jql || '');
    setLeadership(initialTeam?.leadership || null);
    try { const v=initialTeam?.leaderOrg; setLeaderOrgJson(v && typeof v==='object' && Object.keys(v).length ? JSON.stringify(v,null,2) : ''); } catch { setLeaderOrgJson(''); }
    setBaseFilterTouched(false);
    setSubTeams(normalizeSubTeams(initialTeam?.subTeams || initialTeam?.sub_teams || []));
    setOnCallProject(String(initialTeam?.oncall?.onCallProject || '').trim().toUpperCase());
    setOncallReportTo((initialTeam?.oncall?.reportDefaults?.to || []).map((v)=>String(v).trim()).filter(Boolean));
    setOncallReportCc((initialTeam?.oncall?.reportDefaults?.cc || []).map((v)=>String(v).trim()).filter(Boolean));
    setDependencyViewNdbProjects((initialTeam?.dependencyView?.ndbProjects || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean));
    { const p=initialTeam?.qualityLoop?.products; if(p&&typeof p==='object'&&!Array.isArray(p)) setQualityLoopProducts(Object.entries(p).map(([k,v])=>({key:String(k).trim().toLowerCase(), jiraProjectsForVersions: Array.isArray(v?.jiraProjectsForVersions)? v.jiraProjectsForVersions.map(s=>String(s).trim().toUpperCase()).filter(Boolean):[], releasePrefix:String(v?.releasePrefix||'').trim(), labelPrefix:String(v?.labelPrefix||'').trim(), displayName:String(v?.displayName||'').trim() })).filter(r=>r.key)); else setQualityLoopProducts([]); }
    setDependencyViewReleases((initialTeam?.dependencyView?.releases || []).map((v) => String(v).trim()).filter(Boolean));
    try { const a=initialTeam?.dependencyView?.alignedTrains; setDependencyViewAlignedTrains(a && typeof a==='object' && Object.keys(a).length ? JSON.stringify(a,null,2) : ''); } catch { setDependencyViewAlignedTrains(''); }
    try { const h=initialTeam?.dependencyView?.projectSpanHints; setDependencyViewProjectSpanHints(h && typeof h==='object' && Object.keys(h).length ? JSON.stringify(h,null,2) : ''); } catch { setDependencyViewProjectSpanHints(''); }
    setSelection({
      projectKey: initialTeam?.projectKey || initialTeam?.custom_project_key?.split(',')[0]?.trim() || '',
      boardId: initialTeam?.boardId != null ? String(initialTeam.boardId) : '',
      sprintCalendar: initialTeam?.sprintCalendar || null,
      calendarError: '',
      calendarManual: false,
    });
    const cap = initialTeam?.capacity || {};
    setCapacityDemandJql(String(cap.demandJql||''));
    setCapacityFields(cap.fields && typeof cap.fields==='object' && !Array.isArray(cap.fields) ? { size: String(cap.fields.size||''), priority: String(cap.fields.priority||''), workstream: String(cap.fields.workstream||''), qaEffort: String(cap.fields.qaEffort||cap.fields.qaEffortDays||'') } : { size: '', priority: '', workstream: '', qaEffort: '' });
    setCapacityKtloJql(String(cap.ktloJql||''));
    setCapacityKtloAvgEffortDays(Number.isFinite(cap.ktloAvgEffortDays) ? Number(cap.ktloAvgEffortDays) : 0);
    setCapacityWorkstreams(Array.isArray(cap.workstreams) ? cap.workstreams.map((v)=>String(v).trim()).filter(Boolean) : []);
    const rg = initialTeam?.releaseGateDates || {};
    setReleaseGateDates(Object.entries(rg).map(([version, g]) => ({ version, ecDate: g.ecDate||'', cgDate: g.commitGate1?.date||g.cgDate||'', ccDate: g.ccm1Gate?.date||g.ccDate||'', pgDate: g.promotionGate1?.date||g.pgDate||'', gaDate: g.ga1?.date||'' })));
    setReleaseEmailCCDefault((initialTeam?.releaseEmailCC?.defaultCC||[]).map((v)=>String(v).trim()).filter(Boolean));
    setReleaseEmailCCMustFix((initialTeam?.releaseEmailCC?.mustFixLeadershipCC||[]).map((v)=>String(v).trim()).filter(Boolean));
    { const r=initialTeam?.releaseEmailCC?.versionDRIs||{}; setReleaseEmailCCVersionDRIs(Object.entries(r).map(([version, list])=>({ version, emails: Array.isArray(list)? list.map((s)=>String(s).trim()).filter(Boolean):[] })) ); }
    setEmailSenderCC((initialTeam?.emailSenderCC?.defaultCC||[]).map((v)=>String(v).trim()).filter(Boolean));
    setEmailCC((initialTeam?.email?.defaultCC||[]).map((v)=>String(v).trim()).filter(Boolean));
    setEmailTo((initialTeam?.email?.defaultTo||[]).map((v)=>String(v).trim()).filter(Boolean));
    setEmailFrom(String(initialTeam?.email?.smtp?.from||'').trim());
    setGenericEmailerCCDefault((initialTeam?.genericEmailerCC?.defaultCC||[]).map((v)=>String(v).trim()).filter(Boolean));
    setGenericEmailerCCOptional((initialTeam?.genericEmailerCC?.optionalCCRecipients||[]).map((v)=>String(v).trim()).filter(Boolean));
    { const m=initialTeam?.tcmsQiFallback; if(m&&typeof m==='object'&&!Array.isArray(m)) setTcmsQiFallback(Object.entries(m).map(([version,qi])=>({version:String(version).trim(),qi:String(qi).trim()})).filter(r=>r.version)); else setTcmsQiFallback([]); }
    { const arr=initialTeam?.companionTemplates; if(Array.isArray(arr)) setCompanionTemplates(arr.map((t)=>({ id: String(t.id||'').trim(), projectKey: String(t.projectKey||t.project||'').trim().toUpperCase(), summaryTpl: String(t.summaryTpl||t.template||'').trim(), descriptionTpl: String(t.descriptionTpl||'').trim(), issuetype: String(t.issuetype||'').trim(), fixVersionFromRelease: Boolean(t.fixVersionFromRelease), labels: Array.isArray(t.labels)? t.labels.map((s)=>String(s).trim()).filter(Boolean):[], priority: String(t.priority||'').trim() })).filter((r)=>r.projectKey && r.summaryTpl)); else setCompanionTemplates([]); }
    try { const t=initialTeam?.cfdcfi?.teams; setCfdcfiTeamsJson(t && typeof t==='object' && Object.keys(t).length ? JSON.stringify(t,null,2) : ''); } catch { setCfdcfiTeamsJson(''); }
  }, [initialTeam?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nameError = triedSave && !name.trim() ? 'Team name is required' : '';
  const compError = triedSave && components.length === 0 ? 'Add at least one component' : '';
  const customError = triedSave && !isShared && !customKey.trim() ? 'Custom project key is required' : '';
  const sprintCalendarWarning = !selection.sprintCalendar ? 'Sprint calendar not set — team can be created, but add board + S1 before Capacity.' : '';
  const releasePrimaryError = triedSave && !releasePrimary.trim() ? 'Primary release project is required' : (releasePrimary.trim() && !/^[A-Z][A-Z0-9_]+$/.test(releasePrimary.trim().toUpperCase()) ? 'Invalid project key (A-Z, 0-9, _)' : '');
  const featureProjectKeyError = featureProjectKey.trim() && !/^[A-Z][A-Z0-9_]+$/.test(featureProjectKey.trim().toUpperCase()) ? 'Invalid project key (A-Z, 0-9, _)' : '';
  const labelPrefixError = labelPrefix.trim() && !/^[a-z0-9-]+$/.test(labelPrefix.trim()) ? 'Must be lowercase letters, numbers, hyphen' : '';
  const releasePrefixError = releasePrefix.trim() && !/^[A-Z0-9\- ]+$/.test(releasePrefix.trim()) ? 'Must be uppercase letters, numbers, hyphen, space' : '';
  const onCallProjectError = onCallProject.trim() && !/^[A-Z][A-Z0-9_]+$/.test(onCallProject.trim().toUpperCase()) ? 'Invalid project key' : '';
  const confluenceSpaceKeyError = confluenceSpaceKey.trim() && !/^[A-Z][A-Z0-9]+$/.test(confluenceSpaceKey.trim().toUpperCase()) ? 'Invalid space key (A-Z, 0-9, start with letter)' : '';
  const tcmsBaseUrlError = (() => {
    const v = tcmsBaseUrl.trim();
    if (!v) return '';
    try { new URL(v); return ''; } catch { return 'Must be a valid URL (https://…)'; }
  })();
  const tcmsProjectSegmentError = tcmsProjectSegment.trim() && !/^[A-Z0-9_-]+$/i.test(tcmsProjectSegment.trim()) ? 'Alphanumeric, hyphen, underscore only' : '';
  const tcmsError = (tcmsBaseUrl.trim() || tcmsProjectSegment.trim()) && (!tcmsBaseUrl.trim() || !tcmsProjectSegment.trim()) ? 'Both TCMS Base URL and Project Segment are required when either is set' : (tcmsBaseUrlError || tcmsProjectSegmentError);
  const qualityLoopError = (()=>{ for(const r of qualityLoopProducts){ if(r.releasePrefix && !/^[A-Z0-9\- ]+$/.test(r.releasePrefix)) return 'Invalid releasePrefix'; if(r.labelPrefix && !/^[a-z0-9-]+$/.test(r.labelPrefix)) return 'Invalid labelPrefix'; } return ''; })();

  React.useEffect(() => {
    if (releasePrimary.trim()) return;
    const inferred = !isShared
      ? (dedupeTrim(String(customKey || '').split(/[,;]+/))[0] || String(selection.projectKey || '').trim().toUpperCase() || '')
      : (String(selection.projectKey || '').trim().toUpperCase() || '');
    if (inferred && /^[A-Z][A-Z0-9_]+$/.test(inferred)) setReleasePrimary(inferred);
  }, [isShared, customKey, selection.projectKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // canSave — sprintCalendar optional at create (warn not block); releasePrimary + name + components mandatory
  const canSave = Boolean(name.trim() && teamId && components.length > 0 && (!isShared ? customKey.trim() : true) && releasePrimary.trim() && !releasePrimaryError && !featureProjectKeyError && !labelPrefixError && !releasePrefixError && !confluenceSpaceKeyError && !onCallProjectError && !tcmsError && !qualityLoopError) && !saving;

  const handleSave = async () => {
    setTriedSave(true);
    if (!canSave) {
      setSaveError('Fix the highlighted fields before saving.');
      return;
    }
    setSaving(true);
    setSaveError('');
    const contacts = {}; // retired: reporter/component covers, leadership drives assignee JQL
    const boardIdNum = selection.boardId ? Number(String(selection.boardId).trim()) : null;
    // A30 universal delivery defaults — companions (release companions/gap/disciplines/componentProjects) are global SoT
    // (server/config/deliveryDefaults.json via GET /api/config/delivery-defaults). Per-team extra removed; send [] = inherited.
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
      leaderOrg: (()=>{ const t=leaderOrgJson.trim(); if(!t) return null; try{ const p=JSON.parse(t); if(p && typeof p==='object' && !Array.isArray(p) && Object.keys(p).length) return p; }catch{} return null; })(),
      subTeams: subTeams.length ? subTeams : undefined,
      // Universal — companions empty means inherited from deliveryDefaults (global)
      releaseProjects: releasePrimary.trim() ? { primary: releasePrimary.trim().toUpperCase(), companions: [] } : null,
      gapProjectPrefixes: [],
      suggestedComponents: dedupeTrim(suggestedComponents),
      dedicatedComponents: dedupeTrim(dedicatedComponents),
      emailSenders: dedupeTrim(emailSenders),
      aiUsers: dedupeTrim(aiUsers),
      homeProjects: dedupeTrim(homeProjects.map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
      companionDisciplines: [],
      companionComponentProjects: [],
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
      dependencyView: (() => {
        const out = {};
        const ndb = dedupeTrim(dependencyViewNdbProjects.map((v)=>String(v).trim().toUpperCase()).filter(Boolean));
        const rel = dedupeTrim(dependencyViewReleases.map((v)=>String(v).trim()).filter(Boolean));
        if (ndb.length) out.ndbProjects = ndb;
        if (rel.length) out.releases = rel;
        if (dependencyViewAlignedTrains.trim()) { try { const p=JSON.parse(dependencyViewAlignedTrains); if (p && typeof p==='object' && Object.keys(p).length) out.alignedTrains=p; } catch {} }
        if (dependencyViewProjectSpanHints.trim()) { try { const p=JSON.parse(dependencyViewProjectSpanHints); if (p && typeof p==='object' && Object.keys(p).length) out.projectSpanHints=p; } catch {} }
        return Object.keys(out).length ? out : null;
      })(),
      oncall: (()=>{ const o={}; const p=onCallProject.trim().toUpperCase(); if(p) o.onCallProject=p; const to=dedupeTrim(oncallReportTo), cc=dedupeTrim(oncallReportCc); if(to.length||cc.length) o.reportDefaults={to,cc}; return Object.keys(o).length?o:null; })(),
      cfdcfi: (()=>{ const t=cfdcfiTeamsJson.trim(); if(!t) return null; try{ const p=JSON.parse(t); if(p && typeof p==='object' && !Array.isArray(p) && Object.keys(p).length) return {teams:p}; }catch{} return null; })(),
      qualityLoop: (()=>{ const out={products:{}}; for(const r of qualityLoopProducts){ const k=String(r.key||'').trim().toLowerCase(); if(!k) continue; const entry={}; const jpv=dedupeTrim((r.jiraProjectsForVersions||[]).map(s=>String(s).trim().toUpperCase()).filter(Boolean)); if(jpv.length) entry.jiraProjectsForVersions=jpv; const rp=String(r.releasePrefix||'').trim(); if(rp) entry.releasePrefix=rp; const lp=String(r.labelPrefix||'').trim().toLowerCase(); if(lp) entry.labelPrefix=lp; const dn=String(r.displayName||'').trim(); if(dn) entry.displayName=dn; out.products[k]=entry; } return Object.keys(out.products).length?out:null; })(),
      systemTest: (()=>{ const out={}; const rel=dedupeTrim(systemTestReleases); if(rel.length) out.releases=rel; const tc=systemTestTeamCode.trim().toUpperCase(); if(tc) out.teamCode=tc; const labs=dedupeTrim(systemTestStPulseLabels); if(labs.length) out.stPulse={labels:labs}; if(systemTestCarryPairsJson.trim()){ try{ const p=JSON.parse(systemTestCarryPairsJson); if(Array.isArray(p)&&p.length) out.carryPairs=p; }catch{} } return Object.keys(out).length?out:null; })(),
      capacity: (() => {
        const fields = {};
        if (capacityFields.size.trim()) fields.size = capacityFields.size.trim();
        if (capacityFields.priority.trim()) fields.priority = capacityFields.priority.trim();
        if (capacityFields.workstream.trim()) fields.workstream = capacityFields.workstream.trim();
        if (capacityFields.qaEffort.trim()) fields.qaEffort = capacityFields.qaEffort.trim();
        return {
          demandJql: String(capacityDemandJql||'').trim(),
          fields: Object.keys(fields).length ? fields : {},
          ktloJql: String(capacityKtloJql||'').trim(),
          ktloAvgEffortDays: Number.isFinite(Number(capacityKtloAvgEffortDays)) ? Number(capacityKtloAvgEffortDays) : 0,
          workstreams: dedupeTrim(capacityWorkstreams || []),
        };
      })(),
      releaseColumns: (() => { const m={}; for(const r of releaseBaseFilters){ const k=String(r.version||'').trim(); const v=String(r.filter||'').trim(); if(k&&v) m[k]=v; } const d=String(releaseDefaultVersion||'').trim(); const out={}; if(Object.keys(m).length) out.releaseBaseFilters=m; if(d) out.defaultReleaseVersion=d; return Object.keys(out).length?out:null; })(),
      releaseGateDates: (() => { const out={}; for(const r of releaseGateDates){ const v=String(r.version||'').trim(); if(!v||!/^[A-Z0-9][A-Z0-9.\- ]*$/i.test(v)) continue; const g={}; if(r.ecDate) g.ecDate=r.ecDate; if(r.ccDate) g.ccm1Gate={label:'Code Complete',date:r.ccDate,color:'#de350b',style:'solid'}; if(r.cgDate) g.commitGate1={label:'Commit Gate',date:r.cgDate,color:'#ff9800',style:'solid'}; if(r.pgDate) g.promotionGate1={label:'Promotion Gate',date:r.pgDate,color:'#9c27b0',style:'solid'}; if(r.gaDate) g.ga1={label:'GA',date:r.gaDate,color:'#28a745',style:'solid'}; if(Object.keys(g).length) out[v]=g; } return Object.keys(out).length?out:{}; })(),
      releaseEmailCC: (()=>{ const out={}; const d=dedupeTrim(releaseEmailCCDefault), m=dedupeTrim(releaseEmailCCMustFix); if(d.length) out.defaultCC=d; if(m.length) out.mustFixLeadershipCC=m; const v={}; for(const r of releaseEmailCCVersionDRIs){ const k=String(r.version||'').trim(); if(!k) continue; const emails=dedupeTrim((r.emails||[]).map((s)=>String(s).trim()).filter(Boolean)); if(emails.length) v[k]=emails; } if(Object.keys(v).length) out.versionDRIs=v; return Object.keys(out).length?out:null; })(),
      emailSenderCC: (()=>{ const out={}; const cc=dedupeTrim(emailSenderCC); if(cc.length) out.defaultCC=cc; return Object.keys(out).length?out:null; })(),
      email: (()=>{ const out={}; const cc=dedupeTrim(emailCC), to=dedupeTrim(emailTo); if(cc.length) out.defaultCC=cc; if(to.length) out.defaultTo=to; const f=String(emailFrom||'').trim(); if(f) out.smtp={from:f}; return Object.keys(out).length?out:null; })(),
      genericEmailerCC: (()=>{ const out={}; const d=dedupeTrim(genericEmailerCCDefault), o=dedupeTrim(genericEmailerCCOptional); if(d.length) out.defaultCC=d; if(o.length) out.optionalCCRecipients=o; return Object.keys(out).length?out:null; })(),
      tcmsQiFallback: (()=>{ const out={}; for(const r of tcmsQiFallback){ const k=String(r.version||'').trim(); if(!k) continue; const n=Number(r.qi); if(!Number.isFinite(n)||n<0||n>100) continue; out[k]=Math.round(n); } return Object.keys(out).length?out:null; })(),
      companionTemplates: (()=>{ const out=[]; for(const r of companionTemplates){ const pk=String(r.projectKey||'').trim().toUpperCase(); if(!pk||!/^[A-Z][A-Z0-9_]+$/.test(pk)) continue; const tpl=String(r.summaryTpl||'').trim(); if(!tpl) continue; const rec={ id: String(r.id||`${pk.toLowerCase()}-${tpl.slice(0,18).toLowerCase().replace(/[^a-z0-9]+/g,'-')}`).trim()||pk.toLowerCase(), projectKey: pk, summaryTpl: tpl }; if(String(r.descriptionTpl||'').trim()) rec.descriptionTpl=String(r.descriptionTpl).trim(); if(String(r.issuetype||'').trim()) rec.issuetype=String(r.issuetype).trim(); if(r.fixVersionFromRelease) rec.fixVersionFromRelease=true; if(Array.isArray(r.labels) && r.labels.length) rec.labels=r.labels.map((s)=>String(s).trim()).filter(Boolean); if(String(r.priority||'').trim()) rec.priority=String(r.priority).trim(); out.push(rec); } return out.length?out:null; })(),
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
              <p style={{ fontSize: '12px', color: '#374151', margin: 0 }}>Standard — managed in Delivery Defaults (global). Gates, T-shirt, Roles, FY start month, Reserve % are not per-team editable. Companions below are universal SoT (read-only).</p>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '4px 0 0' }}>Source: <code>server/config/deliveryDefaults.json</code> via <code>GET /api/config/delivery-defaults</code> (fallback local <code>client/src/config/deliveryDefaults.js</code>).</p>
            </div>

            {/* A30 universal — companions are global SoT (read-only Standard chips, no per-team Add extra) */}
            <div style={{ marginBottom: '12px', border: '1px solid #e5e7eb', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Delivery Defaults — universal (Standard, read-only)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Global SoT: server/config/deliveryDefaults.json via GET /api/config/delivery-defaults. Per-team overrides removed (A30); empty = inherited.</p>
              <div style={{ marginBottom: '6px' }}><strong style={{ fontSize: '12px' }}>Companion Release Projects:</strong> <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px', marginLeft: '6px' }}>{STANDARD_RELEASE_COMPANIONS.map(k => <span key={k} style={readOnlyChip}>{k}</span>)}</span></div>
              <div style={{ marginBottom: '6px' }}><strong style={{ fontSize: '12px' }}>Gap Prefixes:</strong> <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px', marginLeft: '6px' }}>{STANDARD_GAP_PREFIXES.map(k => <span key={k} style={readOnlyChip}>{k}</span>)}</span></div>
              <div style={{ marginBottom: '6px' }}><strong style={{ fontSize: '12px' }}>Companion Component Projects:</strong> <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px', marginLeft: '6px' }}>{STANDARD_COMPANION_COMPONENT_PROJECTS.map(k => <span key={k} style={readOnlyChip}>{k}</span>)}</span></div>
              <div><strong style={{ fontSize: '12px' }}>Companion Disciplines:</strong> <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '4px', marginLeft: '6px' }}>{STANDARD_COMPANION_DISCIPLINES.map(d => <span key={d.projectKey} style={readOnlyChip}>{d.projectKey} ({d.hardGate})</span>)}</span></div>
            </div>

            {/* A15: Release gate dates — per-team date grid */}
            <div style={{ marginBottom: '12px', border: '1px solid #f59e0b', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Release Gate Dates — per-team (A15)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Each {`version: NDB-x.y`} + EC/CG/CC/PG/GA dates. Saved as teams[].releaseGateDates. Empty → banner “Release gate dates not configured — set them in Admin”.</p>
              {releaseGateDates.length===0 && <div style={{fontSize:'12px',color:'#92400e',background:'#fffbeb',border:'1px solid #fde68a',padding:'6px',borderRadius:'4px',marginBottom:'8px'}}>No gate dates configured — add a release version below.</div>}
              {releaseGateDates.map((r,i)=>(
                <div key={i} style={{display:'flex',gap:'6px',alignItems:'center',marginBottom:'6px',flexWrap:'wrap'}}>
                  <input aria-label={`Gate ${i} version`} style={{...input,flex:'0 0 120px'}} value={r.version} onChange={e=>setReleaseGateDates(p=>p.map((x,j)=>j===i?{...x,version:e.target.value}:x))} placeholder="NDB-3.0" />
                  <input type="date" aria-label={`Gate ${i} EC`} style={{...input,flex:'0 0 140px'}} value={r.ecDate} onChange={e=>setReleaseGateDates(p=>p.map((x,j)=>j===i?{...x,ecDate:e.target.value}:x))} placeholder="EC" title="EC" />
                  <input type="date" aria-label={`Gate ${i} CC`} style={{...input,flex:'0 0 140px'}} value={r.ccDate} onChange={e=>setReleaseGateDates(p=>p.map((x,j)=>j===i?{...x,ccDate:e.target.value}:x))} placeholder="CC" title="CC" />
                  <input type="date" aria-label={`Gate ${i} CG`} style={{...input,flex:'0 0 140px'}} value={r.cgDate} onChange={e=>setReleaseGateDates(p=>p.map((x,j)=>j===i?{...x,cgDate:e.target.value}:x))} placeholder="CG" title="CG" />
                  <input type="date" aria-label={`Gate ${i} PG`} style={{...input,flex:'0 0 140px'}} value={r.pgDate} onChange={e=>setReleaseGateDates(p=>p.map((x,j)=>j===i?{...x,pgDate:e.target.value}:x))} placeholder="PG" title="PG" />
                  <input type="date" aria-label={`Gate ${i} GA`} style={{...input,flex:'0 0 140px'}} value={r.gaDate} onChange={e=>setReleaseGateDates(p=>p.map((x,j)=>j===i?{...x,gaDate:e.target.value}:x))} placeholder="GA" title="GA" />
                  <button type="button" onClick={()=>setReleaseGateDates(p=>p.filter((_,j)=>j!==i))} style={button('#fee2e2','#991b1b')} aria-label={`Remove gate ${r.version}`}>×</button>
                </div>
              ))}
              <button type="button" onClick={()=>setReleaseGateDates(p=>[...p,{version:'',ecDate:'',ccDate:'',cgDate:'',pgDate:'',gaDate:''}])} style={button('#e0e7ff','#3730a3')}>+ Add release version</button>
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

            {/* OnCall (A19) — per-team onCallProject + reportDefaults; customfield_ + jiraBaseUrl stay global */}
            <div style={{ marginBottom: '12px', border: '1px solid #6ee7b7', borderRadius: '6px', padding: '10px', background: '#ecfdf5' }}>
              <label style={fieldLabel}>OnCall — per-team (A19)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Saved as teams[].oncall. Empty → defaults (OnCall project, no report defaults). Global customfield_* + jiraBaseUrl stay in oncallConfig.json.</p>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>OnCall Project</label><input style={onCallProjectError?inputError:input} value={onCallProject} onChange={(e)=>setOnCallProject(e.target.value.toUpperCase())} placeholder="ONCALL" />{onCallProjectError && <div style={fieldError}>{onCallProjectError}</div>}</div>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Report To (emails)</label><ChipInput value={oncallReportTo} onChange={setOncallReportTo} placeholder="Add email" suggestions={[]} /></div>
              <div><label style={{ fontSize: '12px', fontWeight: 500 }}>Report CC (emails)</label><ChipInput value={oncallReportCc} onChange={setOncallReportCc} placeholder="Add CC email" suggestions={[]} /></div>
            </div>

            {/* Dependency View (A17) — per-team */}
            <div style={{ marginBottom: '12px', border: '1px solid #fde68a', borderRadius: '6px', padding: '10px', background: '#fffbeb' }}>
              <label style={fieldLabel}>Dependency View — per-team (A17)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Missing → [] hide. ndbProjects defaults to homeProjects if empty. Saved as teams[].dependencyView.</p>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>NDB Projects (home for span)</label><ChipInput value={dependencyViewNdbProjects} onChange={setDependencyViewNdbProjects} placeholder="Add project e.g. ERA" suggestions={[]} /></div>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Releases</label><ChipInput value={dependencyViewReleases} onChange={setDependencyViewReleases} placeholder="Add release e.g. NDB-3.0" suggestions={[]} /></div>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Aligned Trains JSON</label><textarea rows={3} style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={dependencyViewAlignedTrains} onChange={(e)=>setDependencyViewAlignedTrains(e.target.value)} placeholder='{"NDB-3.0":{"train":"Kronos.1","trainSlug":"kronos.1"}}' /></div>
              <div><label style={{ fontSize: '12px', fontWeight: 500 }}>Project Span Hints JSON</label><textarea rows={3} style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={dependencyViewProjectSpanHints} onChange={(e)=>setDependencyViewProjectSpanHints(e.target.value)} placeholder='{"ndb":["ERA"],"nutanix":["ENG"],"global":[]}' /></div>
            </div>

            {/* CFD/CFI per-team (A20) — JSON editor for teams map; thresholds/customfields/jiraBaseUrl org-wide stays global */}
            <div style={{ marginBottom: '12px', border: '1px solid #fde68a', borderRadius: '6px', padding: '10px', background: '#fffbeb' }}>
              <label style={fieldLabel}>CFD/CFI — per-team (A20)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Per-team cfdcfi teams map: teams.* JSON. Saved as teams[].cfdcfi. Missing→{`{}`} (org-wide thresholds in cfdcfiConfig.json).</p>
              <textarea rows={4} style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={cfdcfiTeamsJson} onChange={(e)=>setCfdcfiTeamsJson(e.target.value)} placeholder='{"ndb": {}}' />
              {cfdcfiTeamsJson.trim() && (()=>{ try{ JSON.parse(cfdcfiTeamsJson); return null; } catch(e){ return <div style={fieldError}>Invalid JSON: {String(e.message)}</div>; } })()}
            </div>

            {/* Quality Loop per-team (A21) — products.* {jiraProjectsForVersions/releasePrefix/labelPrefix}; stages org-wide stay global */}
            <div style={{ marginBottom: '12px', border: '1px solid #a7f3d0', borderRadius: '6px', padding: '10px', background: '#ecfdf5' }}>
              <label style={fieldLabel}>Quality Loop — per-team (A21)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Each product: key (productId, lowercase) + Jira projects for versions + release/label prefixes. Saved as teams[].qualityLoop. Missing → {`{}`} banner; thresholds org-wide stay in qualityLoopConfig.json.</p>
              {qualityLoopProducts.map((r, idx)=>(
                <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' }}>
                  <input aria-label={`QualityLoop ${idx} key`} style={{ ...input, flex: '0 0 90px' }} value={r.key} onChange={e=>setQualityLoopProducts(p=>p.map((x,i)=>i===idx?{...x,key:e.target.value.toLowerCase()}:x))} placeholder="ndb" />
                  <div style={{ flex: '1 1 160px' }}><ChipInput value={r.jiraProjectsForVersions} onChange={v=>setQualityLoopProducts(p=>p.map((x,i)=>i===idx?{...x,jiraProjectsForVersions: v.map(s=>String(s).trim().toUpperCase()).filter(Boolean) }:x))} placeholder="ERA" suggestions={[]} /></div>
                  <input aria-label={`QualityLoop ${idx} releasePrefix`} style={{ ...input, flex: '0 0 100px' }} value={r.releasePrefix} onChange={e=>setQualityLoopProducts(p=>p.map((x,i)=>i===idx?{...x,releasePrefix:e.target.value}:x))} placeholder="NDB-" />
                  <input aria-label={`QualityLoop ${idx} labelPrefix`} style={{ ...input, flex: '0 0 100px' }} value={r.labelPrefix} onChange={e=>setQualityLoopProducts(p=>p.map((x,i)=>i===idx?{...x,labelPrefix:e.target.value.toLowerCase()}:x))} placeholder="ndb-" />
                  <input aria-label={`QualityLoop ${idx} displayName`} style={{ ...input, flex: '0 0 100px' }} value={r.displayName||''} onChange={e=>setQualityLoopProducts(p=>p.map((x,i)=>i===idx?{...x,displayName:e.target.value}:x))} placeholder="NDB" />
                  <button type="button" onClick={()=>setQualityLoopProducts(p=>p.filter((_,i)=>i!==idx))} style={button('#fee2e2','#991b1b')} aria-label={`Remove qualityLoop ${r.key}`}>×</button>
                </div>
              ))}
              <button type="button" onClick={()=>setQualityLoopProducts(p=>[...p,{key:'',jiraProjectsForVersions:[],releasePrefix:'',labelPrefix:'',displayName:''}])} style={button('#e0e7ff','#3730a3')}>+ Add product</button>
              {qualityLoopProducts.length===0 && <div style={{ fontSize: '11px', color: '#92400e', background:'#fffbeb', padding:'4px 8px', borderRadius:'4px', marginTop:'6px' }}>No Quality Loop products — banner “Quality Loop not configured — set in Admin”.</div>}
              {qualityLoopProducts.some(r=> r.releasePrefix && !/^[A-Z0-9\- ]+$/.test(r.releasePrefix)) && <div style={fieldError}>releasePrefix must be uppercase letters, numbers, hyphen, space</div>}
              {qualityLoopProducts.some(r=> r.labelPrefix && !/^[a-z0-9-]+$/.test(r.labelPrefix)) && <div style={fieldError}>labelPrefix must be lowercase letters, numbers, hyphen</div>}
            </div>

            {/* System-Test scale per-team (A22) — releases, carryPairs, stPulse.labels, teamCode */}
            <div style={{ marginBottom: '12px', border: '1px solid #fde68a', borderRadius: '6px', padding: '10px', background: '#fffbeb' }}>
              <label style={fieldLabel}>System-Test — per-team (A22)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Releases + carryPairs + stPulse labels + teamCode. Saved as teams[].systemTest. Missing→[] hide; anyRegressionJql stays global.</p>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Releases</label><ChipInput value={systemTestReleases} onChange={setSystemTestReleases} placeholder="Add release e.g. NDB-2.11" suggestions={[]} /></div>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Team Code (filter prefix)</label><input style={input} value={systemTestTeamCode} onChange={(e)=>setSystemTestTeamCode(e.target.value.toUpperCase())} placeholder="NDB" /></div>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>ST Pulse Labels</label><ChipInput value={systemTestStPulseLabels} onChange={setSystemTestStPulseLabels} placeholder="Add label e.g. system-test" suggestions={[]} /></div>
              <div><label style={{ fontSize: '12px', fontWeight: 500 }}>Carry Pairs JSON</label><textarea rows={3} style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={systemTestCarryPairsJson} onChange={(e)=>setSystemTestCarryPairsJson(e.target.value)} placeholder='[["NDB-2.10","NDB-2.11"]]' />{systemTestCarryPairsJson.trim() && (()=>{ try{ JSON.parse(systemTestCarryPairsJson); return null; } catch(e){ return <div style={fieldError}>Invalid JSON: {String(e.message)}</div>; }})()}</div>
            </div>

            {/* Capacity (Advanced) — hierarchy-gated (flag + leadership); gates/roles global */}
            <div style={{ marginBottom: '12px', border: '1px solid #a5b4fc', borderRadius: '6px', padding: '12px', background: '#eef2ff' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: 600 }}>Capacity Planning — per-team settings</span>
              </div>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '6px 0 0' }}>Hierarchy-gated (flag + leadership). Standard — managed in Delivery Defaults (global): FY start, Roles, T-shirt, Gates, Reserve %. Only demand/fields/KTLO/workstreams editable per-team.</p>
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

            <div style={{ marginBottom: '12px', border: '1px solid #dbeafe', borderRadius: '6px', padding: '10px', background: 'white' }}>
              <label style={fieldLabel}>Release Columns — per-team (A16)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Saved as teams[].releaseColumns. Banner shown when empty.</p>
              <div style={{ marginBottom: '8px' }}>
                <label htmlFor="release-default-version" style={{ fontSize: '12px', fontWeight: 500 }}>Default Release Version</label>
                <input id="release-default-version" list="release-version-opts" style={input} value={releaseDefaultVersion} onChange={(e) => setReleaseDefaultVersion(e.target.value)} placeholder="NDB-3.0" />
                <datalist id="release-version-opts">{releaseBaseFilters.map(r => <option key={r.version} value={r.version} />)}{releaseDefaultVersion && !releaseBaseFilters.some(r=>r.version===releaseDefaultVersion) ? <option value={releaseDefaultVersion} /> : null}</datalist>
              </div>
              <div style={{ marginBottom: '6px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Release Base Filters (version → JQL)</label>
                {releaseBaseFilters.map((r, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                    <input aria-label={`Release filter ${idx} version`} style={{ ...input, flex: '0 0 140px' }} value={r.version} onChange={(e) => setReleaseBaseFilters(prev => prev.map((x,i)=>i===idx?{...x,version:e.target.value}:x))} placeholder="NDB-3.0" />
                    <input aria-label={`Release filter ${idx} jql`} style={{ ...input, flex: '1 1 200px' }} value={r.filter} onChange={(e) => setReleaseBaseFilters(prev => prev.map((x,i)=>i===idx?{...x,filter:e.target.value}:x))} placeholder='filter=NDB-3.0-All' />
                    <button type="button" onClick={() => setReleaseBaseFilters(prev => prev.filter((_,i)=>i!==idx))} style={button('#fee2e2','#991b1b')}>×</button>
                  </div>
                ))}
                <button type="button" onClick={() => setReleaseBaseFilters(prev => [...prev, { version:'', filter:'' }])} style={button('#e0e7ff','#3730a3')}>+ Add filter</button>
              </div>
              {!releaseBaseFilters.length && !releaseDefaultVersion && <div style={{ fontSize: '11px', color: '#92400e', background:'#fffbeb', padding:'4px 8px', borderRadius:'4px', marginTop:'6px' }}>No release filters configured — release table will show banner and use default pattern.</div>}
            </div>

            <div style={{ marginBottom: '12px', border: '1px solid #bae6fd', borderRadius: '6px', padding: '10px', background: '#f0f9ff' }}>
              <label style={fieldLabel}>Release Email CC — per-team (A18)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Saved as teams[].releaseEmailCC. Missing → banner, never throw. defaultCC + mustFixLeadershipCC + versionDRIs map.</p>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Default CC</label><ChipInput value={releaseEmailCCDefault} onChange={setReleaseEmailCCDefault} placeholder="Add email e.g. ndb-exec@nutanix.com" suggestions={[]} /></div>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Must-Fix Leadership CC</label><ChipInput value={releaseEmailCCMustFix} onChange={setReleaseEmailCCMustFix} placeholder="Add leadership DL" suggestions={[]} /></div>
              <div><label style={{ fontSize: '12px', fontWeight: 500 }}>Version DRIs (version → emails)</label>
                {releaseEmailCCVersionDRIs.map((r, idx)=>(
                  <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap' }}>
                    <input aria-label={`DRI ${idx} version`} style={{ ...input, flex: '0 0 120px' }} value={r.version} onChange={e=>setReleaseEmailCCVersionDRIs(p=>p.map((x,i)=>i===idx?{...x,version:e.target.value}:x))} placeholder="NDB-3.0" />
                    <div style={{ flex: '1 1 200px' }}><ChipInput value={r.emails} onChange={v=>setReleaseEmailCCVersionDRIs(p=>p.map((x,i)=>i===idx?{...x,emails:v}:x))} placeholder="Add DRI email" suggestions={[]} /></div>
                    <button type="button" onClick={()=>setReleaseEmailCCVersionDRIs(p=>p.filter((_,i)=>i!==idx))} style={button('#fee2e2','#991b1b')}>×</button>
                  </div>
                ))}
                <button type="button" onClick={()=>setReleaseEmailCCVersionDRIs(p=>[...p,{version:'',emails:[]}])} style={button('#e0e7ff','#3730a3')}>+ Add DRI map</button>
              </div>
              {releaseEmailCCDefault.length===0 && releaseEmailCCMustFix.length===0 && releaseEmailCCVersionDRIs.length===0 && <div style={{ fontSize: '11px', color: '#92400e', background:'#fffbeb', padding:'4px 8px', borderRadius:'4px', marginTop:'6px' }}>No CC configured — banner “Release email CC not configured — set in Admin”.</div>}
            </div>

            <div style={{ marginBottom: '12px', border: '1px solid #bae6fd', borderRadius: '6px', padding: '10px', background: '#f0f9ff' }}>
              <label style={fieldLabel}>Email Sender CC — per-team (A24)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Saved as teams[].emailSenderCC. projectTeamFields org-wide stays global.</p>
              <ChipInput value={emailSenderCC} onChange={setEmailSenderCC} placeholder="Add leadership email" suggestions={[]} />
            </div>

            <div style={{ marginBottom: '12px', border: '1px solid #bae6fd', borderRadius: '6px', padding: '10px', background: '#f0f9ff' }}>
              <label style={fieldLabel}>Email — per-team (A23)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Saved as teams[].email. smtp.host global stays. defaultCC/defaultTo/smtp.from per-team.</p>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Default CC</label><ChipInput value={emailCC} onChange={setEmailCC} placeholder="Add CC email" suggestions={[]} /></div>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Default To</label><ChipInput value={emailTo} onChange={setEmailTo} placeholder="Add To email" suggestions={[]} /></div>
              <div><label style={{ fontSize: '12px', fontWeight: 500 }}>SMTP From</label><input style={input} value={emailFrom} onChange={e=>setEmailFrom(e.target.value)} placeholder="smtp.ndb.team@nutanix.com" /></div>
            </div>

            <div style={{ marginBottom: '12px', border: '1px solid #fed7aa', borderRadius: '6px', padding: '10px', background: '#fff7ed' }}>
              <label style={fieldLabel}>Generic Emailer CC — per-team (A25)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Saved as teams[].genericEmailerCC. Missing→banner. defaultCC + optionalCCRecipients. projectTeamFields org-wide stays in genericEmailerCCConfig.json.</p>
              <div style={{ marginBottom: '8px' }}><label style={{ fontSize: '12px', fontWeight: 500 }}>Default CC</label><ChipInput value={genericEmailerCCDefault} onChange={setGenericEmailerCCDefault} placeholder="Add email e.g. namratha.singh@nutanix.com" suggestions={[]} /></div>
              <div><label style={{ fontSize: '12px', fontWeight: 500 }}>Optional CC Recipients (chips)</label><ChipInput value={genericEmailerCCOptional} onChange={setGenericEmailerCCOptional} placeholder="Add username e.g. bharath" suggestions={[]} /></div>
              {genericEmailerCCDefault.length===0 && genericEmailerCCOptional.length===0 && <div style={{ fontSize: '11px', color: '#92400e', background:'#fffbeb', padding:'4px 8px', borderRadius:'4px', marginTop:'6px' }}>No Generic Emailer CC configured — banner “Generic Emailer CC not configured — set in Admin”.</div>}
            </div>

            <div style={{ marginBottom: '12px', border: '1px solid #fef3c7', borderRadius: '6px', padding: '10px', background: '#fffbeb' }}>
              <label style={fieldLabel}>TCMS QI Fallback — per-team (A27, dev-only offline)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Offline QI when TCMS unreachable (dev without VPN). Saved as teams[].tcmsQiFallback: {`{"NDB-3.0":91}`}. Hide when absent — QI shows “—”.</p>
              {tcmsQiFallback.map((r, idx)=>(
                <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                  <input aria-label={`QI fallback ${idx} version`} style={{ ...input, flex: '1 1 160px' }} value={r.version} onChange={(e)=>setTcmsQiFallback(prev=>prev.map((x,i)=>i===idx?{...x,version:e.target.value}:x))} placeholder="NDB-3.0" />
                  <input aria-label={`QI fallback ${idx} QI`} type="number" min={0} max={100} style={{ ...input, flex: '0 0 90px' }} value={r.qi} onChange={(e)=>setTcmsQiFallback(prev=>prev.map((x,i)=>i===idx?{...x,qi:e.target.value}:x))} placeholder="QI 0-100" />
                  <button type="button" onClick={()=>setTcmsQiFallback(prev=>prev.filter((_,i)=>i!==idx))} style={button('#fee2e2','#991b1b')} aria-label={`Remove QI fallback ${r.version}`}>×</button>
                </div>
              ))}
              <button type="button" onClick={()=>setTcmsQiFallback(prev=>[...prev,{version:'',qi:''}])} style={button('#e0e7ff','#3730a3')}>+ Add version → QI</button>
              {tcmsQiFallback.length===0 && <div style={{ fontSize: '11px', color: '#92400e', background:'#fffbeb', padding:'4px 8px', borderRadius:'4px', marginTop:'6px' }}>No QI fallback — banner “TCMS QI offline fallback not configured — hide when absent (shows —)”.</div>}
            </div>

            <div style={{ marginBottom: '12px', border: '1px solid #a7f3d0', borderRadius: '6px', padding: '10px', background: '#ecfdf5' }}>
              <label style={fieldLabel}>Companion Tickets — per-team (A28)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Templates use <code>{'{{version}}'}</code> (e.g. “NDB-3.1 — OS/OOB image check”). Saved as teams[].companionTemplates. Preview shows NDB-3.1 rendered. Empty → no companion tickets.</p>
              {companionTemplates.map((r, idx)=>(
                <div key={idx} style={{ border: '1px solid #d1fae5', borderRadius: '6px', padding: '8px', marginBottom: '6px', background: 'white' }}>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                    <input aria-label={`Companion ${idx} project`} style={{ ...input, flex: '0 0 110px' }} value={r.projectKey} onChange={(e)=>setCompanionTemplates(p=>p.map((x,i)=>i===idx?{...x,projectKey:e.target.value.toUpperCase()}:x))} placeholder="LBDR" />
                    <input aria-label={`Companion ${idx} summaryTpl`} style={{ ...input, flex: '1 1 220px' }} value={r.summaryTpl} onChange={(e)=>setCompanionTemplates(p=>p.map((x,i)=>i===idx?{...x,summaryTpl:e.target.value}:x))} placeholder="{{version}} — OS/OOB image check" />
                    <button type="button" onClick={()=>setCompanionTemplates(p=>p.filter((_,i)=>i!==idx))} style={button('#fee2e2','#991b1b')} aria-label={`Remove companion ${r.projectKey}`}>×</button>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', marginBottom: '4px' }}>
                    <input aria-label={`Companion ${idx} descriptionTpl`} style={{ ...input, flex: '1' }} value={r.descriptionTpl} onChange={(e)=>setCompanionTemplates(p=>p.map((x,i)=>i===idx?{...x,descriptionTpl:e.target.value}:x))} placeholder="Description template (optional, supports {{version}})" />
                    <input aria-label={`Companion ${idx} issuetype`} style={{ ...input, flex: '0 0 110px' }} value={r.issuetype} onChange={(e)=>setCompanionTemplates(p=>p.map((x,i)=>i===idx?{...x,issuetype:e.target.value}:x))} placeholder="Task" />
                  </div>
                  <div style={{ fontSize: '11px', color: '#065f46', background: '#ecfdf5', padding: '3px 6px', borderRadius: '4px' }}>Preview: {String(r.summaryTpl||'').replace(/\{\{version\}\}/g, 'NDB-3.1') || '—'}</div>
                </div>
              ))}
              <button type="button" onClick={()=>setCompanionTemplates(p=>[...p,{ id:'', projectKey:'', summaryTpl:'{{version}} — ', descriptionTpl:'', issuetype:'Task', fixVersionFromRelease:true, labels:[], priority:'' }])} style={button('#d1fae5','#065f46')}>+ Add companion template</button>
              {companionTemplates.length===0 && <div style={{ fontSize: '11px', color: '#92400e', background:'#fffbeb', padding:'4px 8px', borderRadius:'4px', marginTop:'6px' }}>No companion templates — Release Setup will show none (add per-team LBDR/LEG/etc. here).</div>}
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
            <div style={{ marginBottom: '12px', border: '1px solid #a7f3d0', borderRadius: '6px', padding: '10px', background: '#ecfdf5' }}>
              <label style={fieldLabel}>Leader Org — per-team (A26)</label>
              <p style={{ fontSize: '11px', color: '#6b7280', margin: '0 0 8px' }}>Org tree for SoS by Leader: {`{root, rootChain, leaders:[{id, displayName, matchNames, managers:[{displayName, reports:[]}]}]}`}. Saved as teams[].leaderOrg. Missing → banner “Leader org not configured — set in Admin”.</p>
              <textarea rows={6} style={{ ...input, fontFamily: 'monospace', fontSize: '12px' }} value={leaderOrgJson} onChange={(e)=>setLeaderOrgJson(e.target.value)} placeholder='{"root":"Ashish Mohindroo","rootChain":[],"leaders":[]}' />
              {leaderOrgJson.trim() && (()=>{ try{ JSON.parse(leaderOrgJson); return null; } catch(e){ return <div style={fieldError}>Invalid JSON: {String(e.message)}</div>; }})()}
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
