import { useState, useCallback, useEffect, useRef } from 'react';
import { authenticatedGet, authenticatedPut, authenticatedPost } from '../shared/services/apiService';

const creds = () => ({
  jiraToken: localStorage.getItem('jiraToken') || '',
  username: localStorage.getItem('username') || localStorage.getItem('userEmail') || '',
});

export function useQualityLoop({ period, value, release, allowPartial } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  const fetchData = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      const p = period || 'overall';
      const params = { period: p };
      if (p !== 'overall' && value) params.value = value;
      if (release) params.release = release;
      if (allowPartial) params.allowPartial = '1';
      const resp = await authenticatedGet('/api/quality-loop', params, creds(), { signal: ctrl.signal, timeout: 120000, ignoreFailureCooldown: true });
      if (ctrl.signal.aborted) return;
      const payload = resp?.data?.data ?? resp?.data;
      setData(payload);
    } catch (e) {
      if (e.name === 'AbortError' || e.code === 'ERR_CANCELED' || String(e.message || '').toLowerCase().includes('canceled') || String(e.message || '').toLowerCase().includes('cancelled')) return;
      setError(e.response?.data?.error || e.message || 'Failed to load Quality Loop');
      setData(null);
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, [period, value, release, allowPartial]);

  useEffect(() => { fetchData(); return () => abortRef.current?.abort(); }, [fetchData]);

  const setManual = useCallback(async (month, payload) => {
    const resp = await authenticatedPut(`/api/quality-loop/manual/${month}`, payload, creds());
    return resp.data;
  }, []);

  const fetchPreview = useCallback(async (pp, vv) => {
    const resp = await authenticatedGet('/api/quality-loop/preview', { period: pp, value: vv }, creds());
    return resp.data;
  }, []);

  const publish = useCallback(async (pp, vv) => {
    const resp = await authenticatedPost(`/api/quality-loop/publish?period=${encodeURIComponent(pp)}&value=${encodeURIComponent(vv)}`, {}, creds());
    return resp.data;
  }, []);

  return { data, loading, error, refresh: fetchData, setManual, fetchPreview, publish };
}
export default useQualityLoop;
