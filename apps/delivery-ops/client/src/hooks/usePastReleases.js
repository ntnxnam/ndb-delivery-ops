/**
 * usePastReleases — fetch past releases for /release-quality
 * GET /api/past-releases?period=&value=&teamId=
 * Reuses QualityLoop period semantics (getPeriodPills + picker).
 */
import { useState, useCallback, useEffect, useRef } from 'react';
import { authenticatedGet } from '../shared/services/apiService';
import { useTeam } from '../contexts/TeamContext';

export function usePastReleases() {
  const teamCtx = useTeam();
  const selectedTeamId = teamCtx?.selectedTeamId || '';
  const urlParams = new URLSearchParams(window.location.search);
  const period = urlParams.get('prPeriod') || 'overall';
  const value = urlParams.get('prValue') || '';
  const productId = (urlParams.get('productId') || selectedTeamId || 'ndb').trim().toLowerCase();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  const setPeriod = useCallback((p, v) => {
    const url = new URL(window.location.href);
    const pp = String(p || 'overall').toLowerCase();
    if (pp === 'overall') {
      url.searchParams.delete('prValue');
      url.searchParams.set('prPeriod', 'overall');
    } else {
      url.searchParams.set('prPeriod', pp);
      if (v) url.searchParams.set('prValue', v);
      else url.searchParams.delete('prValue');
    }
    window.history.pushState({}, '', url.toString());
    // force reload so useEffect sees new URL
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, []);

  const fetchData = useCallback(async () => {
    console.log('[PastReleases] fetchData', { period, value, productId });
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const params = { period };
      if (period !== 'overall' && value) params.value = value;
      if (productId) params.teamId = productId;
      console.log('[PastReleases] GET /api/past-releases', params);
      const resp = await authenticatedGet('/api/past-releases', params, {}, { signal: controller.signal });
      const payload = resp?.data?.data ?? resp?.data ?? resp;
      if (controller.signal.aborted) return;
      setData(payload);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err?.code === 'ERR_CANCELED' || String(err?.message || '').toLowerCase().includes('canceled')) return;
      const msg = err?.response?.data?.error || err?.message || 'Failed to load past releases';
      setError(msg);
      setData(null);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [period, value, productId]);

  useEffect(() => {
    const token = localStorage.getItem('jiraToken');
    if (!token) {
      const t = setTimeout(() => fetchData(), 600);
      return () => clearTimeout(t);
    }
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (selectedTeamId) fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTeamId]);

  return { data, loading, error, period, value, setPeriod, refresh: fetchData };
}

export default usePastReleases;
