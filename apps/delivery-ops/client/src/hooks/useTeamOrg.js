import { useState, useCallback } from 'react';
import { authenticatedGet, authenticatedPut } from '../utils/api';
import { adminAuth, adminErrorMessage } from './useTeamAdmin';

export function useTeamOrg() {
  const [org, setOrg] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [rollup, setRollup] = useState(null);

  const loadOrg = useCallback(async (productId) => {
    setLoading(true); setError('');
    try {
      const res = await authenticatedGet('/api/team-org', { productId }, adminAuth());
      setOrg(res.data?.org || null);
      return res.data?.org || null;
    } catch (err) { setError(adminErrorMessage(err, 'Failed to load org')); return null; }
    finally { setLoading(false); }
  }, []);

  const saveOrg = useCallback(async (productId, data) => {
    try {
      const res = await authenticatedPut(`/api/admin/team-org?productId=${encodeURIComponent(productId)}`, { ...data, productId }, adminAuth());
      setOrg(res.data?.org || null);
      return res.data?.org || null;
    } catch (err) { throw new Error(adminErrorMessage(err, 'Failed to save org')); }
  }, []);

  const loadRollup = useCallback(async (productId, nodeId) => {
    try {
      const res = await authenticatedGet('/api/team-org/rollup', { productId, nodeId }, adminAuth());
      setRollup(res.data);
      return res.data;
    } catch (err) { return null; }
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const res = await authenticatedGet('/api/teams-overview', {}, adminAuth());
      return res.data?.teams || [];
    } catch (err) { return []; }
  }, []);

  return { org, loading, error, rollup, loadOrg, saveOrg, loadRollup, loadOverview };
}
