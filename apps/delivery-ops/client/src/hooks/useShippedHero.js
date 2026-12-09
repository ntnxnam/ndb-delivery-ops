import { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { authenticatedGet } from '../shared/services/apiService';

/**
 * useShippedHero — derive shipped releases + optionally enrich QI via TCMS.
 * Minimal-architecture: hook fetches, component renders.
 *
 * By default, QI comes from `data.releases[].qi` and `data.stages[shipped].breakdown.qi`
 * populated server-side via tcmsService. If those are null (TCMS unavailable at
 * serve time), this hook can re-enrich via the existing release-items TCMS endpoint
 * or directly via /api/quality-loop?sections=stages — but we avoid a second
 * round-trip unless the caller opts in with `enrichQi: true`.
 *
 * For the Shipped hero card we keep enrichment best-effort and non-blocking:
 * the component renders N/A immediately and upgrades to QI if/when TCMS responds.
 */
export function useShippedHero({ period, value, data, enrichQi = false }) {
  const shipped = useMemo(() => {
    if (!data?.stages) return null;
    return data.stages.find(s => s.id === 'shipped') || null;
  }, [data]);

  const baseReleases = useMemo(() => {
    const fromBreakdown = shipped?.breakdown?.releases;
    if (Array.isArray(fromBreakdown) && fromBreakdown.length) return fromBreakdown;
    return Array.isArray(data?.releases) ? data.releases : [];
  }, [shipped, data]);

  const count = shipped?.value ?? baseReleases.length;

  // Enrichment state — only active if enrichQi and baseReleases have null QI
  const [enriched, setEnriched] = useState(null);
  const [enriching, setEnriching] = useState(false);
  const abortRef = useRef(null);

  const needsEnrich = enrichQi && baseReleases.some(r => r.qi == null) && baseReleases.length > 0;

  const fetchQi = useCallback(async () => {
    if (!needsEnrich) return;
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setEnriching(true);
    try {
      // Attempt per-milestone QI via TCMS quality_index through a lightweight
      // backend proxy if available; fallback to stale data.
      // We use /api/quality-loop with same window — backend now enriches releases with QI.
      // This re-fetch is a single call; if TCMS was down earlier it may now succeed.
      const params = { period: period || 'overall' };
      if (value) params.value = value;
      params.sections = 'stages,releases';
      const creds = {
        jiraToken: localStorage.getItem('jiraToken') || '',
        username: localStorage.getItem('username') || localStorage.getItem('userEmail') || '',
      };
      const resp = await authenticatedGet('/api/quality-loop', params, creds, { signal: controller.signal });
      const payload = resp?.data?.data ?? resp?.data ?? resp;
      if (controller.signal.aborted) return;
      const freshReleases = payload?.releases || payload?.stages?.find?.(s => s.id === 'shipped')?.breakdown?.releases;
      if (Array.isArray(freshReleases) && freshReleases.length) {
        setEnriched(freshReleases);
      }
    } catch {
      // soft fail — keep N/A
    } finally {
      if (!abortRef.current?.signal.aborted) setEnriching(false);
    }
  }, [needsEnrich, period, value]);

  useEffect(() => {
    if (needsEnrich) fetchQi();
    return () => { if (abortRef.current) abortRef.current.abort(); };
  }, [needsEnrich, fetchQi]);

  const releases = useMemo(() => {
    if (!enriched) return baseReleases;
    // Merge enriched QI onto base releases by name
    const byName = new Map(enriched.map(r => [r.release, r]));
    return baseReleases.map(r => {
      const e = byName.get(r.release);
      if (e && e.qi != null) return { ...r, qi: e.qi };
      return r;
    });
  }, [baseReleases, enriched]);

  return {
    count,
    releases,
    window: data?.window || null,
    shippedStage: shipped,
    enriching,
  };
}

export default useShippedHero;
