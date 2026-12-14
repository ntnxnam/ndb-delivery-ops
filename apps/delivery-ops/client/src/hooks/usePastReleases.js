/**
 * usePastReleases — fetch past releases for /release-quality
 * GET /api/past-releases?period=&value=&teamId=
 */
import { useState, useCallback, useEffect, useRef } from 'react';
import { authenticatedGet } from '../shared/services/apiService';

export function usePastReleases() {
  const [period] = useState('overall');
  const [value] = useState('');
  const [productId] = useState('ndb');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);
  const fetchedRef = useRef(false);

  const fetchData = useCallback(async () => {
    if (fetchedRef.current && !loading) {
      // allow retry via refresh
    }
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const params = { period, teamId: productId };
      if (period !== 'overall' && value) params.value = value;
      const resp = await authenticatedGet('/api/past-releases', params, { ignoreFailureCooldown: true }, { signal: controller.signal });
      const payload = resp?.data?.data ?? resp?.data ?? resp;
      if (controller.signal.aborted) return;
      setData(payload);
      fetchedRef.current = true;
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err?.code === 'ERR_CANCELED' || String(err?.message || '').toLowerCase().includes('canceled')) return;
      const msg = err?.response?.data?.error || err?.message || 'Failed to load past releases';
      setError(msg);
      setData(null);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [period, value, productId, loading]);

  useEffect(() => {
    const token = localStorage.getItem('jiraToken');
    if (!token) {
      const t = setTimeout(fetchData, 800);
      return () => clearTimeout(t);
    }
    fetchData();
  }, [fetchData]);

  const setPeriod = useCallback(() => {}, []);
  return { data, loading, error, period, value, setPeriod, refresh: fetchData };
}
export default usePastReleases;
