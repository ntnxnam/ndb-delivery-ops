import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { getApiBase } from '../shared/services/apiService';

const PublicConfigContext = createContext({
  jiraBaseUrl: null,
  loading: true,
  error: null,
  reload: () => {},
});

/**
 * Fetches unauthenticated public config once at startup: GET /api/config/public
 * Returns { jiraBaseUrl } from server getJiraBaseUrl() (env > jiraConfig.json > throw).
 * If unavailable, error banner is shown — never blank crash.
 */
export function PublicConfigProvider({ children }) {
  const [state, setState] = useState({ jiraBaseUrl: null, loading: true, error: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const apiBase = getApiBase();
      const res = await fetch(`${apiBase}/api/config/public`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Public config ${res.status}`);
      }
      const jiraBaseUrl = data.jiraBaseUrl ? String(data.jiraBaseUrl).replace(/\/+$/, '') : null;
      if (!jiraBaseUrl) throw new Error('JIRA base URL missing from public config');
      setState({ jiraBaseUrl, loading: false, error: null });
    } catch (e) {
      setState({ jiraBaseUrl: null, loading: false, error: e.message || 'Failed to load public config' });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <PublicConfigContext.Provider value={{ ...state, reload: load }}>
      {children}
    </PublicConfigContext.Provider>
  );
}

export function usePublicConfig() {
  return useContext(PublicConfigContext);
}

export default PublicConfigContext;
