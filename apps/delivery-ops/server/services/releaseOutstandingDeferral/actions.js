const { getJira, resolveTeam, listProjectVersions, ASSIGNEE_MANAGER_FIELD, DEFERRAL_JUSTIFICATION_FIELD } = require('./constants');
const { deferredLabel, mustFixLabel } = require('./labels');
const { rulebookTarget, versionExists } = require('./versioning');
const { plainDeferralJustification, isMissingJustification } = require('./justification');
const { mentionHandle, userLabel, wikiMention, workbenchCcHandles, formatNudgeAge, truncateCommentBody, postIssueComment, maybeComment, pickLastComment, applyMustFixStatusFlags, NUDGE_MARKER, STATUS_NUDGE_MARKER } = require('./comments');
const { loadConfig } = require('./constants');

async function postComment({ token, release, issueKey, comment }) {
  const body = String(comment || '').trim();
  if (!issueKey) {
    const err = new Error('issueKey is required');
    err.statusCode = 400;
    throw err;
  }
  if (!body) {
    const err = new Error('comment is required');
    err.statusCode = 400;
    throw err;
  }
  const jira = await getJira(token);
  await postIssueComment(jira, issueKey, body, { release });
  const nowIso = new Date().toISOString();
  return {
    key: issueKey,
    commented: true,
    lastComment: {
      author: 'You',
      body: truncateCommentBody(body),
      created: nowIso,
      age: formatNudgeAge(nowIso),
    },
  };
}

/**
 * Ping assignee + Assignee Manager when Deferral Justification is empty.
 * Opens with "Hi [~assignee],"; always cc manager, Dev/QA DRIs, and commentAlwaysCc.
 */
async function chaseMissingJustification({ token, release, issueKey }) {
  if (!issueKey) {
    const err = new Error('issueKey is required');
    err.statusCode = 400;
    throw err;
  }
  const jira = await getJira(token);
  const issue = await jira.getIssue(issueKey, [
    'assignee',
    ASSIGNEE_MANAGER_FIELD,
    DEFERRAL_JUSTIFICATION_FIELD,
  ]);
  const f = issue.fields || {};
  const justification = plainDeferralJustification(f[DEFERRAL_JUSTIFICATION_FIELD]);
  if (!isMissingJustification(justification)) {
    const err = new Error('Deferral Justification is already filled');
    err.statusCode = 409;
    err.code = 'JUSTIFICATION_PRESENT';
    throw err;
  }
  const assignee = f.assignee || null;
  const manager = f[ASSIGNEE_MANAGER_FIELD] || null;
  if (!mentionHandle(assignee) && !mentionHandle(manager)) {
    const err = new Error('No assignee or Assignee Manager to tag');
    err.statusCode = 400;
    err.code = 'NO_MENTION_TARGETS';
    throw err;
  }
  const releaseBit = release ? ` for ${release}` : '';
  const managerBit = wikiMention(manager) ? ` cc ${wikiMention(manager)}` : '';
  const nowIso = new Date().toISOString();
  const body = [
    `Deferral Justification is empty${releaseBit}.${managerBit}`,
    'Please fill in why this Bug/Improvement is being deferred (or confirm it should stay).',
    NUDGE_MARKER,
  ].join(' ');
  await postIssueComment(jira, issueKey, body, { assigneeUser: assignee, release });
  return {
    key: issueKey,
    commented: true,
    lastNudgeAt: nowIso,
    lastNudgeAge: formatNudgeAge(nowIso),
    tagged: {
      assignee: userLabel(assignee) || null,
      assigneeManager: userLabel(manager) || null,
      cc: workbenchCcHandles(release),
    },
  };
}

/**
 * Must-fix: ask assignee for a status-update comment when activity is stale (≥12h).
 * Does not touch Deferral Justification.
 */
async function chaseMustFixStatusUpdate({ token, release, issueKey }) {
  if (!issueKey) {
    const err = new Error('issueKey is required');
    err.statusCode = 400;
    throw err;
  }
  if (!release) {
    const err = new Error('release is required');
    err.statusCode = 400;
    throw err;
  }
  const cfg = loadConfig();
  const staleHours = cfg.mustFixStatusStaleHours ?? 12;
  const jira = await getJira(token);
  const issue = await jira.getIssue(issueKey, [
    'assignee',
    ASSIGNEE_MANAGER_FIELD,
    'labels',
    'updated',
    'created',
  ]);
  const f = issue.fields || {};
  const labels = Array.isArray(f.labels) ? f.labels : [];
  const mf = mustFixLabel(release);
  if (!labels.includes(mf)) {
    const err = new Error(`Issue is not labeled ${mf}`);
    err.statusCode = 409;
    err.code = 'NOT_MUSTFIX';
    throw err;
  }
  const assignee = f.assignee || null;
  const manager = f[ASSIGNEE_MANAGER_FIELD] || null;
  if (!mentionHandle(assignee) && !mentionHandle(manager)) {
    const err = new Error('No assignee or Assignee Manager to tag');
    err.statusCode = 400;
    err.code = 'NO_MENTION_TARGETS';
    throw err;
  }

  let lastComment = null;
  try {
    const res = await jira.get(`/rest/api/2/issue/${encodeURIComponent(issueKey)}/comment`);
    const comments = res?.data?.comments || res?.comments || [];
    lastComment = pickLastComment(comments);
  } catch {
    // fall through with updated/created only
  }
  const probe = {
    lastComment,
    updated: f.updated || null,
    created: f.created || null,
  };
  applyMustFixStatusFlags(probe, staleHours);
  if (!probe.needsStatusUpdate) {
    const err = new Error(
      `Ticket was updated ${probe.lastActivityAge || 'recently'} — status chase only after ${staleHours}h of silence`
    );
    err.statusCode = 409;
    err.code = 'NOT_STALE';
    throw err;
  }

  const managerBit = wikiMention(manager) ? ` cc ${wikiMention(manager)}` : '';
  const nowIso = new Date().toISOString();
  const body = [
    `This is a must-fix for ${release} with no update in ${staleHours}+ hours.${managerBit}`,
    'Please post a status update (progress / blocker / ETA).',
    STATUS_NUDGE_MARKER,
  ].join(' ');
  await postIssueComment(jira, issueKey, body, { assigneeUser: assignee, release });
  return {
    key: issueKey,
    commented: true,
    lastStatusNudgeAt: nowIso,
    lastStatusNudgeAge: formatNudgeAge(nowIso),
    lastActivityAt: nowIso,
    lastActivityAge: formatNudgeAge(nowIso),
    needsStatusUpdate: false,
    tagged: {
      assignee: userLabel(assignee) || null,
      assigneeManager: userLabel(manager) || null,
      cc: workbenchCcHandles(release),
    },
  };
}

async function moveFixVersion({ token, teamId, release, issueKey, comment }) {
  if (!issueKey || !release) {
    const err = new Error('issueKey and release are required');
    err.statusCode = 400;
    throw err;
  }
  const { projectKey } = resolveTeam(teamId);
  const jira = await getJira(token);
  const issue = await jira.getIssue(issueKey, [
    'priority',
    'fixVersions',
    'labels',
    'issuetype',
    'assignee',
  ]);
  const priority = issue.fields?.priority?.name || '';
  const versions = await listProjectVersions(jira, projectKey);
  const rb = rulebookTarget(release, priority, versions);
  if (!rb.target) {
    const err = new Error('Could not compute rulebook target');
    err.statusCode = 400;
    throw err;
  }
  if (!versionExists(versions, rb.target)) {
    const err = new Error(
      `Target ${rb.target} is not created in JIRA yet. Create the version, then retry Move.`
    );
    err.statusCode = 409;
    err.code = 'TARGET_VERSION_MISSING';
    err.target = rb.target;
    throw err;
  }
  await jira.updateIssue(issueKey, { fixVersions: [{ name: rb.target }] });
  const commented = await maybeComment(jira, issueKey, comment, {
    assigneeUser: issue.fields?.assignee,
    release,
  });
  return { key: issueKey, from: release, to: rb.target, rulebook: rb, commented };
}

async function addLabel({ token, release, issueKey, label, comment, removeLabels = [] }) {
  if (!issueKey || !label) {
    const err = new Error('issueKey and label are required');
    err.statusCode = 400;
    throw err;
  }
  const jira = await getJira(token);
  const issue = await jira.getIssue(issueKey, ['labels', 'assignee']);
  const drop = new Set((removeLabels || []).filter(Boolean));
  let labels = Array.isArray(issue.fields?.labels) ? [...issue.fields.labels] : [];
  if (drop.size) labels = labels.filter((l) => !drop.has(l));
  if (!labels.includes(label)) labels.push(label);
  await jira.updateIssue(issueKey, { labels });
  const commented = await maybeComment(jira, issueKey, comment, {
    assigneeUser: issue.fields?.assignee,
    release,
  });
  return {
    key: issueKey,
    labels,
    removedLabels: [...drop].filter((l) =>
      Array.isArray(issue.fields?.labels) ? issue.fields.labels.includes(l) : false
    ),
    commented,
  };
}

async function addDeferralLabel({ token, release, issueKey, comment }) {
  return addLabel({ token, release, issueKey, label: deferredLabel(release), comment });
}

/**
 * Add `{release}-mustfix` and drop only that release's deferred label
 * (e.g. ndb-2.12-mustfix clears ndb-2.12-deferred, not ndb-2.10-deferred).
 */
async function addMustFixLabel({ token, release, issueKey, comment }) {
  return addLabel({
    token,
    release,
    issueKey,
    label: mustFixLabel(release),
    comment,
    removeLabels: [deferredLabel(release)],
  });
}

module.exports = {
  postComment,
  chaseMissingJustification,
  chaseMustFixStatusUpdate,
  moveFixVersion,
  addLabel,
  addDeferralLabel,
  addMustFixLabel,
};
