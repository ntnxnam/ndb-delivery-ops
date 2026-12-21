const { extractTextFieldValue, loadConfig } = require('./constants');
const { identityKey, resolveDevDris, resolveQaDris } = require('./identity');

/** JIRA wiki mention handle for Data Center user objects. */
function mentionHandle(user) {
  if (!user || typeof user !== 'object') return '';
  return String(user.name || user.key || '').trim();
}

function userLabel(user) {
  if (!user || typeof user !== 'object') return '';
  return String(user.displayName || user.name || user.key || '').trim();
}

function wikiMention(user) {
  const handle = mentionHandle(user);
  return handle ? `[~${handle}]` : '';
}

function wikiMentionHandle(handle) {
  const h = identityKey(handle);
  return h ? `[~${h}]` : '';
}

/** Dev DRIs + QA DRIs + config commentAlwaysCc (default: namratha.singh). */
function workbenchCcHandles(release) {
  const cfg = loadConfig();
  const always = Array.isArray(cfg.commentAlwaysCc) && cfg.commentAlwaysCc.length
    ? cfg.commentAlwaysCc
    : ['namratha.singh'];
  const handles = [
    ...resolveDevDris(release),
    ...resolveQaDris(release),
    ...always.map(identityKey),
  ].filter(Boolean);
  return [...new Set(handles)];
}

/** Append `cc [~…]` for DRIs + always-CC not already mentioned in the body. */
function appendWorkbenchCc(body, release) {
  const text = String(body || '').trim();
  if (!text) return text;
  const missing = workbenchCcHandles(release).filter((h) => !text.includes(`[~${h}]`));
  if (!missing.length) return text;
  return `${text}\n\ncc ${missing.map(wikiMentionHandle).join(' ')}`;
}

/** Stable marker in chase comments so we can find the last nudge. */
const NUDGE_MARKER = '[deferral-nudge]';
const NUDGE_BODY_RE = /deferral justification is empty/i;
/** Must-fix status-update chase (not deferral justification). */
const STATUS_NUDGE_MARKER = '[mustfix-status-nudge]';
const DEFAULT_MUSTFIX_STALE_HOURS = 12;

function commentPlainBody(c) {
  const raw = c?.body;
  if (typeof raw === 'string') return raw;
  return extractTextFieldValue(raw) || '';
}

function isNudgeComment(c) {
  const body = commentPlainBody(c);
  if (!body) return false;
  return body.includes(NUDGE_MARKER) || NUDGE_BODY_RE.test(body);
}

function formatNudgeAge(iso) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  const mins = Math.max(0, Math.floor((Date.now() - t) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 48) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function truncateCommentBody(body, max = 320) {
  const t = String(body || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!t) return '';
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(0, max - 1))}…`;
}

/** Most recent comment on an issue (any author). */
function pickLastComment(comments) {
  if (!Array.isArray(comments) || !comments.length) return null;
  let best = null;
  for (const c of comments) {
    const created = c.created || c.updated;
    if (!created) continue;
    if (
      !best ||
      new Date(created) > new Date(best.created || best.updated || 0)
    ) {
      best = c;
    }
  }
  if (!best) return null;
  const created = best.created || best.updated;
  const body = truncateCommentBody(commentPlainBody(best));
  if (!body) return null;
  return {
    author: userLabel(best.author) || '—',
    body,
    created,
    age: formatNudgeAge(created),
  };
}

function pickLastNudgeAt(comments) {
  let lastAt = null;
  for (const c of comments || []) {
    if (!isNudgeComment(c)) continue;
    const created = c.created || c.updated;
    if (!created) continue;
    if (!lastAt || new Date(created) > new Date(lastAt)) lastAt = created;
  }
  return lastAt;
}

function isStatusNudgeComment(c) {
  const body = commentPlainBody(c);
  return Boolean(body && body.includes(STATUS_NUDGE_MARKER));
}

function pickLastStatusNudgeAt(comments) {
  let lastAt = null;
  for (const c of comments || []) {
    if (!isStatusNudgeComment(c)) continue;
    const created = c.created || c.updated;
    if (!created) continue;
    if (!lastAt || new Date(created) > new Date(lastAt)) lastAt = created;
  }
  return lastAt;
}

function hoursSince(iso) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return Infinity;
  return (Date.now() - t) / 3600000;
}

/** Most recent of last comment / JIRA updated / created. */
function lastActivityIso(row) {
  const candidates = [row?.lastComment?.created, row?.updated, row?.created].filter(Boolean);
  if (!candidates.length) return null;
  return candidates.reduce((a, b) => (new Date(a) > new Date(b) ? a : b));
}

/**
 * Must-fix does not chase deferral justification — flag stale tickets for a
 * status-update comment when last activity is older than staleHours.
 */
function applyMustFixStatusFlags(row, staleHours = DEFAULT_MUSTFIX_STALE_HOURS) {
  const hours = Number(staleHours);
  const threshold = Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_MUSTFIX_STALE_HOURS;
  const lastAt = lastActivityIso(row);
  const ageH = lastAt ? hoursSince(lastAt) : Infinity;
  row.lastActivityAt = lastAt;
  row.lastActivityAge = lastAt ? formatNudgeAge(lastAt) : null;
  row.statusStaleHours = threshold;
  row.needsStatusUpdate = ageH >= threshold;
  row.canChaseStatusUpdate = Boolean(row.canChaseJustification);
  return row;
}

/**
 * Attach lastComment (all CommentBar queues) + lastNudge (missing justification)
 * + lastStatusNudge (must-fix). One comment fetch per key; capped + concurrency-limited.
 */
async function enrichIssueComments(jira, rowLists) {
  const byKey = new Map();
  for (const rows of rowLists) {
    for (const row of rows || []) {
      if (row?.key && !byKey.has(row.key)) byKey.set(row.key, row);
    }
  }
  const keys = [...byKey.keys()].slice(0, 80);
  const chunk = 8;
  for (let i = 0; i < keys.length; i += chunk) {
    const batch = keys.slice(i, i + chunk);
    await Promise.all(
      batch.map(async (key) => {
        try {
          const res = await jira.get(`/rest/api/2/issue/${encodeURIComponent(key)}/comment`);
          const comments = res?.data?.comments || res?.comments || [];
          const row = byKey.get(key);
          row.lastComment = pickLastComment(comments);
          if (row.missingJustification) {
            const lastAt = pickLastNudgeAt(comments);
            row.lastNudgeAt = lastAt;
            row.lastNudgeAge = lastAt ? formatNudgeAge(lastAt) : null;
          }
          const statusAt = pickLastStatusNudgeAt(comments);
          if (statusAt) {
            row.lastStatusNudgeAt = statusAt;
            row.lastStatusNudgeAge = formatNudgeAge(statusAt);
          }
        } catch {
          // leave unset
        }
      })
    );
  }
  return rowLists;
}

/**
 * Open with "Hi [~assignee]," when an assignee exists; always cc Dev/QA DRIs
 * for the release plus commentAlwaysCc (namratha.singh).
 */
async function postIssueComment(jira, issueKey, comment, { assigneeUser = null, release = null } = {}) {
  const body = String(comment || '').trim();
  if (!body) return false;
  let assignee = assigneeUser;
  if (!assignee) {
    const issue = await jira.getIssue(issueKey, ['assignee']);
    assignee = issue.fields?.assignee || null;
  }
  const mention = wikiMention(assignee);
  let text = body;
  if (mention && !/^hi\s+\[~/i.test(body)) {
    text = `Hi ${mention},\n\n${body}`;
  }
  text = appendWorkbenchCc(text, release);
  await jira.addComment(issueKey, text);
  return true;
}

async function maybeComment(jira, issueKey, comment, { assigneeUser = null, release = null } = {}) {
  return postIssueComment(jira, issueKey, comment, { assigneeUser, release });
}

module.exports = {
  mentionHandle,
  userLabel,
  wikiMention,
  wikiMentionHandle,
  workbenchCcHandles,
  appendWorkbenchCc,
  NUDGE_MARKER,
  NUDGE_BODY_RE,
  STATUS_NUDGE_MARKER,
  DEFAULT_MUSTFIX_STALE_HOURS,
  commentPlainBody,
  isNudgeComment,
  formatNudgeAge,
  truncateCommentBody,
  pickLastComment,
  pickLastNudgeAt,
  isStatusNudgeComment,
  pickLastStatusNudgeAt,
  hoursSince,
  lastActivityIso,
  applyMustFixStatusFlags,
  enrichIssueComments,
  postIssueComment,
  maybeComment,
};
