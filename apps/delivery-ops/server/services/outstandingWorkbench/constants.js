/**
 * Outstanding workbench — constants. Pure values; no team-specific logic.
 */
const { getFieldId } = require('../../utils/jiraFieldsConfig');
const { withExtraTicketFields } = require('../../utils/ticketRowFields');

const {
  RELEASE_VERSIONS_CC_CONFIG_PATH: CC_CONFIG_PATH,
  RELEASE_VERSIONS_EMAIL_CONFIG_PATH: RELEASE_EMAIL_CONFIG_PATH,
} = require('../../utils/teamConfig');

const DEFAULT_LEADERSHIP_CC = [
  'ndb-tech-leads@nutanix.com',
  'ndb-managers@nutanix.com',
];

const SAMPLE_LIMIT = 80;
const PROJECT_PAGE_SIZE = 100;
const PROJECT_MAX_PAGES = 50;
const QA_CONTACT_FIELD = getFieldId('qaContact') || getFieldId('qaContact');
const OUTSTANDING_FIELDS = withExtraTicketFields(
  [
    'summary',
    'status',
    'issuetype',
    'priority',
    'fixVersions',
    'versions',
    'labels',
    'assignee',
    QA_CONTACT_FIELD,
    'updated',
  ].join(',')
);

const PROJECT_LABELS = {
  TECHPUBS: 'TechPubs / Docs',
  SDL: 'Security (SDL)',
  LEG: 'Legal',
  SR: 'Security Review',
  NDBQUAL: 'NDB Quality',
  OSS: 'OSS / Third-party',
};

const DEFAULT_REPORT_TO = 'ndb-exec-updates@nutanix.com';

const BUCKET_LABELS = {
  notClosed: 'Not Closed',
  toBeResolved: 'Awaiting Verification',
  dev: 'Dev open',
  devTasks: 'Task / Unit Test',
  devBugs: 'Bug / Improvement',
  devCve: 'CVE',
  devOther: 'Dev other',
  qa: 'Test open',
  disciplines: 'Companion / cross functional teams',
  mustFix: 'Must-fix',
  regressionProduct: 'Regression – Product',
  regressionTest: 'Regression – Test',
  systemTest: 'System-Test',
  hyDeferredOnRelease: 'Deferred, still on this FV',
  hyOnMaster: 'On master',
  hyDeferredWrongTarget: 'Deferred, wrong target FV',
  hyMustFixWrongFv: 'Must-fix, FV \u2260 release',
};

const PORTFOLIO_TYPES = 'Feature, Initiative, Epic, X-FEAT, Capability, Test';
const DEV_GROUP_TYPES = {
  tasks: 'Task, "Unit Test"',
  bugs: 'Bug, Improvement',
  cve: 'CVE',
};
const MASTER_FIX_VERSION = 'master';

const TICKET_COLUMNS = [
  'Key',
  'Summary',
  'Status',
  'Affected Version',
  'Fix Version',
  'Assignee',
  'QA Contact',
  'Priority',
  'Issue Type',
  'Component',
  'Due Date',
  'Created',
  'Updated',
];

module.exports = {
  DEFAULT_LEADERSHIP_CC,
  CC_CONFIG_PATH,
  RELEASE_EMAIL_CONFIG_PATH,
  SAMPLE_LIMIT,
  PROJECT_PAGE_SIZE,
  PROJECT_MAX_PAGES,
  QA_CONTACT_FIELD,
  OUTSTANDING_FIELDS,
  PROJECT_LABELS,
  DEFAULT_REPORT_TO,
  BUCKET_LABELS,
  PORTFOLIO_TYPES,
  DEV_GROUP_TYPES,
  MASTER_FIX_VERSION,
  TICKET_COLUMNS,
};
