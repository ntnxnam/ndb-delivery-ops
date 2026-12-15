import { useState, useCallback } from 'react';
import { authenticatedGet, getApiBase } from '../shared/services/apiService';

const API_BASE = getApiBase();

export function useComponentReport(teamId) {
  const [componentList, setComponentList] = useState([]);
  const [componentListLoading, setComponentListLoading] = useState(false);
  const [componentListError, setComponentListError] = useState(null);
  const [selectedComponent, setSelectedComponent] = useState(null);

  const [availableReleases, setAvailableReleases] = useState([]);
  const [selectedReleases, setSelectedReleases] = useState(new Set());

  const [healthData, setHealthData] = useState(null);
  const [actionItems, setActionItems] = useState([]);
  const [tabData, setTabData] = useState(null);
  const [tabDataLoading, setTabDataLoading] = useState(false);
  const [tabDataError, setTabDataError] = useState(null);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [drill, setDrill] = useState(null);

  const fetchComponents = useCallback(async (forceRefresh = false) => {
    if (!teamId) return;
    setComponentListLoading(true);
    setComponentListError(null);
    try {
      const qp = new URLSearchParams();
      if (teamId) qp.set('team', teamId);
      if (forceRefresh) qp.set('refresh', 'true');
      const qs = qp.toString() ? `?${qp.toString()}` : '';
      const url = `${API_BASE}/api/component/list${qs}`;
      const res = await authenticatedGet(url, { productId: teamId });
      const list = res.data?.components || [];
      setComponentList(list);
      if (list.length > 0 && !selectedComponent) {
        setSelectedComponent((prev) => prev || list[0].name);
      }
    } catch (err) {
      setComponentListError(err.message || 'Failed to load components');
    } finally {
      setComponentListLoading(false);
    }
  }, [teamId, selectedComponent]);

  const fetchReportData = useCallback(() => {
    if (!selectedComponent) return;
    setTabDataLoading(true);
    setTabDataError(null);
    setTabData(null);
    setHealthData(null);
    setActionItems([]);
    setFetchedAt(null);
    setDrill(null);

    const teamQs = teamId ? `&team=${encodeURIComponent(teamId)}` : '';
    Promise.all([
      authenticatedGet(`${API_BASE}/api/component/health?component=${encodeURIComponent(selectedComponent)}${teamQs}`),
      authenticatedGet(`${API_BASE}/api/component/data?component=${encodeURIComponent(selectedComponent)}${teamQs}`),
      authenticatedGet(`${API_BASE}/api/component/kpi-breakdown?component=${encodeURIComponent(selectedComponent)}${teamQs}`),
    ])
      .then(([healthRes, dataRes, kpiRes]) => {
        setHealthData(healthRes.data?.health || healthRes.data || null);
        setActionItems(healthRes.data?.actions || []);
        const dataPayload = dataRes.data || null;
        if (kpiRes.data) {
          if (dataPayload) {
            dataPayload.kpiBreakdown = kpiRes.data.kpis || kpiRes.data || [];
            dataPayload.labelPrefix = kpiRes.data.labelPrefix || null;
            dataPayload.jiraBaseUrl = kpiRes.data.jiraBaseUrl || null;
          }
        }
        setTabData(dataPayload);
        setFetchedAt(new Date());
        const releases = dataPayload?.availableReleases || [];
        setAvailableReleases(releases);
        setSelectedReleases((prev) => (prev.size === 0 ? new Set(releases) : prev));
      })
      .catch((err) => setTabDataError(err.message || 'Failed to load report'))
      .finally(() => setTabDataLoading(false));
  }, [selectedComponent, teamId]);

  const toggleRelease = useCallback((name) => {
    setSelectedReleases((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  return {
    componentList,
    componentListLoading,
    componentListError,
    selectedComponent,
    setSelectedComponent,
    availableReleases,
    selectedReleases,
    setSelectedReleases,
    toggleRelease,
    healthData,
    actionItems,
    tabData,
    tabDataLoading,
    tabDataError,
    fetchedAt,
    drill,
    setDrill,
    fetchComponents,
    fetchReportData,
  };
}
