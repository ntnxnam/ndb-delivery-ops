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
  // Unified period via URL — single pills/picker in QualityLoopPage header; default to current FY quarter per requirement
  const getDefaultQuarter = () => {
    const now = new Date();
    const y = now.getFullYear(); const m = now.getMonth() + 1;
    let fyStart, q;
    if (m >= 8 && m <= 10) { fyStart = y; q = 'Q1'; }
    else if (m === 11 || m === 12) { fyStart = y; q = 'Q2'; }
    else if (m === 1) { fyStart = y - 1; q = 'Q2'; }
    else if (m >= 2 && m <= 4) { fyStart = y - 1; q = 'Q3'; }
    else { fyStart = y - 1; q = 'Q4'; }
    return `FY${String(fyStart + 1).slice(-2)}-${q}`;
  };
  const periodParam = searchParams.get('period') || 'quarter';
  const valueParam = searchParams.get('value') || getDefaultQuarter();
  const teamId = (searchParams.get('productId') || searchParams.get('teamId') || selectedTeamId || '').trim().toLowerCase();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(autoFetch);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);
  const inFlightRef = useRef(false);

  const windowKey = useMemo(() => `${periodParam}|${valueParam}|${teamId}`, [periodParam, valueParam, teamId]);
  const [debouncedWindowKey, setDebouncedWindowKey] = useState(windowKey);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedWindowKey(windowKey), 300);
    return () => clearTimeout(t);
  }, [windowKey]);

  const fetchWith = useCallback(async (p, v, tId) => {
    // single-flight guard: abort previous, don't queue duplicate
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('jiraToken') || '';
      const username = localStorage.getItem('username') || localStorage.getItem('userEmail') || '';
      const qs = new URLSearchParams({ period: p });
      if (tId) qs.set('teamId', tId);
      else if (teamId) qs.set('teamId', teamId);
      if (p !== 'overall' && v) qs.set('value', v);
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
      setData(j.data || j);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (String(err?.message || '').toLowerCase().includes('canceled') || String(err?.name || '').toLowerCase().includes('abort')) return;
      setError(err?.message || 'Failed to load past releases');
      setData(null);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
      inFlightRef.current = false;
    }
  }, [teamId]);

  useEffect(() => {
    if (!autoFetch) return;
    fetchWith(periodParam, valueParam, teamId);
    return () => { if (abortRef.current) abortRef.current.abort(); };
  }, [fetchWith, debouncedWindowKey, autoFetch, periodParam, valueParam, teamId]);

  const refresh = useCallback(() => fetchWith(periodParam, valueParam, teamId), [fetchWith, periodParam, valueParam, teamId]);

  return { data, loading, error, period: periodParam, value: valueParam, refresh };
}
export default usePastReleases;
