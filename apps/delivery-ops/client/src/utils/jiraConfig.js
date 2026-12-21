import { useState, useEffect } from 'react';
import { authenticatedGet } from '../shared/services/apiService';

export const DEFAULT_JIRA_BASE_URL = process.env.REACT_APP_JIRA_BASE_URL || process.env.REACT_APP_JIRA_BASE || null;

// Resolved from env (REACT_APP_JIRA_BASE_URL) or fetched from backend; no hardcoded host outside config/.

/**
 * JIRA configuration utility
 * Provides JIRA base URL for constructing links
 */

// Cache for JIRA base URL (loaded once)
let jiraBaseUrlCache = null;
let jiraBaseUrlPromise = null;

/**
 * Fetches JIRA base URL from backend config
 * @returns {Promise<string>} JIRA base URL
 */
export const fetchJiraBaseUrl = async () => {
  // Return cached value if available
  if (jiraBaseUrlCache) {
    return jiraBaseUrlCache;
  }

  // Return existing promise if already fetching
  if (jiraBaseUrlPromise) {
    return jiraBaseUrlPromise;
  }

  // Fetch from backend
  jiraBaseUrlPromise = authenticatedGet('/api/config/jira')
    .then(response => {
      const baseUrl = response.data?.baseUrl || DEFAULT_JIRA_BASE_URL;
      if (!baseUrl) {
        console.error('JIRA base URL not configured — set REACT_APP_JIRA_BASE_URL or backend jiraConfig');
        throw new Error('JIRA base URL not configured');
      }
      // Normalize: remove trailing slash
      jiraBaseUrlCache = baseUrl.replace(/\/+$/, '');
      return jiraBaseUrlCache;
    })
    .catch(error => {
      console.error('Error fetching JIRA config:', error);
      if (DEFAULT_JIRA_BASE_URL) {
        jiraBaseUrlCache = DEFAULT_JIRA_BASE_URL;
        return jiraBaseUrlCache;
      }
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
 * React hook for JIRA base URL
 * @returns {object} - { jiraBaseUrl, loading }
 */
export function useJiraConfig() {
  const [jiraBaseUrl, setJiraBaseUrl] = useState(DEFAULT_JIRA_BASE_URL || ''); // No hardcoded host; env or fetched
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadJiraConfig = async () => {
      try {
        const baseUrl = await fetchJiraBaseUrl();
        setJiraBaseUrl(baseUrl);
      } catch (error) {
        console.error('Error loading JIRA config:', error);
        // Keep default fallback
      } finally {
        setLoading(false);
      }
    };

    loadJiraConfig();
  }, []);

  return { jiraBaseUrl, loading };
}

