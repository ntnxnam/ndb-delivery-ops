const { loadConfig, resolveTeam, getJira, listProjectVersions } = require('./constants');
const { deferredLabel, mustFixLabel, candidatesJql, awaitingDeferralJql, mustFixJql, releaseAllClause } = require('./labels');
const { rulebookTarget, versionExists } = require('./versioning');
const { mapIssue, enrichMustFixAuthors, enrichAwaitingMovers } = require('./issueMapping');
const { enrichIssueComments, applyMustFixStatusFlags, DEFAULT_MUSTFIX_STALE_HOURS } = require('./comments');
const { enrichCfdCfiCategories, buildCfdCfiStrip } = require('./cfdCfi');
const { resolveDevDris, resolveQaDris } = require('./identity');

async function getWorkbench({ token, teamId, release }) {
  if (!release) {
    const err = new Error('release is required');
    err.statusCode = 400;
    throw err;
  }
  const cfg = loadConfig();
  const { projectKey, jiraBaseUrl, teamId: tid } = resolveTeam(teamId);
  const jira = await getJira(token);

  const candJql = candidatesJql(release);
  const awaitJql = awaitingDeferralJql(release);
  const mfJql = mustFixJql(release);

  const { FIELDS } = require('./constants');

  const [versions, candidatesRaw, awaitingRaw, mustFixRaw] = await Promise.all([
    listProjectVersions(jira, projectKey),
    jira.searchAll(candJql, FIELDS, { pageSize: 100, maxIssues: 500 }),
    jira.searchAll(awaitJql, FIELDS, { pageSize: 100, maxIssues: 500 }),
    jira.searchAll(mfJql, FIELDS, { pageSize: 100, maxIssues: 500 }),
  ]);

  const onReleaseRows = (candidatesRaw || []).map((iss) => {
    const row = mapIssue(iss, release);
    const rb = rulebookTarget(release, row.priority, versions);
    const exists = versionExists(versions, rb.target);
    return {
      ...row,
      rulebook: rb,
      targetExists: exists,
      canMove: Boolean(rb.target && exists),
      justificationQueueScope: 'onRelease',
    };
  });

  const driKeys = resolveDevDris(release);
  const qaDriKeys = resolveQaDris(release);
  const [leftReleaseRows, mustFix] = await Promise.all([
    enrichAwaitingMovers(jira, awaitingRaw || [], release, driKeys),
    enrichMustFixAuthors(jira, mustFixRaw || [], release, cfg),
  ]);
  const leftWithScope = (leftReleaseRows || []).map((r) => ({
    ...r,
    justificationQueueScope: 'leftRelease',
  }));

  // Justification is for the deferral handoff only: left release + still need deferred
  // label, but empty/default justification. On-release tickets stay on Move even if
  // justification is empty (most open bugs never fill that field).
  // Guard: never treat a row as "left" if current fixVersions still include this release
  // (avoids Was-on == Now-on nonsense if JQL/history drifts).
  const candidates = onReleaseRows;
  const onReleaseKeys = new Set(onReleaseRows.map((r) => r.key));
  const needsJustification = [];
  const awaitingDeferral = [];
  for (const r of leftWithScope) {
    const stillOnRelease =
      onReleaseKeys.has(r.key) ||
      (r.fixVersions || []).includes(release);
    if (stillOnRelease) continue;
    if (r.missingJustification) {
      needsJustification.push(r);
    } else {
      awaitingDeferral.push(r);
    }
  }

  // Comment preview + CFD/CFI category for Justify / Move / Defer / Must-fix.
  const queueLists = [needsJustification, candidates, awaitingDeferral, mustFix];
  const cfdCfiScope = `${releaseAllClause(release)} AND statusCategory != Done`;
  const [, , cfdCfi] = await Promise.all([
    enrichIssueComments(jira, queueLists),
    enrichCfdCfiCategories(jira, tid, queueLists),
    buildCfdCfiStrip(jira, tid, cfdCfiScope),
  ]);

  const staleHours = cfg.mustFixStatusStaleHours ?? DEFAULT_MUSTFIX_STALE_HOURS;
  const orgCounts = { QA: 0, Serv: 0, PM: 0, Other: 0 };
  mustFix.forEach((t) => {
    applyMustFixStatusFlags(t, staleHours);
    // Must-fix path never chases deferral justification — clear handoff flags.
    t.missingJustification = false;
    t.canChaseJustification = false;
    orgCounts[t.mustFixOrg] = (orgCounts[t.mustFixOrg] || 0) + 1;
  });

  const nonDriMoveCount = awaitingDeferral.filter((r) => r.highlightNonDriMove).length;

  // Justification proof = same All≠FV pool as Defer. JIRA cannot express "still the
  // default Deferral Justification preset" (cf[42660] is never EMPTY). In-app list is
  // the unanswered/default subset of that pool.
  const needsJustificationJql = awaitJql;

  return {
    teamId: tid,
    projectKey,
    release,
    jiraBaseUrl,
    labels: {
      deferred: deferredLabel(release),
      mustFix: mustFixLabel(release),
    },
    jql: {
      needsJustification: needsJustificationJql,
      candidates: candJql,
      awaitingDeferral: awaitJql,
      mustFix: mfJql,
    },
    devDRIs: driKeys,
    qaDRIs: qaDriKeys,
    versions,
    needsJustification,
    candidates,
    awaitingDeferral,
    mustFix,
    orgCounts,
    nonDriMoveCount,
    cfdCfi: cfdCfi || { total: 0, jql: '', categories: [] },
  };
}

module.exports = { getWorkbench };
