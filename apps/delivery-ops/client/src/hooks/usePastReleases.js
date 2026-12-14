/**
 * usePastReleases — fetch past releases for /release-quality
 * GET /api/past-releases?period=&value=&teamId=
 */
import { useState, useCallback, useEffect, useRef } from 'react';
import { authenticatedGet } from '../shared/services/apiService';

export function usePastReleases() {
  const [period, setPeriodState] = useState('overall');
  const [value, setValueState] = useState('');
  const [productId] = useState('ndb');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);
  const fetchedRef = useRef(false);

  const fetchData = useCallback(async (override) => {
    const p = override?.period ?? period;
    const v = override?.value ?? value;
    if (abortRef.current) abortRef.current.abort();
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const params = { period: p, teamId: productId };
      if (p !== 'overall' && v) params.value = v;
      const resp = await authenticatedGet('/api/past-releases', params, { ignoreFailureCooldown: true }, { signal: controller.signal });
      const payload = resp?.data?.data ?? resp?.data ?? resp;
      if (controller.signal.aborted) return;
      setData(payload);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err?.code === 'ERR_CANCELED' || String(err?.message || '').toLowerCase().includes('canceled')) {
        fetchedRef.current = false;
        return;
      }
      const msg = err?.response?.data?.error || err?.message || 'Failed to load past releases';
      setError(msg);
      setData(null);
      fetchedRef.current = false;
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [period, value, productId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const setPeriod = useCallback((p, v) => {
    const pp = String(p || 'overall').toLowerCase();
    const vv = pp === 'overall' ? '' : String(v || '');
    setPeriodState(pp);
    setValueState(vv);
    fetchedRef.current = false;
    // trigger fetch with new values directly to avoid stale closure
    setTimeout(() => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      const params = { period: pp, teamId: productId };
      if (pp !== 'overall' && vv) params.value = vv;
      authenticatedGet('/api/past-releases', params, { ignoreFailureCooldown: true }, { signal: controller.signal })
        .then((resp) => {
          if (controller.signal.aborted) return;
          setData(resp?.data?.data ?? resp?.data ?? resp);
          fetchedRef.current = true;
        })
        .catch((err) => {
          if (controller.signal.aborted) return;
          if (err?.code === 'ERR_CANCELED' || String(err?.message || '').toLowerCase().includes('canceled')) { fetchedRef.current = false; return; }
          setError(err?.response?.data?.error || err?.message || 'Failed to load past releases');
          setData(null);
          fetchedRef.current = false;
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 0);
  }, [productId]);
  return { data, loading, error, period, value, setPeriod, refresh: fetchData };
}
export default usePastReleases;
