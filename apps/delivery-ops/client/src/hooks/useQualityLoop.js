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
  const q = yearMode === 'CY' ? getCurrentCYQuarterValue(now) : getCurrentQuarterValue(now);
  const lastMonth = getLastClosedMonth(now);
  const qLabel = yearMode === 'CY' ? `CY ${q}` : q;
  return [
    { period: 'overall', value: '', label: 'Overall' },
    { period: 'year', value: yearVal, label: yearLabel },
    { period: 'quarter', value: q, label: qLabel },
    { period: 'month', value: lastMonth, label: monthLabel(lastMonth) },
  ];
}

// ── Cascading picker helpers ────────────────────────────────────────────────

export function getYearOptions(yearMode = 'FY', asOf = new Date()) {
  if (yearMode === 'CY') {
    const cy = asOf.getFullYear();
    const list = [];
    for (let y = cy - 4; y <= cy + 1; y++) {
      list.push({ value: String(y), label: `CY ${y}`, year: y, mode: 'CY' });
    }
    return list.reverse();
  }
  const y = asOf.getFullYear();
  const m = asOf.getMonth() + 1;
  const fyEnding = m >= 8 ? y + 1 : y;
  const list = [];
  for (let fy = fyEnding - 4; fy <= fyEnding + 1; fy++) {
    const yy = String(fy).slice(-2);
    const value = `FY${yy}`;
    list.push({ value, label: value, year: fy, mode: 'FY' });
  }
  return list.reverse();
}

export function getQuarterOptionsForYear(yearValue) {
  if (!yearValue) return [];
  const isFY = /^FY/i.test(String(yearValue).trim());
  const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
  if (isFY) {
    return quarters.map((q) => ({ value: `${yearValue}-${q}`, label: `${yearValue} ${q}`, quarter: q }));
  }
  const y = String(yearValue).replace(/^CY\s*/i, '').trim();
  return quarters.map((q) => ({ value: `${y}-${q}`, label: `CY ${y} ${q}`, quarter: q }));
}

export function getMonthsForQuarter(quarterValue) {
  if (!quarterValue) return [];
  if (/^FY/i.test(String(quarterValue).trim())) {
    const m = String(quarterValue).trim().match(/^FY(\d{2,4})-Q([1-4])$/i);
    if (!m) return [];
    const ending = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
    const starting = ending - 1;
    const q = `Q${m[2]}`;
    let months = [];
    if (q === 'Q1') months = [`${starting}-08`, `${starting}-09`, `${starting}-10`];
    else if (q === 'Q2') months = [`${starting}-11`, `${starting}-12`, `${starting + 1}-01`];
    else if (q === 'Q3') months = [`${starting + 1}-02`, `${starting + 1}-03`, `${starting + 1}-04`];
    else if (q === 'Q4') months = [`${starting + 1}-05`, `${starting + 1}-06`, `${starting + 1}-07`];
    return months.map((ym) => ({ value: ym, label: monthLabel(ym) }));
  }
  const m2 = String(quarterValue).trim().match(/^(?:CY\s*)?(\d{4})-Q([1-4])$/i);
  if (!m2) return [];
  const y = m2[1];
  const q = m2[2];
  let months = [];
  if (q === '1') months = [`${y}-01`, `${y}-02`, `${y}-03`];
  else if (q === '2') months = [`${y}-04`, `${y}-05`, `${y}-06`];
  else if (q === '3') months = [`${y}-07`, `${y}-08`, `${y}-09`];
  else if (q === '4') months = [`${y}-10`, `${y}-11`, `${y}-12`];
  return months.map((ym) => ({ value: ym, label: monthLabel(ym) }));
}

export function getMonthsForYear(yearValue) {
  if (!yearValue) return [];
  if (/^FY/i.test(String(yearValue).trim())) {
    const m = String(yearValue).trim().match(/^FY(\d{2,4})$/i);
    if (!m) return [];
    const ending = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
    const starting = ending - 1;
    const months = [];
    for (let mo = 8; mo <= 12; mo++) months.push(`${starting}-${String(mo).padStart(2, '0')}`);
    for (let mo = 1; mo <= 7; mo++) months.push(`${starting + 1}-${String(mo).padStart(2, '0')}`);
    return months.map((ym) => ({ value: ym, label: monthLabel(ym) }));
  }
  const y = String(yearValue).replace(/^CY\s*/i, '').trim();
  if (!/^\d{4}$/.test(y)) return [];
  const months = [];
  for (let mo = 1; mo <= 12; mo++) months.push(`${y}-${String(mo).padStart(2, '0')}`);
  return months.map((ym) => ({ value: ym, label: monthLabel(ym) }));
}

const YEAR_MODE_KEY = 'ql-yearMode';

const creds = () => ({
  jiraToken: localStorage.getItem('jiraToken') || '',
  username: localStorage.getItem('username') || localStorage.getItem('userEmail') || '',
});

export function useQualityLoop({ autoFetch = false } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultQuarter = getCurrentQuarterValue(new Date());
  const periodParam = searchParams.get('period') || 'quarter';
  const valueParam = searchParams.get('value') || defaultQuarter;
  const releaseParam = searchParams.get('release') || '';
  // yearMode persisted via query ?yearMode=CY|FY and localStorage
  const yearModeParamRaw = searchParams.get('yearMode');
  const storedYearMode = (() => { try { return localStorage.getItem(YEAR_MODE_KEY); } catch { return null; } })();
  const yearMode = yearModeParamRaw ? String(yearModeParamRaw).toUpperCase() : (storedYearMode && ['FY','CY'].includes(String(storedYearMode).toUpperCase()) ? String(storedYearMode).toUpperCase() : 'FY');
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

  const setYearMode = useCallback((mode) => {
    const m = String(mode || 'FY').toUpperCase() === 'CY' ? 'CY' : 'FY';
    try { localStorage.setItem(YEAR_MODE_KEY, m); } catch {}
    const next = new URLSearchParams(searchParams);
    next.set('yearMode', m);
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
    yearMode,
    setYearMode,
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
    getCurrentCYQuarterValue,
  };
}

export default useQualityLoop;
