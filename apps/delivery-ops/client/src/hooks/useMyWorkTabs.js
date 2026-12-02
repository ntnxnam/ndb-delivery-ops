import { useEffect, useState, useCallback } from 'react';
import { authenticatedGet } from '../shared/services/apiService';
import { adminAuth } from './useTeamAdmin';

const PILL_DEFS = [
  { id: 'assignee', label: 'Assignee' },
  { id: 'reporter', label: 'Reporter' },
  { id: 'qa', label: 'QA' },
  { id: 'all-roles', label: 'All my roles' },
  { id: 'org', label: 'My org' },
  { id: 'dept', label: 'Dept' },
  { id: 'components_lead', label: 'Components I lead' },
  { id: 'components_managed', label: 'Components my leads own' },
];

const MINE_IDS = ['assignee', 'reporter', 'qa', 'all-roles'];

export default function useMyWorkTabs(teamId) {
  const [role, setRole] = useState('ic');
  const [source, setSource] = useState('ic');
  const [activeTab, setActiveTab] = useState('assignee');
  const [pills, setPills] = useState(PILL_DEFS.map((p) => ({ ...p, count: null })));
  const [cards, setCards] = useState([]);
  const [storyLine, setStoryLine] = useState('');
  const [kpiCards, setKpiCards] = useState([]);
  const [buckets, setBuckets] = useState(null);
  const [orgGroups, setOrgGroups] = useState([]);
  const [deptGroups, setDeptGroups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const roleRes = await authenticatedGet(`/api/my-work/resolve-role?teamId=${encodeURIComponent(teamId)}`, {}, adminAuth());
      const r = roleRes.data || {};
      setRole(r.role || 'ic'); setSource(r.source || 'ic');
      // distinct orgGroups vs deptGroups per FAIL 14: org=own, dept=child orgGroups (or fallback own)
      setOrgGroups(r.orgGroups || []);
      setDeptGroups(r.deptGroups || r.orgGroups || []);
      const defaultTab = r.role === 'ic' ? 'assignee' : r.role === 'manager' ? 'all-roles' : 'org';
      if (!activeTab) setActiveTab(defaultTab);
      // role-aware pill filtering: IC sees only MINE (per PM + UX review for namratha.singh)
      const visibleDefs = r.role === 'ic' ? PILL_DEFS.filter((p) => MINE_IDS.includes(p.id)) : PILL_DEFS;
      // fetch pill counts in parallel (capped implicitly by server 5m cache)
      const pillResults = await Promise.all(visibleDefs.map(async (p) => {
        try {
          const res = await authenticatedGet(`/api/my-work/tab?teamId=${encodeURIComponent(teamId)}&tab=${encodeURIComponent(p.id)}`, {}, adminAuth());
          return { ...p, count: res.data?.total ?? 0, jql: res.data?.jql || '' };
        } catch { return { ...p, count: 0, jql: '' }; }
      }));
      setPills(pillResults);
      // sanitize activeTab for IC (hide MY PEOPLE): if active is outside visibleDefs, fall back to defaultTab
      const rawActive = activeTab || defaultTab;
      const active = r.role === 'ic' && !MINE_IDS.includes(rawActive) ? defaultTab : rawActive;
      // cards for active pill — mock mapping to status cards per approval sheet
      const statusCards = ['open','in_progress','tbv','overdue','stale'];
      const cardResults = await Promise.all(statusCards.map(async (card) => {
        try {
          const res = await authenticatedGet(`/api/my-work/tab?teamId=${encodeURIComponent(teamId)}&tab=${encodeURIComponent(active)}&card=${card}`, {}, adminAuth());
          return { id: card, label: card, count: res.data?.total ?? 0, jql: res.data?.jql || '', hint: card, issuesSample: res.data?.issuesSample || [] };
        } catch { return { id: card, label: card, count: 0, jql: '', hint: card }; }
      }));
      // prepend "Assigned to you directly" for leaders
      if (r.role === 'leader' || r.role === 'org-leader') {
        try {
          const directRes = await authenticatedGet(`/api/my-work/tab?teamId=${encodeURIComponent(teamId)}&tab=direct`, {}, adminAuth());
          cardResults.unshift({ id: 'direct', label: 'Assigned to you directly', count: directRes.data?.total ?? 0, jql: directRes.data?.jql || '', hint: (directRes.data?.total ?? 0) > 0 ? 'Check whether these should be delegated' : 'Nothing assigned to you directly' });
        } catch {}
      }
      setCards(cardResults);
      const total = pillResults.find((p) => p.id === (r.role === 'ic' ? 'assignee' : 'org'))?.count ?? 0;
      setStoryLine(total ? `You have ${total} open in ${active}.` : 'No open items in this scope.');
      // After cards: fetch KPI + release buckets — tab determines server-side org vs dept groups (distinct per FAIL 14)
      try {
        const kpiRes = await authenticatedGet(`/api/my-work/kpi-cards?teamId=${encodeURIComponent(teamId)}&tab=${encodeURIComponent(active)}`, {}, adminAuth());
        setKpiCards(kpiRes.data?.kpis || []);
      } catch { setKpiCards([]); }
      try {
        const bRes = await authenticatedGet(`/api/my-work/release-buckets?teamId=${encodeURIComponent(teamId)}&tab=${encodeURIComponent(active)}`, {}, adminAuth());
        setBuckets(bRes.data?.buckets || null);
      } catch { setBuckets(null); }
    } catch (e) { setError(e.message || 'Failed to load My Work'); } finally { setLoading(false); }
  }, [teamId, activeTab]);

  useEffect(() => { load(); }, [load]);

  return { role, source, orgGroups, deptGroups, pills, activeTab, setActiveTab, cards, kpiCards, buckets, storyLine, loading, error, reload: load };
}
