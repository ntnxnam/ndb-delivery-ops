/**
 * useDeferredInsights — Deferred Insights dashboard (KPI section).
 * GET /api/deferred-insights/insights?teamId=&releases=&priority=&component=
 * POST /api/deferred-insights/insights/refresh  (bypass cache)
 */
<<<<<<< HEAD
import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
=======
import { useState, useCallback, useEffect, useRef } from 'react';
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
import { authenticatedGet, authenticatedPost } from '../shared/services/apiService';

const creds = () => ({
  jiraToken: localStorage.getItem('jiraToken') || '',
  username: localStorage.getItem('username') || localStorage.getItem('userEmail') || '',
});

<<<<<<< HEAD
export function useDeferredInsights(teamId, { releases } = {}) {
=======
export function useDeferredInsights(teamId, { releases, priority, component } = {}) {
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

<<<<<<< HEAD
  const releasesKey = useMemo(() => (Array.isArray(releases) ? releases.join(',') : String(releases || '')), [releases]);
=======
  const releasesKey = Array.isArray(releases) ? releases.join(',') : String(releases || '');
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))

  const load = useCallback(async ({ force = false } = {}) => {
    if (!teamId) {
      setData(null);
      setLoading(false);
      setError(null);
      return;
    }
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const params = { teamId };
<<<<<<< HEAD
      if (releasesKey) params.releases = releasesKey;
      let resp;
      if (force) {
        resp = await authenticatedPost('/api/deferred-insights/insights/refresh', { teamId, releases: params.releases }, creds(), { timeout: 180000, signal: controller.signal });
=======
      if (releases && (Array.isArray(releases) ? releases.length : String(releases).trim())) {
        params.releases = Array.isArray(releases) ? releases.join(',') : String(releases);
      }
      if (priority) params.priority = priority;
      if (component) params.component = component;
      let resp;
      if (force) {
        resp = await authenticatedPost('/api/deferred-insights/insights/refresh', { teamId, releases: params.releases, priority, component }, creds(), { timeout: 180000, signal: controller.signal });
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
      } else {
        resp = await authenticatedGet('/api/deferred-insights/insights', params, creds(), { timeout: 180000, signal: controller.signal });
      }
      if (controller.signal.aborted) return;
<<<<<<< HEAD
      // Server returns {success:true, ...dashboard} (spread) — handle both old nested {success:true, data:dashboard} and new spread
      const payload = resp?.data?.data || resp?.data || resp;
      setData(payload);
=======
      setData(resp.data || resp);
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED' || controller.signal.aborted) return;
      setData(null);
      setError(err.response?.data?.error || err.message || 'Failed to load Deferred Insights');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
<<<<<<< HEAD
  }, [teamId, releasesKey]);

  useEffect(() => {
=======
  }, [teamId, releasesKey, priority, component]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setData(null);
>>>>>>> 13e0593 (feat(deferred-insights): Deferred Insights dashboard — KPI section (graph → heroes → by-release))
    load({ force: false });
    return () => { if (abortRef.current) abortRef.current.abort(); };
  }, [load]);

  const refresh = useCallback(() => load({ force: true }), [load]);

  return { data, loading, refreshing, error, refresh };
}

export default useDeferredInsights;
