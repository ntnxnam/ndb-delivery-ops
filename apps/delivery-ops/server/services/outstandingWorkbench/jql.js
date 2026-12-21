/**
 * Outstanding workbench — JQL builders.
 */
const { getReleaseBaseFilter } = require('../../utils/jiraRouteHelpers');
const {
  mustFixJql,
  mustFixLabel,
  deferredLabel,
  deferredLabelVariants: centralDeferredVariants,
  mustFixLabelVariants: centralMustFixVariants,
  candidatesJql,
  awaitingDeferralJql,
  nextExistingMajor,
  nextExistingDot,
} = require('../releaseOutstandingDeferral');
const { PORTFOLIO_TYPES, DEV_GROUP_TYPES, MASTER_FIX_VERSION } = require('./constants');

function quote(v) {
  return `"${String(v).replace(/"/g, '\\"')}"`;
}

function releaseAllClause(release) {
  const base = getReleaseBaseFilter(release) || `filter=${String(release || '').trim()}-All`;
  return `(${base})`;
}

function deferredLabelVariants(release) {
  return centralDeferredVariants
    ? centralDeferredVariants(release)
    : [...new Set([deferredLabel(release), `${String(release || '').trim()}-deferred`])];
}

function mustFixLabelVariants(release) {
  return centralMustFixVariants
    ? centralMustFixVariants(release)
    : [...new Set([mustFixLabel(release), `${String(release || '').trim()}-mustfix`])];
}

function deferredExcludedClause(release) {
  const demo = `${String(release || '').trim().toLowerCase()}-demo-site-test`;
  const labels = [...new Set([...deferredLabelVariants(release), demo])];
  return `(labels is EMPTY OR labels not in (${labels.map(quote).join(', ')}))`;
}

function deferredPresentClause(release) {
  const labels = deferredLabelVariants(release);
  return labels.length === 1
    ? `labels = ${quote(labels[0])}`
    : `labels in (${labels.map(quote).join(', ')})`;
}

function buildOutstandingJqls(release, companionProjects = null, primaryProject = null, byProjectExclude = []) {
  const all = releaseAllClause(release);
  const companions = Array.isArray(companionProjects) ? companionProjects.filter(Boolean) : [];
  const notCompanion = companions.length > 0 ? ` AND project not in (${companions.join(', ')})` : '';
  const primary = String(primaryProject || '').trim();
  if (!primary) {
    const err = new Error('buildOutstandingJqls: primaryProject is required — pass team releaseProjects.primary');
    err.statusCode = 400;
    err.code = 'TEAM_CONFIG_MISSING';
    err.field = 'releaseProjects.primary';
    throw err;
  }
  const notDeferred = ` AND ${deferredExcludedClause(release)}`;
  const openDevQa = `status not in (Resolved, Closed)`;

  const notClosed = `${all} AND status != Closed`;
  const toBeResolved = `${all} AND status = Resolved AND ("Integrated Version" = ${quote(release)} OR fixVersion = ${quote(release)})`;

  const devBase = `${all} AND ${openDevQa} AND issuetype not in (${PORTFOLIO_TYPES})${notCompanion}${notDeferred}`;
  const dev = devBase;
  const devTasks = `${devBase} AND issuetype in (${DEV_GROUP_TYPES.tasks})`;
  const devBugs = `${devBase} AND issuetype in (${DEV_GROUP_TYPES.bugs})`;
  const devCve = `${devBase} AND issuetype = ${DEV_GROUP_TYPES.cve}`;
  const devOther = `${devBase} AND issuetype not in (${DEV_GROUP_TYPES.tasks}, ${DEV_GROUP_TYPES.bugs}, ${DEV_GROUP_TYPES.cve})`;
  const qa = `${all} AND ${openDevQa} AND issuetype = Test${notCompanion}${notDeferred}`;

  const mustFix = mustFixJql(release);
  const mfLabel = quote(mustFixLabel(release));
  const mustFixIn = (groupJql) => `${groupJql} AND labels = ${mfLabel} AND fixVersion = ${quote(release)}`;
  const mustFixDevTasks = mustFixIn(devTasks);
  const mustFixDevBugs = mustFixIn(devBugs);
  const mustFixDevCve = mustFixIn(devCve);
  const mustFixDevOther = mustFixIn(devOther);

  const regressionProduct = `${all} AND filter=ndb-product-regressions AND statusCategory != Done`;
  const regressionTest = `${all} AND filter=ndb-test-regressions AND statusCategory != Done`;
  const systemTest = `${all} AND filter=NDB-System-Test AND statusCategory != Done`;
  const mustFixRegressionProduct = mustFixIn(regressionProduct);
  const mustFixRegressionTest = mustFixIn(regressionTest);
  const mustFixSystemTest = mustFixIn(systemTest);

  const hyMustFixWrongFv = `${all} AND labels = ${mfLabel} AND fixVersion != ${quote(release)} AND statusCategory != Done${notCompanion}`;

  const deferredOn = deferredPresentClause(release);
  const hyDeferredOnRelease = `${all} AND ${deferredOn} AND fixVersion = ${quote(release)} AND statusCategory != Done${notCompanion}`;
  const hyOnMaster = `${all} AND fixVersion = ${quote(MASTER_FIX_VERSION)} AND statusCategory != Done${notCompanion}`;

  const nextDot = nextExistingDot(release, []);
  const nextMajor = nextExistingMajor(release, []);
  const okTargets = [release, nextDot, nextMajor, MASTER_FIX_VERSION].filter(Boolean);
  const hyDeferredWrongTarget = `${all} AND ${deferredOn} AND statusCategory != Done AND fixVersion not in (${okTargets.map(quote).join(', ')})${notCompanion}`;

  const movePending = candidatesJql(release);
  const deferPending = awaitingDeferralJql(release);
  const moveDeferPending = `((${movePending}) OR (${deferPending}))`;

  const excludeList = Array.isArray(byProjectExclude) ? byProjectExclude : [];
  const excludeKeys = [...new Set([primary, ...excludeList])].filter(Boolean);
  const notHome =
    excludeKeys.length === 1
      ? ` AND project != ${excludeKeys[0]}`
      : ` AND project not in (${excludeKeys.join(', ')})`;
  const disciplines = `(${all} OR fixVersion = ${quote(release)}) AND statusCategory != Done${notHome}`;

  return {
    notClosed,
    toBeResolved,
    dev,
    devTasks,
    devBugs,
    devCve,
    devOther,
    qa,
    disciplines,
    mustFix,
    mustFixDevTasks,
    mustFixDevBugs,
    mustFixDevCve,
    mustFixDevOther,
    regressionProduct,
    regressionTest,
    systemTest,
    mustFixRegressionProduct,
    mustFixRegressionTest,
    mustFixSystemTest,
    hyDeferredOnRelease,
    hyOnMaster,
    hyDeferredWrongTarget,
    hyMustFixWrongFv,
    movePending,
    deferPending,
    moveDeferPending,
    nextDot,
    nextMajor,
  };
}

module.exports = {
  quote,
  releaseAllClause,
  deferredLabelVariants,
  mustFixLabelVariants,
  deferredExcludedClause,
  deferredPresentClause,
  buildOutstandingJqls,
};
