/**
 * useQualityLoop — one fetch per filter change, stable identities.
 * GET /api/quality-loop?period=overall|month|quarter|year&value=&release=&productId=
 * Uses authenticatedGet (localStorage jiraToken) — no localhost, product-agnostic.
 */
import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { authenticatedGet, authenticatedPut, authenticatedPost } from '../shared/services/apiService';
import { useTeam } from '../contexts/TeamContext';

function getLastClosedMonth(asOf = new Date()) {
  const d = new Date(asOf.getFullYear(), asOf.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getCurrentFYLabel(asOf = new Date()) {
  // Nutanix FY: Aug 1 start, FY labeled by ending year
  const y = asOf.getFullYear();
  const m = asOf.getMonth() + 1;
  // if month >=8, ending next year else this year
  const ending = m >= 8 ? y + 1 : y;
  return `FY${String(ending).slice(-2)}`;
}

function getCurrentQuarterValue(asOf = new Date()) {
  const y = asOf.getFullYear();
  const m = asOf.getMonth() + 1;
  let fyStart;
  let q;
  if (m >= 8 && m <= 10) { fyStart = y; q = 'Q1'; }
  else if (m === 11 || m === 12) { fyStart = y; q = 'Q2'; }
  else if (m === 1) { fyStart = y - 1; q = 'Q2'; }
  else if (m >= 2 && m <= 4) { fyStart = y - 1; q = 'Q3'; }
  else { fyStart = y - 1; q = 'Q4'; }
  const ending = fyStart + 1;
  return `FY${String(ending).slice(-2)}-${q}`;
}
// eslint-disable-next-line no-unused-vars -- retained for CY mode future use
function getCurrentCYQuarterValue(asOf = new Date()) {
  const y = asOf.getFullYear();
  const m = asOf.getMonth() + 1;
  const q = m <= 3 ? 'Q1' : m <= 6 ? 'Q2' : m <= 9 ? 'Q3' : 'Q4';
  return `${y}-${q}`;
}

function monthLabel(value) {
  if (!value) return '';
  const m = value.match(/^(\d{4})-(\d{2})$/);
  if (!m) return value;
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const idx = Number(m[2]) - 1;
  return `${names[idx]} ${m[1]}`;
}

export function getPeriodPills(yearMode = 'FY') {
  const now = new Date();
  const fy = getCurrentFYLabel(now);
  const cy = String(now.getFullYear());
  const yearVal = yearMode === 'CY' ? cy : fy;
  const yearLabel = yearMode === 'CY' ? `CY ${cy}` : fy;
  const q = getCurrentQuarterValue(now);
  const lastMonth = getLastClosedMonth(now);
  return [
    { period: 'overall', value: '', label: 'Overall' },
    { period: 'year', value: yearVal, label: yearLabel },
    { period: 'quarter', value: q, label: q },
    { period: 'month', value: lastMonth, label: monthLabel(lastMonth) },
  ];
}

const creds = () => ({
  jiraToken: localStorage.getItem('jiraToken') || '',
  username: localStorage.getItem('username') || localStorage.getItem('userEmail') || '',
});

export function useQualityLoop({ autoFetch = false } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const periodParam = searchParams.get('period') || 'overall';
  const valueParam = searchParams.get('value') || '';
  const releaseParam = searchParams.get('release') || '';
  const teamCtx = useTeam();
  const selectedTeamId = teamCtx?.selectedTeamId || '';
  const productId = (searchParams.get('productId') || selectedTeamId || '').trim().toLowerCase();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(autoFetch);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  const windowKey = useMemo(() => `${periodParam}|${valueParam}|${releaseParam}|${productId}`, [periodParam, valueParam, releaseParam, productId]);
  // Debounce windowKey 300ms to coalesce rapid TeamContext + period/value churn (prevents ERR_ABORTED storm)
  const [debouncedWindowKey, setDebouncedWindowKey] = useState(windowKey);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedWindowKey(windowKey), 300);
    return () => clearTimeout(t);
  }, [windowKey]);

  const setPeriod = useCallback((period, value) => {
    const next = new URLSearchParams(searchParams);
    const p = String(period || 'overall').toLowerCase();
    if (p === 'overall') {
      next.delete('value');
      next.set('period', 'overall');
    } else {
      next.set('period', p);
      if (value) next.set('value', value);
      else next.delete('value');
    }
    setSearchParams(next, { replace: false });
  }, [searchParams, setSearchParams]);

  const setRelease = useCallback((release) => {
    const next = new URLSearchParams(searchParams);
    if (!release) next.delete('release');
    else next.set('release', release);
    setSearchParams(next, { replace: false });
  }, [searchParams, setSearchParams]);

  const clearRelease = useCallback(() => setRelease(''), [setRelease]);

  const toggleRelease = useCallback((release) => {
    if (releaseParam === release) clearRelease();
    else setRelease(release);
  }, [releaseParam, clearRelease, setRelease]);

  const fetchData = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const baseParams = { period: periodParam };
      if (periodParam !== 'overall' && valueParam) baseParams.value = valueParam;
      if (releaseParam) baseParams.release = releaseParam;
      if (productId) baseParams.productId = productId;
      // Parallelize 4 section calls to avoid 30s timeout on one-shot (100+ JIRA counts)
      const sections = ['stages', 'trend', 'releases', 'scorecard'];
      const calls = sections.map(sec => authenticatedGet('/api/quality-loop', { ...baseParams, sections: sec }, creds(), { signal: controller.signal }).then(r => r?.data?.data ?? r?.data ?? r).catch(e => { if (e?.code === 'ERR_CANCELED' || String(e?.message||'').toLowerCase().includes('canceled')) throw e; return null; }));
      const [stagesRes, trendRes, releasesRes, scorecardRes] = await Promise.all(calls);
      if (controller.signal.aborted) return;
      // Selective merge — avoid later empty arrays wiping earlier data
      const merged = {
        window: (stagesRes || trendRes || releasesRes || scorecardRes)?.window || { period: periodParam, value: valueParam, label: periodParam },
      };
      if (stagesRes) {
        if (stagesRes.stages) merged.stages = stagesRes.stages;
        if (stagesRes.storyLine) merged.storyLine = stagesRes.storyLine;
        if (stagesRes.config) merged.config = stagesRes.config;
        if (stagesRes.salesforce) merged.salesforce = stagesRes.salesforce;
        if (stagesRes.highlights !== undefined) merged.highlights = stagesRes.highlights;
        if (stagesRes.window) merged.window = stagesRes.window;
        if (stagesRes.releases) merged.releases = stagesRes.releases;
        if (stagesRes.scorecard) merged.scorecard = stagesRes.scorecard;
      }
      if (trendRes) {
        if (trendRes.trend !== undefined) merged.trend = trendRes.trend;
        if (trendRes.burndown !== undefined) merged.burndown = trendRes.burndown;
        if (trendRes.gaMarkers) merged.gaMarkers = trendRes.gaMarkers;
        if (!merged.storyLine && trendRes.storyLine) merged.storyLine = trendRes.storyLine;
        if (!merged.config && trendRes.config) merged.config = trendRes.config;
        if (!merged.window?.label && trendRes.window) merged.window = trendRes.window;
      }
      if (releasesRes) {
        if (releasesRes.releases) merged.releases = releasesRes.releases;
        if (releasesRes.fixedIn) merged.fixedIn = releasesRes.fixedIn;
        if (!merged.storyLine && releasesRes.storyLine) merged.storyLine = releasesRes.storyLine;
        if (!merged.config && releasesRes.config) merged.config = releasesRes.config;
      }
      if (scorecardRes) {
        if (scorecardRes.scorecard) merged.scorecard = scorecardRes.scorecard;
        if (!merged.stages && scorecardRes.stages) merged.stages = scorecardRes.stages;
        if (!merged.salesforce && scorecardRes.salesforce) merged.salesforce = scorecardRes.salesforce;
        if (scorecardRes.highlights !== undefined && merged.highlights === undefined) merged.highlights = scorecardRes.highlights;
        if (!merged.config && scorecardRes.config) merged.config = scorecardRes.config;
        if (!merged.storyLine && scorecardRes.storyLine) merged.storyLine = scorecardRes.storyLine;
        if (!merged.window?.label && scorecardRes.window) merged.window = scorecardRes.window;
      }
      // If essential data missing, fallback to single-shot (for backward compat)
      if (!merged.stages || !merged.window) {
        const resp = await authenticatedGet('/api/quality-loop', baseParams, creds(), { signal: controller.signal });
        const payload = resp?.data?.data ?? resp?.data ?? resp;
        if (controller.signal.aborted) return;
        setData(payload);
        return;
      }
      setData(merged);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err?.code === 'ERR_CANCELED' || String(err?.message || '').toLowerCase().includes('canceled') || String(err).toLowerCase().includes('canceled') || String(err?.message || '').toLowerCase().includes('cancelled')) return;
      const msg = err?.response?.data?.error || err?.message || 'Failed to load Quality Loop';
      setError(msg);
      setData(null);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [periodParam, valueParam, releaseParam, productId]);

  useEffect(() => {
    if (!autoFetch) return;
    fetchData();
    return () => { if (abortRef.current) abortRef.current.abort(); };
  }, [fetchData, debouncedWindowKey, autoFetch]);

  const refresh = useCallback(() => fetchData(), [fetchData]);

  // Publish preview
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const [publishResult, setPublishResult] = useState(null);
  const [publishLoading, setPublishLoading] = useState(false);
  const [publishError, setPublishError] = useState(null);

  const fetchPreview = useCallback(async () => {
    if (!['month', 'quarter'].includes(periodParam) || !valueParam || releaseParam) {
      setPreviewError('Publishing is available for a month or a quarter.');
      return;
    }
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const params = { period: periodParam, value: valueParam };
      const resp = await authenticatedGet('/api/quality-loop/preview', params, creds());
      setPreview(resp?.data ?? resp);
    } catch (e) {
      setPreviewError(e?.response?.data?.error || e.message);
    } finally {
      setPreviewLoading(false);
    }
  }, [periodParam, valueParam, releaseParam]);

  const publish = useCallback(async () => {
    if (!preview) return;
    setPublishLoading(true);
    setPublishError(null);
    try {
      const resp = await authenticatedPost(`/api/quality-loop/publish?period=${encodeURIComponent(periodParam)}&value=${encodeURIComponent(valueParam)}`, {}, creds());
      // fallback: build url with params query
      const payload = resp?.data ?? resp;
      setPublishResult(payload);
      return payload;
    } catch (e) {
      const msg = e?.response?.data?.error || e?.message || 'Publish failed';
      setPublishError(msg);
      throw e;
    } finally {
      setPublishLoading(false);
    }
  }, [preview, periodParam, valueParam]);

  const resetPreview = useCallback(() => {
    setPreview(null);
    setPreviewError(null);
    setPublishResult(null);
    setPublishError(null);
    setPreviewLoading(false);
    setPublishLoading(false);
  }, []);

  // Manual save for Salesforce
  const saveManual = useCallback(async (month, value) => {
    const resp = await authenticatedPut(`/api/quality-loop/manual/${encodeURIComponent(month)}`, { value }, creds());
    // refresh data to recompute status
    await fetchData();
    return resp;
  }, [fetchData]);

  const saveHighlight = useCallback(async (month, highlight) => {
    await authenticatedPut(`/api/quality-loop/manual/${encodeURIComponent(month)}`, { highlight }, creds());
    await fetchData();
  }, [fetchData]);

  return {
    data,
    loading,
    error,
    period: periodParam,
    value: valueParam,
    release: releaseParam,
    setPeriod,
    setRelease,
    clearRelease,
    toggleRelease,
    refresh,
    // publish
    preview,
    previewLoading,
    previewError,
    publishResult,
    publishLoading,
    publishError,
    fetchPreview,
    publish,
    resetPreview,
    saveManual,
    saveHighlight,
    getLastClosedMonth,
    getCurrentFYLabel,
    getCurrentQuarterValue,
  };
}

export default useQualityLoop;
