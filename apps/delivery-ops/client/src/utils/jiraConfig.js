import { useState, useEffect } from 'react';
import { getApiBase } from '../shared/services/apiService';

// No REACT_APP_JIRA_BASE_URL — resolved from server GET /api/config/public via getJiraBaseUrl().
// No hardcoded host; client loads once at startup via PublicConfigContext.

/** Cache for JIRA base URL (loaded once from public endpoint). */
let jiraBaseUrlCache = null;
let jiraBaseUrlPromise = null;

/**
 * Fetches JIRA base URL from public bootstrap endpoint (unauthenticated).
 * @returns {Promise<string>} JIRA base URL
 */
export const fetchJiraBaseUrl = async () => {
  if (jiraBaseUrlCache) return jiraBaseUrlCache;
  if (jiraBaseUrlPromise) return jiraBaseUrlPromise;

  jiraBaseUrlPromise = (async () => {
    const apiBase = getApiBase();
    const res = await fetch(`${apiBase}/api/config/public`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('JIRA base URL not configured — GET /api/config/public failed:', data.error || res.status);
      throw new Error(data.error || 'JIRA base URL not configured');
    }
    const baseUrl = data.jiraBaseUrl ? String(data.jiraBaseUrl).replace(/\/+$/, '') : null;
    if (!baseUrl) throw new Error('JIRA base URL not configured — server /api/config/public returned empty');
    jiraBaseUrlCache = baseUrl;
    return jiraBaseUrlCache;
  })()
    .catch((error) => {
      console.error('Error fetching JIRA config:', error);
      throw error;
    })
    .finally(() => {
      jiraBaseUrlPromise = null;
    });

  return jiraBaseUrlPromise;
};

/**
 * Gets JIRA issue browse URL
 * @param {string} issueKey - JIRA issue key (e.g., 'FEAT-123')
 * @returns {Promise<string>} Full URL to browse the issue
 */
export const getJiraIssueUrl = async (issueKey) => {
  const baseUrl = await fetchJiraBaseUrl();
  return `${baseUrl}/browse/${issueKey}`;
};

/**
 * Gets JIRA profile URL for PAT tokens
 * @returns {Promise<string>} Full URL to JIRA profile PAT page
 */
export const getJiraProfilePatUrl = async () => {
  const baseUrl = await fetchJiraBaseUrl();
  return `${baseUrl}/secure/ViewProfile.jspa?selectedTab=com.atlassian.pats.pats-plugin:jira-user-personal-access-tokens`;
};

/**
 * React hook for JIRA base URL — prefers PublicConfigContext when mounted,
 * otherwise falls back to fetchJiraBaseUrl().
 * @returns {object} - { jiraBaseUrl, loading, error }
 */
export function useJiraConfig() {
  const [jiraBaseUrl, setJiraBaseUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const baseUrl = await fetchJiraBaseUrl();
        if (!cancelled) setJiraBaseUrl(baseUrl);
      } catch (error) {
        if (!cancelled) setLoadError(error.message || 'Failed to load JIRA config');
        console.error('Error loading JIRA config:', error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);

  return { jiraBaseUrl, loading, error: loadError };
}

/** Test helper: reset cache */
export function _resetJiraBaseUrlCache() {
  jiraBaseUrlCache = null;
  jiraBaseUrlPromise = null;
}
