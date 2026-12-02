import { useState, useCallback, useEffect, useRef } from 'react';
import { authenticatedGet, authenticatedPut, authenticatedPost } from '../shared/services/apiService';
import { useAuth } from '../auth/hooks/useAuth';

const credsFromAuth = (auth) => ({
  jiraToken: auth?.jiraToken || localStorage.getItem('jiraToken') || '',
  username: auth?.user?.username || auth?.username || localStorage.getItem('username') || localStorage.getItem('userEmail') || '',
});

export function useQualityLoop({ period, value, release, allowPartial } = {}) {
  const auth = useAuth();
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
      const resp = await authenticatedGet('/api/quality-loop', params, credsFromAuth(auth), { signal: ctrl.signal, timeout: 120000 });
      if (ctrl.signal.aborted) return;
      setData(resp.data);
    } catch (e) {
      if (e.name === 'AbortError' || e.code === 'ERR_CANCELED' || String(e.message || '').toLowerCase().includes('canceled') || String(e.message || '').toLowerCase().includes('cancelled')) return;
      setError(e.response?.data?.error || e.message || 'Failed to load Quality Loop');
      setData(null);
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, [period, value, release, allowPartial, auth]);

  useEffect(() => { fetchData(); return () => abortRef.current?.abort(); }, [fetchData]);

  const setManual = useCallback(async (month, payload) => {
    const resp = await authenticatedPut(`/api/quality-loop/manual/${month}`, payload, credsFromAuth(auth));
    return resp.data;
  }, [auth]);

  const fetchPreview = useCallback(async (pp, vv) => {
    const resp = await authenticatedGet('/api/quality-loop/preview', { period: pp, value: vv }, credsFromAuth(auth));
    return resp.data;
  }, [auth]);

  const publish = useCallback(async (pp, vv) => {
    const resp = await authenticatedPost(`/api/quality-loop/publish?period=${encodeURIComponent(pp)}&value=${encodeURIComponent(vv)}`, {}, credsFromAuth(auth));
    return resp.data;
  }, [auth]);

  return { data, loading, error, refresh: fetchData, setManual, fetchPreview, publish };
}
export default useQualityLoop;
