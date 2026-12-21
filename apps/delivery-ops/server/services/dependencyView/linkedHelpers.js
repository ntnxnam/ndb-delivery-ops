const { getFieldValue } = require('./constants');
const { isoDay } = require('./utils');

function linkedIssueSummary(side) {
  if (!side) return '';
  return side.fields?.summary || side.summary || '';
}

function linkedIssueLabels(side) {
  const labels = side?.fields?.labels || side?.labels;
  return Array.isArray(labels) ? labels : [];
}

function linkedIssueProject(side) {
  const fromFields = side?.fields?.project?.key || side?.project?.key;
  if (fromFields) return String(fromFields).toUpperCase();
  const key = side?.key || '';
  const m = String(key).match(/^([A-Z][A-Z0-9_]+)-/i);
  return m ? m[1].toUpperCase() : '';
}

function linkedIssueStatus(side) {
  if (!side) return '';
  const s = side.fields?.status || side.status;
  if (!s) return '';
  return typeof s === 'string' ? s : s.name || '';
}

function linkedIssueType(side) {
  if (!side) return '';
  const t = side.fields?.issuetype || side.issuetype;
  if (!t) return '';
  return typeof t === 'string' ? t : t.name || '';
}

function mapIssueLinks(issuelinks) {
  if (!Array.isArray(issuelinks)) return [];
  const out = [];
  issuelinks.forEach((link) => {
    const typeName = link?.type?.name || '';
    const pushSide = (side, direction, typeLabel) => {
      if (!side?.key) return;
      out.push({
        key: side.key,
        summary: linkedIssueSummary(side),
        labels: linkedIssueLabels(side),
        project: linkedIssueProject(side),
        status: linkedIssueStatus(side),
        issueType: linkedIssueType(side),
        direction,
        type: typeLabel || typeName || direction,
        typeName,
      });
    };
    if (link?.outwardIssue?.key) {
      pushSide(link.outwardIssue, 'outward', link.type?.outward || typeName || 'outward');
    }
    if (link?.inwardIssue?.key) {
      pushSide(link.inwardIssue, 'inward', link.type?.inward || typeName || 'inward');
    }
  });
  return out;
}

function issueKeyToProject(key) {
  const m = String(key || '').match(/^([A-Z][A-Z0-9_]+)-/i);
  return m ? m[1].toUpperCase() : '';
}

function hierarchyKeyFromField(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    const s = value.trim();
    return s || null;
  }
  if (typeof value === 'object') {
    if (value.key) return String(value.key);
    if (value.value) return hierarchyKeyFromField(value.value);
  }
  return null;
}

function extractHierarchyRefs(raw) {
  const parentKey = raw.parent?.key || null;
  const epicRaw = raw[EPIC_LINK_FIELD];
  const parentLinkRaw = raw[PARENT_LINK_FIELD];
  return {
    parentKey: parentKey || null,
    epicKey: hierarchyKeyFromField(epicRaw),
    parentLinkKey: hierarchyKeyFromField(parentLinkRaw),
  };
}

/** One level up: Parent Link (portfolio) → Epic Link → JIRA parent. */
function immediateParentKey(iss) {
  if (!iss) return null;
  return iss.parentLinkKey || iss.epicKey || iss.parentKey || null;
}

function slimAncestor(iss) {
  if (!iss?.key) return null;
  return {
    key: iss.key,
    summary: iss.summary || '',
    status: iss.status || '',
    issueType: iss.issueType || '',
    project: iss.project || '',
    targetDate: iss.targetDate || null,
    targetDateSource: iss.targetDateSource || null,
    targetDateLabel: iss.targetDateLabel || null,
  };
}

/**
 * Walk Parent Link / Epic / parent upward (any depth) and attach
 * ancestorChain: [top-level, …, linked ticket] on each seed issue.
 */
async function enrichAncestorChains(token, sections, cfg, jiraBaseUrl, releaseCtx) {
  const seeds = collectSectionIssues(sections);
  if (!seeds.length) return;

  const cache = new Map();
  seeds.forEach((iss) => {
    if (iss?.key) cache.set(iss.key, iss);
  });

  let pending = new Set();
  seeds.forEach((iss) => {
    const p = immediateParentKey(iss);
    if (p && !cache.has(p)) pending.add(p);
  });

  for (let round = 0; round < 6 && pending.size > 0; round++) {
    const batch = [...pending].slice(0, 100);
    pending = new Set();
    const jql = `key in (${batch.join(', ')})`;
    try {
      const fetched = await searchSection(
        token,
        jql,
        { source: 'ancestor' },
        cfg,
        jiraBaseUrl,
        releaseCtx
      );
      (fetched.issues || []).forEach((iss) => {
        if (!iss?.key) return;
        cache.set(iss.key, iss);
        const p = immediateParentKey(iss);
        if (p && !cache.has(p)) pending.add(p);
      });
    } catch (err) {
      console.warn('[dependencyView] ancestor fetch failed:', err.message || err);
      break;
    }
  }

  seeds.forEach((iss) => {
    if (!iss?.key) return;
    const bottomUp = [];
    let key = iss.key;
    const seen = new Set();
    while (key && !seen.has(key)) {
      seen.add(key);
      const node = cache.get(key);
      if (!node) {
        bottomUp.push({
          key,
          summary: key,
          status: '',
          issueType: '',
          project: '',
          targetDate: null,
          targetDateSource: null,
          targetDateLabel: null,
        });
        break;
      }
      bottomUp.push(slimAncestor(node));
      key = immediateParentKey(node);
    }
    // Top-level first → linked ticket last
    iss.ancestorChain = bottomUp.reverse();
  });
}


module.exports = {
  linkedIssueSummary, linkedIssueLabels, linkedIssueProject, linkedIssueStatus, linkedIssueType,
  mapIssueLinks, issueKeyToProject, hierarchyKeyFromField, extractHierarchyRefs,
  immediateParentKey, slimAncestor, enrichAncestorChains,
};
