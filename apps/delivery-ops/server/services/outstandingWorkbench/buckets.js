/**
 * Outstanding workbench — bucket orchestration.
 */
const { getJira } = require('../../utils/jiraClient');
const { enrichCfdCfiCategories, buildCfdCfiStrip } = require('../releaseOutstandingDeferral');
const { BUCKET_LABELS } = require('./constants');
const { releaseAllClause, buildOutstandingJqls } = require('./jql');
const { fetchCountOnly, fetchBucket, fetchOpenByProject } = require('./fetch');
const { resolveTeam, defaultRecipients } = require('./team');

function packBucket(id, label, data) {
  return { id, label, ...data };
}

async function getOutstandingBuckets({ token, teamId, release }) {
  if (!release) {
    const err = new Error('release is required');
    err.statusCode = 400;
    throw err;
  }

  const { teamId: tid, jiraBaseUrl, companionProjects, projectKey, byProjectExclude } = resolveTeam(teamId);
  const jira = await getJira(token);
  const jqls = buildOutstandingJqls(release, companionProjects, projectKey, byProjectExclude);

  const [
    notClosed,
    toBeResolved,
    dev,
    devTasks,
    devBugs,
    devCve,
    devOther,
    qa,
    mustFix,
    mfDevTasks,
    mfDevBugs,
    mfDevCve,
    mfDevOther,
    regressionProduct,
    regressionTest,
    systemTest,
    mfRegressionProduct,
    mfRegressionTest,
    mfSystemTest,
    hyDeferredOnRelease,
    hyOnMaster,
    hyDeferredWrongTarget,
    hyMustFixWrongFv,
    movePending,
    deferPending,
    projectPack,
  ] = await Promise.all([
    fetchBucket(jira, jqls.notClosed, release),
    fetchBucket(jira, jqls.toBeResolved, release),
    fetchBucket(jira, jqls.dev, release),
    fetchBucket(jira, jqls.devTasks, release),
    fetchBucket(jira, jqls.devBugs, release),
    fetchBucket(jira, jqls.devCve, release),
    fetchBucket(jira, jqls.devOther, release),
    fetchBucket(jira, jqls.qa, release),
    fetchBucket(jira, jqls.mustFix, release),
    fetchBucket(jira, jqls.mustFixDevTasks, release),
    fetchBucket(jira, jqls.mustFixDevBugs, release),
    fetchBucket(jira, jqls.mustFixDevCve, release),
    fetchBucket(jira, jqls.mustFixDevOther, release),
    fetchBucket(jira, jqls.regressionProduct, release),
    fetchBucket(jira, jqls.regressionTest, release),
    fetchBucket(jira, jqls.systemTest, release),
    fetchBucket(jira, jqls.mustFixRegressionProduct, release),
    fetchBucket(jira, jqls.mustFixRegressionTest, release),
    fetchBucket(jira, jqls.mustFixSystemTest, release),
    fetchBucket(jira, jqls.hyDeferredOnRelease, release),
    fetchBucket(jira, jqls.hyOnMaster, release),
    fetchBucket(jira, jqls.hyDeferredWrongTarget, release),
    fetchBucket(jira, jqls.hyMustFixWrongFv, release),
    fetchCountOnly(jira, jqls.movePending),
    fetchCountOnly(jira, jqls.deferPending),
    fetchOpenByProject(jira, release, projectKey, byProjectExclude),
  ]);

  const cfdCfiScope = `${releaseAllClause(release)} AND statusCategory != Done`;
  const [, cfdCfi] = await Promise.all([
    enrichCfdCfiCategories(jira, tid, [
      notClosed.sample,
      toBeResolved.sample,
      dev.sample,
      devTasks.sample,
      devBugs.sample,
      devCve.sample,
      devOther.sample,
      qa.sample,
      mustFix.sample,
      mfDevTasks.sample,
      mfDevBugs.sample,
      mfDevCve.sample,
      mfDevOther.sample,
      regressionProduct.sample,
      regressionTest.sample,
      systemTest.sample,
      mfRegressionProduct.sample,
      mfRegressionTest.sample,
      mfSystemTest.sample,
      hyDeferredOnRelease.sample,
      hyOnMaster.sample,
      hyDeferredWrongTarget.sample,
      hyMustFixWrongFv.sample,
      projectPack.rollup?.sample,
      ...Object.values(projectPack.byDiscipline || {}).map((d) => d.sample),
    ]),
    buildCfdCfiStrip(jira, tid, cfdCfiScope),
  ]);

  const withMustFix = (bucket, mf) => ({ ...bucket, mustFixCount: mf.count, mustFixJql: mf.jql });

  const byDiscipline = projectPack.byDiscipline;
  const hygiene = {
    hyDeferredOnRelease: packBucket('hyDeferredOnRelease', BUCKET_LABELS.hyDeferredOnRelease, hyDeferredOnRelease),
    hyOnMaster: packBucket('hyOnMaster', BUCKET_LABELS.hyOnMaster, hyOnMaster),
    hyDeferredWrongTarget: packBucket('hyDeferredWrongTarget', BUCKET_LABELS.hyDeferredWrongTarget, hyDeferredWrongTarget),
    hyMustFixWrongFv: packBucket('hyMustFixWrongFv', BUCKET_LABELS.hyMustFixWrongFv, hyMustFixWrongFv),
  };
  const hygieneTotal = Object.values(hygiene).reduce((n, b) => n + (Number(b.count) || 0), 0);
  const moveDeferCount = (Number(movePending.count) || 0) + (Number(deferPending.count) || 0);
  const moveDeferPending = {
    count: moveDeferCount,
    moveCount: Number(movePending.count) || 0,
    deferCount: Number(deferPending.count) || 0,
    jql: jqls.moveDeferPending,
    moveJql: jqls.movePending,
    deferJql: jqls.deferPending,
    label: 'still on the Move/Defer queue',
  };

  const recipients = defaultRecipients(release);
  const storyParts = [
    `${dev.count} Dev open (${mustFix.count} must-fix)`,
    `${toBeResolved.count} awaiting verification`,
    `${qa.count} Test open`,
  ];
  if (hygieneTotal) storyParts.push(`${hygieneTotal} hygiene`);
  const story = storyParts.join(' \u00b7 ');

  return {
    teamId: tid,
    release,
    jiraBaseUrl,
    story,
    moveDeferPending,
    buckets: {
      notClosed: packBucket('notClosed', BUCKET_LABELS.notClosed, notClosed),
      toBeResolved: packBucket('toBeResolved', BUCKET_LABELS.toBeResolved, toBeResolved),
      dev: packBucket('dev', BUCKET_LABELS.dev, { ...dev, mustFixCount: mustFix.count, mustFixJql: jqls.mustFix }),
      devTasks: packBucket('devTasks', BUCKET_LABELS.devTasks, withMustFix(devTasks, mfDevTasks)),
      devBugs: packBucket('devBugs', BUCKET_LABELS.devBugs, withMustFix(devBugs, mfDevBugs)),
      devCve: packBucket('devCve', BUCKET_LABELS.devCve, withMustFix(devCve, mfDevCve)),
      devOther: packBucket('devOther', BUCKET_LABELS.devOther, withMustFix(devOther, mfDevOther)),
      mustFixDevTasks: packBucket('mustFixDevTasks', `${BUCKET_LABELS.devTasks} \u00b7 must-fix`, mfDevTasks),
      mustFixDevBugs: packBucket('mustFixDevBugs', `${BUCKET_LABELS.devBugs} \u00b7 must-fix`, mfDevBugs),
      mustFixDevCve: packBucket('mustFixDevCve', `${BUCKET_LABELS.devCve} \u00b7 must-fix`, mfDevCve),
      mustFixDevOther: packBucket('mustFixDevOther', `${BUCKET_LABELS.devOther} \u00b7 must-fix`, mfDevOther),
      regressionProduct: packBucket('regressionProduct', BUCKET_LABELS.regressionProduct, withMustFix(regressionProduct, mfRegressionProduct)),
      regressionTest: packBucket('regressionTest', BUCKET_LABELS.regressionTest, withMustFix(regressionTest, mfRegressionTest)),
      systemTest: packBucket('systemTest', BUCKET_LABELS.systemTest, withMustFix(systemTest, mfSystemTest)),
      mustFixRegressionProduct: packBucket('mustFixRegressionProduct', `${BUCKET_LABELS.regressionProduct} \u00b7 must-fix`, mfRegressionProduct),
      mustFixRegressionTest: packBucket('mustFixRegressionTest', `${BUCKET_LABELS.regressionTest} \u00b7 must-fix`, mfRegressionTest),
      mustFixSystemTest: packBucket('mustFixSystemTest', `${BUCKET_LABELS.systemTest} \u00b7 must-fix`, mfSystemTest),
      qa: packBucket('qa', BUCKET_LABELS.qa, qa),
      mustFix: packBucket('mustFix', BUCKET_LABELS.mustFix, mustFix),
      disciplines: packBucket('disciplines', BUCKET_LABELS.disciplines, projectPack.rollup),
    },
    hygiene,
    byDiscipline,
    cfdCfi: cfdCfi || { total: 0, jql: '', categories: [] },
    reportRecipients: recipients,
    meta: { nextDot: jqls.nextDot, nextMajor: jqls.nextMajor, hygieneTotal, moveDeferCount, cfdCfiTotal: Number(cfdCfi?.total) || 0 },
    jql: {
      notClosed: jqls.notClosed,
      toBeResolved: jqls.toBeResolved,
      dev: jqls.dev,
      devTasks: jqls.devTasks,
      devBugs: jqls.devBugs,
      devCve: jqls.devCve,
      devOther: jqls.devOther,
      qa: jqls.qa,
      mustFix: jqls.mustFix,
      mustFixDevTasks: jqls.mustFixDevTasks,
      mustFixDevBugs: jqls.mustFixDevBugs,
      mustFixDevCve: jqls.mustFixDevCve,
      mustFixDevOther: jqls.mustFixDevOther,
      regressionProduct: jqls.regressionProduct,
      regressionTest: jqls.regressionTest,
      systemTest: jqls.systemTest,
      mustFixRegressionProduct: jqls.mustFixRegressionProduct,
      mustFixRegressionTest: jqls.mustFixRegressionTest,
      mustFixSystemTest: jqls.mustFixSystemTest,
      disciplines: jqls.disciplines,
      hyDeferredOnRelease: jqls.hyDeferredOnRelease,
      hyOnMaster: jqls.hyOnMaster,
      hyDeferredWrongTarget: jqls.hyDeferredWrongTarget,
      hyMustFixWrongFv: jqls.hyMustFixWrongFv,
      movePending: jqls.movePending,
      deferPending: jqls.deferPending,
      moveDeferPending: jqls.moveDeferPending,
      byDiscipline: Object.fromEntries(Object.entries(byDiscipline).map(([k, v]) => [k, v.jql])),
    },
  };
}

module.exports = { packBucket, getOutstandingBuckets };
