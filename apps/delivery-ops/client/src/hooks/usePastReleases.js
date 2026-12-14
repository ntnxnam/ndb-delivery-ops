/**
 * usePastReleases — fetch past releases for /release-quality
 * GET /api/past-releases?period=&value=&teamId=
 * Bypass requestGate circuit by using native fetch (was blocked 30s after loop).
 */
import { useState, useEffect, useRef, useCallback } from 'react';

export function usePastReleases() {
  const [period, setPeriodState] = useState('overall');
  const [value, setValueState] = useState('');
  const productId = 'ndb';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  const fetchWith = useCallback(async (p, v) => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('jiraToken') || '';
      const username = localStorage.getItem('username') || localStorage.getItem('userEmail') || '';
      const qs = new URLSearchParams({ period: p, teamId: productId });
      if (p !== 'overall' && v) qs.set('value', v);
      const res = await fetch(`/api/past-releases?${qs.toString()}`, {
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'X-Username': username,
          'X-User-Email': username ? `${username}@nutanix.com` : '',
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || `HTTP ${res.status}`);
      }
      const j = await res.json();
      if (controller.signal.aborted) return;
      setData(j.data || j);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (String(err?.message || '').toLowerCase().includes('canceled')) return;
      setError(err?.message || 'Failed to load past releases');
      setData(null);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    fetchWith(period, value);
  }, [fetchWith, period, value]);

  const setPeriod = useCallback((p, v) => {
    const pp = String(p || 'overall').toLowerCase();
    const vv = pp === 'overall' ? '' : String(v || '');
    setPeriodState(pp);
    setValueState(vv);
  }, []);

  return { data, loading, error, period, value, setPeriod, refresh: () => fetchWith(period, value) };
}
export default usePastReleases;
