/**
 * Per-project assessment — server batch builder (thin, minimal-architecture).
 * Components render, hooks fetch, services transform. This service owns the
 * batch assembly when the caller supplies only { version, jiraToken }; when
 * the client already has h.* data it can POST a pre-built batch directly.
 */

const { buildReleaseIntelligence } = require('./releaseAiSummaryService');
const { JIRA_API_V2 } = require('../config/api');
const { getJira } = require('../utils/jiraClient');
const { getFieldId } = require('../utils/jiraFieldsConfig');
const releaseVersionsEmailConfig = require('../config/releaseVersionsEmailConfig.json');
const logger = require('../utils/logger');

function buildGanttConfig(version) {
  try {
    const cfg = releaseVersionsEmailConfig.releaseGateDates?.[version];
    if (!cfg) return null;
    return cfg;
  } catch { return null; }
}

/**
 * Build a ProjectAssessmentBatch from live JIRA (fallback when client
 * doesn't supply a batch). Uses same commit scope as releaseAiSummaryService.
 * @param {string} version
 * @param {string} jiraToken
 * @returns {Promise<object>} shared buildProjectAssessmentBatch shape (plain JS)
 */
async function buildBatch(version, jiraToken) {
  const ganttConfig = buildGanttConfig(version);
  const versionLabel = version.toLowerCase();
  const { buildCommitItemsJQL } = require('../utils/jiraQueryUtils');
  const labelPrefix = version ? String(version).split(/[- ]/)[0].toLowerCase() : undefined;
  const commitJql = `${buildCommitItemsJQL(version, labelPrefix ? { labelPrefix } : undefined)} AND labels != "${versionLabel}-long-term-funded"`;
  const jira = await getJira(jiraToken);
  const fields = [
    'key', 'summary', 'issuetype', 'status', 'statusCategory', 'priority', 'assignee',
    getFieldId('riskIndicator'), getFieldId('riskAssessment'), getFieldId('pathToGreen'),
    getFieldId('statusUpdate'), getFieldId('statusUpdateDate'),
    getFieldId('codeComplete'), getFieldId('commitGate'), getFieldId('promotionGate'),
    'duedate', 'updated', 'components', 'fixVersions',
    getFieldId('tpmOwner'), getFieldId('triageAssignee'),
  ].join(',');
  const response = await jira.get(JIRA_API_V2.SEARCH, {
    timeout: 45000,
    params: { jql: commitJql, fields, maxResults: 500 },
  });
  const rawItems = response.data?.issues || [];
  // Build minimal items in ProcessedTicket-like shape for the shared builder
  const items = rawItems.map(i => ({
    key: i.key,
    summary: i.fields?.summary || '',
    'Issue Key': i.key,
    Summary: i.fields?.summary || '',
    'Issue Type': i.fields?.issuetype?.name || '',
    Status: i.fields?.status?.name || '',
    'Status Category': i.fields?.status?.statusCategory?.name || i.fields?.statusCategory?.name || '',
    Priority: i.fields?.priority?.name || '',
    Assignee: i.fields?.assignee?.displayName || i.fields?.assignee?.name || '',
    'TPM Owner': i.fields?.[getFieldId('tpmOwner')]?.displayName || i.fields?.[getFieldId('tpmOwner')]?.name || '',
    'Fix Version': (i.fields?.fixVersions || [])[0]?.name || version,
    Components: (i.fields?.components || []).map(c => c.name).join(','),
    'Risk Indicator': i.fields?.[getFieldId('riskIndicator')]?.value || i.fields?.[getFieldId('riskIndicator')] || '',
    'Risk Assessment': i.fields?.[getFieldId('riskAssessment')] || '',
    'Path to Green': i.fields?.[getFieldId('pathToGreen')] || '',
    'Status Update': i.fields?.[getFieldId('statusUpdate')] || '',
    'Status Update Date': i.fields?.[getFieldId('statusUpdateDate')] ? String(i.fields[getFieldId('statusUpdateDate')]).slice(0, 10) : null,
    'Updated Date': i.fields?.updated ? String(i.fields.updated).slice(0, 10) : null,
    'CC Date': i.fields?.[getFieldId('codeComplete')] ? String(i.fields[getFieldId('codeComplete')]).slice(0, 10) : null,
    'CG Date': i.fields?.[getFieldId('commitGate')] ? String(i.fields[getFieldId('commitGate')]).slice(0, 10) : null,
    'PG Date': i.fields?.[getFieldId('promotionGate')] ? String(i.fields[getFieldId('promotionGate')]).slice(0, 10) : null,
    'Due Date': i.fields?.duedate ? String(i.fields.duedate).slice(0, 10) : null,
    fields: i.fields,
  }));

  // Gate dates from ganttConfig
  const gateDates = ganttConfig ? {
    ecDate: ganttConfig.ecDate || null,
    ccDate: ganttConfig.currentCCDate || ganttConfig.ccDate || null,
    cgDate: ganttConfig.currentCGDate || ganttConfig.cgDate || null,
    pgDate: ganttConfig.currentPGDate || ganttConfig.pgDate || null,
    gaDate: ganttConfig.gaDate || null,
  } : null;

  // Intelligence for generatedAt anchoring
  let intelligence = null;
  try { intelligence = await buildReleaseIntelligence(version, jiraToken); } catch (e) { logger.warn(`[projectAssessment] intelligence build failed for ${version}: ${e.message}`); }

  // Use shared pure builder via dynamic import (ESM)
  const shared = await import('@portfolio-delivery-ops/shared');
  // shared exposes buildProjectAssessmentBatch if available; otherwise build minimal batch inline
  if (shared.buildProjectAssessmentBatch) {
    return shared.buildProjectAssessmentBatch(version, items, {}, new Map(), gateDates, intelligence || { generatedAt: new Date().toISOString() });
  }
  // Fallback inline batch (thin)
  return {
    release: version,
    generatedAt: (intelligence && intelligence.generatedAt) || new Date().toISOString(),
    today: new Date().toISOString().slice(0, 10),
    releaseGateTimeline: gateDates ? { ecDate: gateDates.ecDate || null, ccDate: gateDates.ccDate || null, cgDate: gateDates.cgDate || null, pgDate: gateDates.pgDate || null, gaDate: gateDates.gaDate || null, source: `ganttConfig ${version}` } : null,
    items: items.map(it => ({
      project: { key: it.key, summary: (it.summary || '').slice(0, 120), issueType: it['Issue Type'], status: it.Status, statusCategory: it['Status Category'], priority: it.Priority, assignee: it.Assignee, tpmOwner: it['TPM Owner'] || null, fixVersion: it['Fix Version'], release: version, componentsTag: it.Components },
      reported: { riskIndicator: it['Risk Indicator'] || 'Not set', riskIndicatorBucket: 'not_set', riskAssessment: it['Risk Assessment'] || null, pathToGreen: it['Path to Green'] || null, statusUpdate: it['Status Update'] || null, hasNarrative: Boolean(it['Status Update']) },
      gates: { all: [], remaining: [], nextGate: null, sequencingOk: true },
      gateMovements: [],
      outstanding: { trulyOpen: 0, awaitingQa: 0, total: 0, byStatusCategory: {}, byWorkType: {}, byIssueType: {}, closedPct: null },
      calculatedRisk: { verdict: 'GREEN', reason: 'fallback', rule: 6, selfReportedBucket: 'not_set', health: { verdict: 'GREEN', reason: 'fallback', rule: 6 } },
      freshness: { statusUpdateAgeDays: null, updatedAgeDays: null, lastGateMoveAgeDays: null, lastCommentAgeDays: null, snapshotGeneratedAt: new Date().toISOString(), dataGaps: [] },
      teamRisk: { assessmentMissing: false, pathToGreenMissing: false, verdictFloor: null, gaps: [] },
      validTicketKeys: [it.key],
      citations: [],
    })),
  };
}

module.exports = { buildBatch };
