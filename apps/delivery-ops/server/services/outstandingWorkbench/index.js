/**
 * Outstanding workbench barrel — re-exports all sub-modules.
 * Original 1219-line file split into sub-modules each ≤300 lines.
 */
const { getOutstandingBuckets } = require('./buckets');
const { previewOrSendOutstandingReport } = require('./email');
const { buildOutstandingJqls } = require('./jql');
const { buildOutstandingReportHtml } = require('./report');
const { defaultRecipients } = require('./team');
const { DEFAULT_REPORT_TO } = require('./constants');

module.exports = {
  getOutstandingBuckets,
  previewOrSendOutstandingReport,
  buildOutstandingJqls,
  buildOutstandingReportHtml,
  defaultRecipients,
  DEFAULT_REPORT_TO,
};
