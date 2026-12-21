import { useState, useEffect } from 'react';
import { getCapacityFlag } from '../services/capacityService';
import { ENABLE_CAPACITY_PLANNING } from '../config/featureFlags';

/**
 * useCapacityFlag — server flag is single source of truth.
 * REACT_APP_FEATURE_CAPACITY_PLANNING is fallback default only when fetch fails (offline / 5xx).
 * Polls once per mount; returns { enabled: boolean|null, loading } where null = still fetching.
 */
export function useCapacityFlag() {
  const [enabled, setEnabled] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getCapacityFlag()
      .then((res) => {
        if (!cancelled) {
          setEnabled(Boolean(res.enabled));
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          // Fallback to build-time default only on fetch failure (task 2)
          setEnabled(ENABLE_CAPACITY_PLANNING);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { enabled, loading };
}
