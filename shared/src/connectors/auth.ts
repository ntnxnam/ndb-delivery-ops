export interface AuthContext {
  jiraPat: string;
  jiraBaseUrl?: string;
  confluencePat?: string;
  confluenceBaseUrl?: string;
  githubToken?: string;
  panaceaApiKey?: string;
  gleanMcpApiKey?: string;
}

export type AuthProvider = () => Promise<AuthContext> | AuthContext;

export function envAuthProvider(): AuthProvider {
  return () => ({
    jiraPat: process.env.JIRA_PAT || process.env.JIRA_TOKEN || '',
    jiraBaseUrl: process.env.JIRA_BASE_URL || 'https://jira.nutanix.com',
    confluencePat: process.env.CONFLUENCE_PAT || process.env.JIRA_PAT || undefined,
    confluenceBaseUrl: process.env.CONFLUENCE_BASE_URL || undefined,
    githubToken: process.env.GITHUB_TOKEN || undefined,
    panaceaApiKey:
      process.env.PANACEA_TEAM_API_KEY ||
      process.env.PANACEA_API_KEY ||
      process.env.GLEAN_MCP_API_KEY ||
      undefined,
    gleanMcpApiKey:
      process.env.GLEAN_MCP_API_KEY ||
      process.env.PANACEA_TEAM_API_KEY ||
      process.env.PANACEA_API_KEY ||
      undefined,
  });
}

export function gleanAuthProvider(): AuthProvider {
  return envAuthProvider();
}
// @deprecated Use envAuthProvider — kept for backward compat (loom callers)
export const loomAuthProvider = envAuthProvider;
