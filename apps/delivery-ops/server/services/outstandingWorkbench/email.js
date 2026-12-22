/**
 * Email sending for outstanding workbench.
 */
const { sendEmailDirect } = require('../emailService');
const { defaultRecipients, uniqEmails } = require('./team');
const { buildOutstandingReportHtml } = require('./report');

async function previewOrSendOutstandingReport({
  token,
  teamId,
  release,
  to,
  cc,
  previewOnly,
  outstandingData,
}) {
  if (!release) {
    const err = new Error('release is required');
    err.statusCode = 400;
    throw err;
  }

  // Lazy require to avoid circular dependency with buckets.js
  const { getOutstandingBuckets } = require('./buckets');

  const data =
    outstandingData ||
    (await getOutstandingBuckets({ token, teamId, release }));

  const defaults = defaultRecipients(release);
  const toList = Array.isArray(to) && to.length ? uniqEmails(to) : defaults.to;
  // CC is server-owned — ignore client cc.
  const ccList = defaults.cc;
  const dateStr = new Date().toISOString().slice(0, 10);
  const subject = `${release} - outstanding work - post PG gate report - ${dateStr}`;
  const html = buildOutstandingReportHtml(data);

  if (previewOnly) {
    return {
      preview: true,
      subject,
      to: toList,
      cc: ccList,
      html,
      story: data.story,
      buckets: data.buckets,
    };
  }

  if (!toList.length) {
    const err = new Error('At least one To recipient is required');
    err.statusCode = 400;
    throw err;
  }

  const info = await sendEmailDirect({
    to: toList.join(', '),
    cc: ccList.length ? ccList.join(', ') : undefined,
    subject,
    html,
  });

  return {
    preview: false,
    sent: true,
    subject,
    to: toList,
    cc: ccList,
    messageId: info.messageId,
    story: data.story,
  };
}

module.exports = {
  previewOrSendOutstandingReport,
};
