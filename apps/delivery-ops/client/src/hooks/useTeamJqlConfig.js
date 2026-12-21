import { useCallback, useState } from 'react';
import { getApiBase, getAuthHeaders } from '../shared/services/apiService';

export function useTeamJqlConfig(teamId) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (tid) => {
    const id = String(tid || teamId || '').trim();
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const base = getApiBase();
      const { headers } = getAuthHeaders();
      const res = await fetch(`${base}/api/team-jql/${encodeURIComponent(id)}`, { headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (e) {
      setError(e.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  const save = useCallback(async (nextItems) => {
    const id = String(teamId || '').trim();
    if (!id) throw new Error('teamId required');
    setSaving(true);
    setError('');
    try {
      const base = getApiBase();
      const { headers } = getAuthHeaders();
      const res = await fetch(`${base}/api/team-jql/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(nextItems),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
      setItems(Array.isArray(data.items) ? data.items : nextItems);
      return data;
    } catch (e) {
      setError(e.message || 'Save failed');
      throw e;
    } finally {
      setSaving(false);
    }
  }, [teamId]);

  const testJql = useCallback(async (jql) => {
    const id = String(teamId || '').trim();
    if (!id) throw new Error('teamId required');
    const base = getApiBase();
    const { headers } = getAuthHeaders();
    const res = await fetch(`${base}/api/team-jql/${encodeURIComponent(id)}/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ jql }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || data.message || `Test failed ${res.status}`);
    return data;
  }, [teamId]);

  return { items, setItems, loading, saving, error, load, save, testJql };
}
