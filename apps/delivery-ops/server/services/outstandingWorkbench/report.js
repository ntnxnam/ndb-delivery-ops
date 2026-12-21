/**
 * Outstanding report HTML rendering.
 */
const { getJiraBaseUrl } = require('../../utils/getJiraBaseUrl');
const { TD, TH, TICKET_COLUMNS } = require('./constants');

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function jiraIssuesUrl(jiraBaseUrl, jql) {
  const base = String(jiraBaseUrl || getJiraBaseUrl()).replace(/\/$/, '');
  return `${base}/issues/?jql=${encodeURIComponent(jql || '')}`;
}

function joinOrDash(list) {
  return Array.isArray(list) && list.length ? list.join(', ') : '—';
}

function fmtDate(iso) {
  return iso ? String(iso).slice(0, 10) : '—';
}

function chipSortRank(row) {
  let n = 0;
  if (row?.isMustFix) n += 4;
  if (row?.isDeferred) n += 2;
  if (row?.cfdCfiCategory) n += 1;
  return n;
}

function mustFixFirst(rows) {
  return [...(rows || [])].sort((a, b) => {
    const d = chipSortRank(b) - chipSortRank(a);
    return d || String(a.key).localeCompare(String(b.key));
  });
}

function cfdCfiBucketFromStrip(cfdCfi) {
  const categories = Array.isArray(cfdCfi?.categories) ? cfdCfi.categories : [];
  const byKey = new Map();
  for (const cat of categories) {
    for (const row of cat.sample || []) {
      if (!row?.key || byKey.has(row.key)) continue;
      byKey.set(row.key, {
        ...row,
        cfdCfiCategory: row.cfdCfiCategory || cat.name || null,
      });
    }
  }
  return {
    count: Number(cfdCfi?.total) || byKey.size,
    jql: cfdCfi?.jql || '',
    sample: [...byKey.values()],
    truncated: Number(cfdCfi?.total) > byKey.size,
  };
}

function ticketRowHtml(row, jiraBaseUrl, showChip) {
  const base = String(jiraBaseUrl || getJiraBaseUrl()).replace(/\/$/, '');
  const href = `${base}/browse/${encodeURIComponent(row.key)}`;
  const mustFixChip =
    showChip && row.isMustFix
      ? ' <span style="display:inline-block;padding:1px 6px;border-radius:8px;background:#fee2e2;color:#b91c1c;font-size:10px;font-weight:700;">Must-fix</span>'
      : '';
  const deferredChip =
    showChip && row.isDeferred
      ? ' <span style="display:inline-block;padding:1px 6px;border-radius:8px;background:#ffedd5;color:#c2410c;font-size:10px;font-weight:700;">Allowed deferral</span>'
      : '';
  const cfdCfiChip =
    showChip && row.cfdCfiCategory
      ? ` <span style="display:inline-block;padding:1px 6px;border-radius:8px;background:#dbeafe;color:#1e40af;font-size:10px;font-weight:700;">${escapeHtml(row.cfdCfiCategory)}</span>`
      : '';
  const chip = `${mustFixChip}${deferredChip}${cfdCfiChip}`;
  return `<tr>
    <td style="${TD}white-space:nowrap;"><a href="${escapeHtml(href)}" style="color:#2563eb;text-decoration:none;font-weight:600;">${escapeHtml(row.key)}</a>${chip}</td>
    <td style="${TD}">${escapeHtml(row.summary || '—')}</td>
    <td style="${TD}">${escapeHtml(row.status || '—')}</td>
    <td style="${TD}">${escapeHtml(joinOrDash(row.affectedVersions))}</td>
    <td style="${TD}">${escapeHtml(joinOrDash(row.fixVersions))}</td>
    <td style="${TD}">${escapeHtml(row.assignee || '—')}</td>
    <td style="${TD}">${escapeHtml(row.qaContact || '—')}</td>
    <td style="${TD}">${escapeHtml(row.priority || '—')}</td>
    <td style="${TD}">${escapeHtml(row.issueType || '—')}</td>
    <td style="${TD}">${escapeHtml(joinOrDash(row.components))}</td>
    <td style="${TD}white-space:nowrap;">${escapeHtml(fmtDate(row.dueDate))}</td>
    <td style="${TD}white-space:nowrap;">${escapeHtml(fmtDate(row.created))}</td>
    <td style="${TD}white-space:nowrap;">${escapeHtml(fmtDate(row.updated))}</td>
  </tr>`;
}

/** Ticket table with count + Open in JIRA header; must-fix-first when chips are shown. */
function ticketTableHtml(title, bucket, jiraBaseUrl, { showChip = true, level = 3 } = {}) {
  const count = Number(bucket?.count) || 0;
  if (!bucket || count <= 0) return '';
  const rows = showChip ? mustFixFirst(bucket.sample) : [...(bucket.sample || [])];
  const url = jiraIssuesUrl(jiraBaseUrl, bucket.jql);
  const shown = rows.length;
  const note =
    count > shown
      ? `<span style="font-size:12px;color:#71717a;font-weight:400;"> · Showing ${shown} of ${count}</span>`
      : '';
  const fs = level === 3 ? 15 : 13;
  return `
  <div style="margin:0 0 18px;width:100%;">
    <div style="margin:0 0 6px;font-size:${fs}px;font-weight:650;">
      ${escapeHtml(title)} — ${count}${note}
      <a href="${escapeHtml(url)}" style="font-size:12px;font-weight:400;color:#2563eb;margin-left:8px;">Open in JIRA ↗</a>
    </div>
    <div style="width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;">
      <table style="width:100%;min-width:640px;border-collapse:collapse;table-layout:auto;">
        <thead><tr>${TICKET_COLUMNS.map((c) => `<th style="${TH}">${c}</th>`).join('')}</tr></thead>
        <tbody>${rows.map((r) => ticketRowHtml(r, jiraBaseUrl, showChip)).join('')}</tbody>
      </table>
    </div>
  </div>`;
}

function ticketSectionsHtml(buckets, jiraBaseUrl, cfdCfi) {
  // Same chip set as UI drill: Must-fix · Allowed deferral · CFI/CFD category.
  const mustFix = ticketTableHtml('MUST FIX', buckets.mustFix, jiraBaseUrl, { showChip: true });
  const cve = ticketTableHtml('CVE', buckets.devCve, jiraBaseUrl, { showChip: true });
  const regProduct = ticketTableHtml('Product', buckets.regressionProduct, jiraBaseUrl, {
    level: 4,
    showChip: true,
  });
  const regTest = ticketTableHtml('Test', buckets.regressionTest, jiraBaseUrl, {
    level: 4,
    showChip: true,
  });
  const regression =
    regProduct || regTest
      ? `<h2 style="font-size:16px;margin:18px 0 8px;">REGRESSION</h2>${regProduct}${regTest}`
      : '';
  const systemTest = ticketTableHtml('SYSTEM TEST', buckets.systemTest, jiraBaseUrl, {
    showChip: true,
  });
  const cfdCfiTable = ticketTableHtml(
    'CFI / CFD',
    cfdCfiBucketFromStrip(cfdCfi),
    jiraBaseUrl,
    { showChip: true }
  );
  return [mustFix, cve, regression, systemTest, cfdCfiTable].filter(Boolean).join('\n');
}

function buildOutstandingReportHtml(data) {
  const {
    release,
    story: storyIn,
    buckets = {},
    moveDeferPending = null,
    jiraBaseUrl,
    cfdCfi = null,
  } = data || {};
  if (!release) {
    throw Object.assign(new Error('release is required for report HTML'), { statusCode: 400 });
  }
  const cfdCfiTile =
    cfdCfi && (Number(cfdCfi.total) > 0 || cfdCfi.jql)
      ? {
          label: cfdCfi.label || 'CFI / CFD',
          count: Number(cfdCfi.total) || 0,
          jql: cfdCfi.jql || '',
        }
      : { label: 'CFI / CFD', count: 0, jql: cfdCfi?.jql || '' };

  // Always render a cell (match UI empty tiles) — never drop a hero card.
  const tile = (b, ofWhich, fallbackLabel = '—') => {
    const label = b?.label || fallbackLabel;
    const count = Number(b?.count) || 0;
    const jql = b?.jql || '';
    const url = jql ? jiraIssuesUrl(jiraBaseUrl, jql) : '';
    const mfN = Number(ofWhich?.count) || 0;
    const mfUrl = ofWhich?.jql ? jiraIssuesUrl(jiraBaseUrl, ofWhich.jql) : '';
    const hintHtml =
      mfN > 0 && mfUrl
        ? `<div style="font-size:11px;color:#52525b;margin-top:2px;">of which <a href="${escapeHtml(mfUrl)}" style="color:#2563eb;text-decoration:none;font-weight:600;">${mfN} must-fix</a></div>`
        : '';
    const countHtml = url
      ? `<a href="${escapeHtml(url)}" style="font-size:clamp(20px,2.5vw,26px);font-weight:650;color:#18181b;text-decoration:none;">${count}</a>`
      : `<span style="font-size:clamp(20px,2.5vw,26px);font-weight:650;color:#18181b;">${count}</span>`;
    const jiraLink = url
      ? `<div style="margin-top:4px;"><a href="${escapeHtml(url)}" style="font-size:12px;color:#2563eb;">Open in JIRA ↗</a></div>`
      : '';
    return `
      <td style="width:25%;padding:10px 12px;border:1px solid #e4e4e7;vertical-align:top;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.04em;color:#71717a;">${escapeHtml(label)}</div>
        ${countHtml}
        ${hintHtml}
        ${jiraLink}
      </td>`;
  };

  const mustFix = buckets.mustFix || {};
  const mustFixN = Number(mustFix.count) || 0;
  const ofWhich = (b) => {
    const n = Number(b?.mustFixCount) || 0;
    if (n <= 0) return null;
    return { count: n, jql: b.mustFixJql || buckets.mustFix?.jql };
  };
  const story =
    storyIn ||
    `${Number(buckets.dev?.count) || 0} Dev open (${mustFixN} must-fix) on ${release}`;

  const mdCount = Number(moveDeferPending?.count) || 0;
  const mdUrl = moveDeferPending?.jql
    ? jiraIssuesUrl(jiraBaseUrl, moveDeferPending.jql)
    : '';
  const moveDeferLine =
    mdCount > 0 && mdUrl
      ? `<p style="margin:0 0 16px;font-size:14px;"><a href="${escapeHtml(mdUrl)}" style="color:#18181b;font-weight:650;text-decoration:underline;">${mdCount}</a> still on the Move/Defer queue</p>`
      : '';

  // Hero rows match Outstanding UI: headline (Dev open · Must-fix) · Dev · Test · KPI.
  // Tables: MUST FIX · CVE · REGRESSION · SYSTEM TEST · CFI/CFD — chips on every row.
  // Width: 99% of body; ticket tables scroll horizontally on narrow viewports.
  const groupHeading = (label) =>
    `<p style="margin:12px 0 6px;font-size:11px;font-weight:650;text-transform:uppercase;letter-spacing:0.04em;color:#71717a;">${escapeHtml(label)}</p>`;

  return `<!-- Outstanding | ${escapeHtml(release)} | ${new Date().toISOString().slice(0, 10)} -->
<!-- audience: team-exec -->
<div style="box-sizing:border-box;width:99%;max-width:99%;margin:0 auto;padding:0 0.5%;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#18181b;font-size:14px;line-height:1.4;">
  <h1 style="font-size:clamp(18px,2.2vw,22px);margin:0 0 6px;">${escapeHtml(release)} — Outstanding work</h1>
  <p style="margin:0 0 8px;font-size:14px;">${escapeHtml(story)}</p>
  ${moveDeferLine}

  <div style="width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 0 8px;">
    <table style="width:100%;max-width:480px;border-collapse:collapse;">
      <tr>
        ${tile(buckets.dev, ofWhich(buckets.dev) || (mustFixN ? { count: mustFixN, jql: mustFix.jql } : null), 'Dev open')}
        ${tile(buckets.mustFix, null, 'Must-fix')}
      </tr>
    </table>
  </div>

  ${groupHeading('Dev')}
  <div style="width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 0 8px;">
    <table style="width:100%;min-width:560px;border-collapse:collapse;">
      <tr>
        ${tile(buckets.devTasks, ofWhich(buckets.devTasks), 'Task / Unit Test')}
        ${tile(buckets.devBugs, ofWhich(buckets.devBugs), 'Bug / Improvement')}
        ${tile(buckets.devCve, ofWhich(buckets.devCve), 'CVE')}
        ${tile(buckets.devOther, ofWhich(buckets.devOther), 'Dev other')}
      </tr>
    </table>
  </div>

  ${groupHeading('Test')}
  <div style="width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 0 8px;">
    <table style="width:100%;max-width:480px;border-collapse:collapse;">
      <tr>
        ${tile(buckets.toBeResolved, null, 'Awaiting Verification')}
        ${tile(buckets.qa, null, 'Test open')}
      </tr>
    </table>
  </div>

  ${groupHeading('KPI')}
  <div style="width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 0 20px;">
    <table style="width:100%;min-width:560px;border-collapse:collapse;">
      <tr>
        ${tile(buckets.regressionProduct, ofWhich(buckets.regressionProduct), 'Regression – Product')}
        ${tile(buckets.regressionTest, ofWhich(buckets.regressionTest), 'Regression – Test')}
        ${tile(buckets.systemTest, ofWhich(buckets.systemTest), 'System-Test')}
        ${tile(cfdCfiTile, null, 'CFI / CFD')}
      </tr>
    </table>
  </div>

  ${ticketSectionsHtml(buckets, jiraBaseUrl, cfdCfi)}

  <p style="font-size:13px;margin-top:20px;word-break:break-word;">
    For live data, please use
    <a href="http://ndb-qa.dev.nutanix.com:8899/release-outstanding-work" style="color:#2563eb;">http://ndb-qa.dev.nutanix.com:8899/release-outstanding-work</a>
  </p>
</div>
<div style="display:none;">${escapeHtml(story)}</div>`;
}

module.exports = {
  escapeHtml,
  jiraIssuesUrl,
  joinOrDash,
  fmtDate,
  chipSortRank,
  mustFixFirst,
  cfdCfiBucketFromStrip,
  ticketRowHtml,
  ticketTableHtml,
  ticketSectionsHtml,
  buildOutstandingReportHtml,
};
