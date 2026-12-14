/**
 * Release Quality — in-app drill: tickets behind one stage or scorecard row.
 * Resolves the JQL server-side from the computed page data, so the client never sends JQL.
 */
const { getJira } = require('../utils/jiraClient');
const { jiraUrlForJql } = require('./qualityLoopShared');

const DRILL_FIELDS = 'summary,status,priority,fixVersions,created,resolutiondate';

async function getDrill({ token, getQualityLoop, period, value, release, productId, target, limit = 50 }) {
  const [kind, id] = String(target || '').split(':');
  if (!['stage', 'scorecard'].includes(kind) || !id) {
    const e = new Error('target must be stage:<id> or scorecard:<id>');
    e.statusCode = 400; throw e;
  }
  const data = await getQualityLoop({ token, period, value, release, productId, sections: [kind === 'stage' ? 'stages' : 'scorecard'] });
  const rows = kind === 'stage' ? data.stages : data.scorecard;
  const row = (rows || []).find(r => r.id === id);
  if (!row) { const e = new Error(`Unknown ${kind} "${id}"`); e.statusCode = 404; throw e; }
  if (!row.jql) return { label: row.label, total: 0, tickets: [], jiraUrl: null };

  const jira = await getJira(token);
  const res = await jira.get('/rest/api/2/search', {
    params: { jql: `${row.jql} ORDER BY created DESC`, fields: DRILL_FIELDS, maxResults: Math.min(Number(limit) || 50, 100) },
  });
  const tickets = (res.data?.issues || []).map(i => ({
    key: i.key,
    summary: i.fields?.summary || '',
    status: i.fields?.status?.name || '',
    priority: i.fields?.priority?.name || '',
    fixVersions: (i.fields?.fixVersions || []).map(v => v.name),
    created: i.fields?.created || null,
    resolved: i.fields?.resolutiondate || null,
  }));
  return { label: row.label, total: res.data?.total ?? tickets.length, tickets, jiraUrl: jiraUrlForJql(row.jql) };
}

module.exports = { getDrill };
