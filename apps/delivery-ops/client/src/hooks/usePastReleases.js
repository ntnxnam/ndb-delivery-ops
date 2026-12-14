/**
 * usePastReleases — fetch past releases for /release-quality
 * GET /api/past-releases?period=&value=&teamId=
 * Reuses QualityLoop period semantics (getPeriodPills + picker).
 */
import { useState, useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { authenticatedGet } from '../shared/services/apiService';
import { useTeam } from '../contexts/TeamContext';

export function usePastReleases() {
  const [searchParams, setSearchParams] = useSearchParams();
  const teamCtx = useTeam();
  const selectedTeamId = teamCtx?.selectedTeamId || '';

  // Reuse same query keys as QualityLoop but namespaced to avoid collision?
  // We use prPeriod / prValue to keep QualityLoop filters independent.
  const period = searchParams.get('prPeriod') || 'overall';
  const value = searchParams.get('prValue') || '';
  const productId = (searchParams.get('productId') || selectedTeamId || '').trim().toLowerCase();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  const setPeriod = useCallback((p, v) => {
    const next = new URLSearchParams(searchParams);
    const pp = String(p || 'overall').toLowerCase();
    if (pp === 'overall') {
      next.delete('prValue');
      next.set('prPeriod', 'overall');
    } else {
      next.set('prPeriod', pp);
      if (v) next.set('prValue', v);
      else next.delete('prValue');
    }
    setSearchParams(next, { replace: false });
  }, [searchParams, setSearchParams]);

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
    fetchData();
    return () => { if (abortRef.current) abortRef.current.abort(); };
  }, [fetchData]);

  return { data, loading, error, period, value, setPeriod, refresh: fetchData };
}

export default usePastReleases;
