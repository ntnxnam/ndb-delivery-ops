/**
 * Warn-only FEAT component coverage across companion projects.
 */
import { useState, useCallback } from 'react';
import { authenticatedPost } from '../utils/api';
import { adminAuth, adminErrorMessage } from './useTeamAdmin';

export function useComponentCoverage() {
  const [coverage, setCoverage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const check = useCallback(async (teamId, components) => {
    if (!teamId || !components?.length) {
      setCoverage(null);
      return null;
    }
    setLoading(true);
    setError('');
    try {
      const res = await authenticatedPost(
        '/api/admin/component-coverage',
        { teamId, components },
        adminAuth()
      );
      const data = {
        projects: res.data?.projects || [],
        coverage: res.data?.coverage || {},
        missingCount: res.data?.missingCount || 0,
      };
      setCoverage(data);
      return data;
    } catch (err) {
      setError(adminErrorMessage(err, 'Coverage check failed'));
      setCoverage(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  return { coverage, loading, error, check };
}
