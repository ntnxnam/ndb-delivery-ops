const {
  DEFERRAL_JUSTIFICATION_FIELD,
  ASSIGNEE_MANAGER_FIELD,
  QA_CONTACT_FIELD,
  mapExtraTicketFields,
  versionNames,
} = require('./constants');
const { deferredLabel, mustFixLabel } = require('./labels');
const { plainDeferralJustification, isMissingJustification } = require('./justification');
const { userLabel, mentionHandle, formatNudgeAge } = require('./comments');
const { classifyMustFixOrg, findMustFixLabelAuthor, findFixVersionMoveOffAuthor, isDevDriAuthor } = require('./identity');

function mapIssue(issue, release) {
  const f = issue.fields || {};
  const fixVersions = versionNames(f.fixVersions);
  const affectedVersions = versionNames(f.versions);
  const justification = plainDeferralJustification(f[DEFERRAL_JUSTIFICATION_FIELD]);
  const missingJustification = isMissingJustification(justification);
  const manager = f[ASSIGNEE_MANAGER_FIELD] || null;
  const qaContact = f[QA_CONTACT_FIELD] || null;
  const labels = Array.isArray(f.labels) ? f.labels : [];
  const mfVariants = release
    ? [...new Set([mustFixLabel(release), `${String(release).trim()}-mustfix`])]
    : [];
  const defVariants = release
    ? [...new Set([deferredLabel(release), `${String(release).trim()}-deferred`])]
    : [];
  return {
    key: issue.key,
    summary: f.summary || '',
    status: f.status?.name || '',
    issueType: f.issuetype?.name || '',
    priority: f.priority?.name || '',
    fixVersions,
    affectedVersions,
    labels,
    isMustFix: mfVariants.some((l) => labels.includes(l)),
    isDeferred: defVariants.some((l) => labels.includes(l)),
    cfdCfiCategory: null,
    assignee: userLabel(f.assignee),
    assigneeManager: userLabel(manager),
    qaContact: userLabel(qaContact),
    missingJustification,
    canChaseJustification: Boolean(mentionHandle(f.assignee) || mentionHandle(manager)),
    ...mapExtraTicketFields(f),
    createdAge: f.created ? formatNudgeAge(f.created) : null,
    updated: f.updated || null,
    deferralJustification: justification,
  };
}

async function enrichMustFixAuthors(jira, issues, release, cfg) {
  const label = mustFixLabel(release);
  const out = [];
  // Cap changelog fetches for responsiveness
  const cap = Math.min(issues.length, 80);
  for (let i = 0; i < cap; i += 1) {
    const row = mapIssue(issues[i], release);
    let org = 'Other';
    let author = '';
    try {
      const full = await jira.getIssue(row.key, { fields: ['labels'], expand: 'changelog' });
      const who = findMustFixLabelAuthor(full.changelog, label);
      const classified = classifyMustFixOrg(who, cfg);
      org = classified.org;
      author = classified.author;
    } catch {
      // leave Other
    }
    out.push({ ...row, mustFixOrg: org, mustFixAuthor: author });
  }
  for (let i = cap; i < issues.length; i += 1) {
    out.push({ ...mapIssue(issues[i], release), mustFixOrg: 'Other', mustFixAuthor: '' });
  }
  return out;
}

/**
 * For awaiting-deferral rows: who moved fixVersion off this release,
 * and whether they are a configured Dev DRI. Never blocks Defer.
 */
async function enrichAwaitingMovers(jira, issues, release, driKeys) {
  const out = [];
  const cap = Math.min(issues.length, 80);
  for (let i = 0; i < cap; i += 1) {
    const row = mapIssue(issues[i], release);
    let movedBy = '';
    let movedAt = null;
    let movedByDevDri = null; // null = no DRI list / unknown
    try {
      const full = await jira.getIssue(row.key, {
        fields: ['fixVersions'],
        expand: 'changelog',
      });
      const move = findFixVersionMoveOffAuthor(full.changelog, release);
      if (move?.author) {
        movedBy =
          move.author.displayName || move.author.name || move.author.key || '';
        movedAt = move.when;
        movedByDevDri = isDevDriAuthor(move.author, driKeys);
      }
    } catch {
      // leave unknown
    }
    out.push({
      ...row,
      movedBy,
      movedAt,
      movedByDevDri,
      highlightNonDriMove: movedByDevDri === false,
    });
  }
  for (let i = cap; i < issues.length; i += 1) {
    out.push({
      ...mapIssue(issues[i], release),
      movedBy: '',
      movedAt: null,
      movedByDevDri: null,
      highlightNonDriMove: false,
    });
  }
  return out;
}

module.exports = {
  mapIssue,
  enrichMustFixAuthors,
  enrichAwaitingMovers,
};
