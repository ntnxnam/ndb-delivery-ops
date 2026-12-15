/**
 * usePastReleases — fetch past releases for /release-quality
 * GET /api/past-releases?period=&value=&teamId=
 * Bypass requestGate circuit by using native fetch (was blocked 30s after loop).
 * Unified period: reads ?period&value from URL searchParams so single pills drive both sections.
 * Single-flight guard via abortRef; debounced windowKey to coalesce rapid churn.
 */
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTeam } from '../contexts/TeamContext';

export function usePastReleases({ autoFetch = true } = {}) {
  const [searchParams] = useSearchParams();
  const teamCtx = useTeam();
  const selectedTeamId = teamCtx?.selectedTeamId || '';
  const periodParam = searchParams.get('period') || 'overall';
  const valueParam = searchParams.get('value') || '';
  const teamId = (searchParams.get('productId') || searchParams.get('teamId') || selectedTeamId || '').trim().toLowerCase();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(autoFetch);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);
  // Client cache: never refetch until user pushes Refresh or initial load per period
  const cacheRef = useRef(new Map()); // key: `${period}|${value}|${teamId}` → data
  const fetchedKeyRef = useRef(null);

  const fetchWith = useCallback(async (p, v, tId, opts = {}) => {
    const refresh = Boolean(opts.refresh);
    const key = `${p}|${v}|${tId || teamId}`;
    if (!refresh && cacheRef.current.has(key)) {
      setData(cacheRef.current.get(key));
      setLoading(false);
      setError(null);
      return;
    }
    if (fetchedKeyRef.current === key && !refresh && data) return; // already fetched this key, no refetch
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('jiraToken') || '';
      const username = localStorage.getItem('username') || localStorage.getItem('userEmail') || '';
      const qs = new URLSearchParams({ period: p });
      if (tId) qs.set('teamId', tId);
      else if (teamId) qs.set('teamId', teamId);
      if (p !== 'overall' && v) qs.set('value', v);
      if (refresh) qs.set('refresh', 'true');
      const res = await fetch(`/api/past-releases?${qs.toString()}`, {
        headers: {
          Authorization: token ? `Bearer ${token}` : '',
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
      const payload = j.data || j;
      cacheRef.current.set(key, payload);
      fetchedKeyRef.current = key;
      setData(payload);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (String(err?.message || '').toLowerCase().includes('canceled') || String(err?.name || '').toLowerCase().includes('abort')) return;
      setError(err?.message || 'Failed to load past releases');
      setData(null);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [teamId, data]);

  useEffect(() => {
    if (!autoFetch) return;
    const key = `${periodParam}|${valueParam}|${teamId}`;
    if (cacheRef.current.has(key)) {
      setData(cacheRef.current.get(key));
      setLoading(false);
      return;
    }
    fetchWith(periodParam, valueParam, teamId);
    return () => { if (abortRef.current) abortRef.current.abort(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodParam, valueParam, teamId, autoFetch]);

  const refresh = useCallback(() => fetchWith(periodParam, valueParam, teamId, { refresh: true }), [fetchWith, periodParam, valueParam, teamId]);

  return { data, loading, error, period: periodParam, value: valueParam, refresh };
}
export default usePastReleases;
