/**
 * Release Quality — Confluence storage XML and publish for the monthly / quarterly update page.
 */
const { loadConfig } = require('./qualityLoopShared');

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function statusCell(cfg, status) {
  const color = cfg.confluence?.colors?.[status] || cfg.statusColors?.[status] || '#dfe1e6';
  const label = cfg.statusLabels?.[status] || status;
  return `<td style="background-color:${color};">${esc(label)}</td>`;
}
const valueText = (v, unit = '') => (v == null ? 'Not available' : `${v}${unit}`);
const targetText = (t, unit = '') => (t ? `${t.operator} ${t.value}${unit}` : 'Track trend');
function deltaText(row) {
  if (row.value == null || row.prevValue == null) return '—';
  const d = row.value - row.prevValue;
  return d === 0 ? 'No change' : `${d > 0 ? '+' : ''}${d}${row.unit || ''}`;
}

function buildConfluenceStorage(data) {
  const cfg = loadConfig();
  const monthLabel = data.scorecardMonth?.monthLabel || data.window.label;
  let xml = `<p>${esc(data.storyLine)}</p>`;

  xml += '<h2>The loop</h2><table><tbody>';
  xml += '<tr><th>Stage</th><th>Value</th><th>Status</th><th>Target</th></tr>';
  for (const st of data.stages || []) {
    xml += `<tr><td>${esc(st.label)}</td><td>${esc(valueText(st.value))}</td>${statusCell(cfg, st.status)}<td>${esc(targetText(st.target))}</td></tr>`;
  }
  xml += '</tbody></table>';
  xml += `<p><em>${esc(data.window.label)}${data.window.start ? ` (${esc(data.window.start)} to ${esc(data.window.end)})` : ''}</em></p>`;

  xml += `<h2>Scorecard · ${esc(monthLabel)}</h2><table><tbody>`;
  xml += '<tr><th>Metric</th><th>Status</th><th>Value</th><th>Target</th><th>vs previous month</th><th>Breakdown</th></tr>';
  for (const row of data.scorecard || []) {
    xml += `<tr><td>${esc(row.label)}</td>${statusCell(cfg, row.status)}<td>${esc(valueText(row.value, row.unit))}</td>`
      + `<td>${esc(targetText(row.target, row.unit))}</td><td>${esc(deltaText(row))}</td><td>${esc(row.breakdown || '')}</td></tr>`;
  }
  xml += '</tbody></table>';
  xml += '<p><em>*Numbers are as recorded on last day of the month</em></p>';
  if (data.highlights) xml += `<h3>Highlights</h3><p>${esc(data.highlights)}</p>`;
  return xml;
}

async function publishPage({ title, storage }) {
  const cfg = loadConfig();
  const shared = await import('@portfolio-delivery-ops/shared');
  const baseEnv = shared.loadEnv({ requirePat: false });
  const confluenceBaseUrl = process.env.CONFLUENCE_BASE_URL || baseEnv.confluenceBaseUrl;
  const confluencePat = process.env.CONFLUENCE_PAT || baseEnv.confluencePat;
  if (!confluenceBaseUrl || !confluencePat) {
    const e = new Error('Confluence is not configured on the server (CONFLUENCE_BASE_URL and CONFLUENCE_PAT).');
    e.statusCode = 503;
    throw e;
  }
  const confluence = new shared.ConfluenceConnector({ ...baseEnv, confluenceBaseUrl, confluencePat });
  const existing = await confluence.findChildByTitle(cfg.confluence.parentPageId, title);
  let page;
  if (existing) {
    const cur = await confluence.getPage(existing.id);
    page = await confluence.updatePage({ pageId: existing.id, title, bodyStorage: storage, expectedVersion: cur.version });
  } else {
    page = await confluence.createPage({ spaceKey: cfg.confluence.spaceKey, parentId: cfg.confluence.parentPageId, title, bodyStorage: storage });
  }
  const pageUrl = page?.id ? `${confluenceBaseUrl.replace(/\/+$/, '')}/pages/viewpage.action?pageId=${page.id}` : null;
  return { pageId: page?.id, title: page?.title || title, url: pageUrl, updated: !!existing };
}

module.exports = { buildConfluenceStorage, publishPage };
