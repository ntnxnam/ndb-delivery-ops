/**
 * Dense Release Status Email HTML — matches NDB-2.11 2026-03-19 .eml template.
 * Route-agnostic renderer: (intelligence, items, aiSummary) → HTML string.
 * No PNG, no Gantt. Review-before-send.
 */

const { escapeHtml } = require('./emailHtmlSanitize');
const { getFieldValue } = require('./jiraFieldsConfig');

const JIRA_BASE = 'https://jira.nutanix.com';

function ticketUrl(key) {
  return `${JIRA_BASE}/browse/${encodeURIComponent(String(key).trim())}`;
}

function fmtRiskBadge(risk) {
  const v = String(risk || '').toLowerCase();
  if (v.includes('green')) return { bg: '#e6f4ea', color: '#137333', label: 'Green - On Track' };
  if (v.includes('yellow')) return { bg: '#fef7e0', color: '#b7791f', label: 'Yellow - Slight Risk' };
  if (v.includes('red')) return { bg: '#fce8e6', color: '#c5221f', label: 'Red - Big Risk' };
  return { bg: '#f1f3f4', color: '#5f6368', label: 'Not Set' };
}

function getRiskIndicator(item) {
  const fv = getFieldValue(item.fields || item, 'riskIndicator');
  if (fv && fv.value) return String(fv.value);
  const raw = item.fields?.customfield_23560;
  if (raw) {
    if (typeof raw === 'object') return String(raw.value || raw.name || '');
    return String(raw);
  }
  return '';
}

function getPriority(item) {
  const fv = getFieldValue(item.fields || item, 'priority');
  if (fv && fv.value) return String(fv.value);
  return item.fields?.priority?.name || item.priority?.name || item.priority || 'Unknown';
}

function getStatus(item) {
  return item.fields?.status?.name || item.status || 'Unknown';
}

function getDateField(item, fieldKey) {
  const fv = getFieldValue(item.fields || item, fieldKey);
  if (fv && fv.value) return String(fv.value);
  const idMap = {
    codeComplete: 'customfield_11067',
    commitGate: 'customfield_35863',
    promotionGate: 'customfield_35864',
  };
  const id = idMap[fieldKey];
  if (id && item.fields && item.fields[id]) return String(item.fields[id] || '');
  return '';
}

function fmtShortDate(v) {
  if (!v || v === 'Not Set' || v === 'N/A') return null;
  const s = String(v).trim();
  // expect YYYY-MM-DD from JIRA
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00`);
    if (isNaN(d.getTime())) return s;
    return `${String(d.getDate()).padStart(2, '0')}/${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]}`;
  }
  return s;
}

function fmtGateDates(item) {
  const cc = fmtShortDate(getDateField(item, 'codeComplete'));
  const cg = fmtShortDate(getDateField(item, 'commitGate'));
  const pg = fmtShortDate(getDateField(item, 'promotionGate'));
  const parts = [];
  if (cc) parts.push(`Code Complete: ${cc}`);
  if (cg) parts.push(`CG: ${cg}`);
  if (pg) parts.push(`PG: ${pg}`);
  return parts.join(' - ');
}

function isDoneCategory(item) {
  const sc = item.fields?.status?.statusCategory?.name || item.fields?.status?.statusCategory?.key || '';
  const st = String(item.fields?.status?.name || item.status || '').toLowerCase();
  return sc.toLowerCase() === 'done' || st === 'closed' || st === 'done';
}

function hasMissingGate(item) {
  if (isDoneCategory(item)) return false; // Closed/Done items don't need gate dates flagged
  return !getDateField(item, 'commitGate') || !getDateField(item, 'promotionGate');
}

function buildBreakdownTable(selfReportedRisk, total) {
  const rows = [
    { label: '🟢 Green - On Track', count: selfReportedRisk.green || 0, color: '#00AA66' },
    { label: '🟡 Yellow - Slight Risk', count: selfReportedRisk.yellow || 0, color: '#FFC400' },
    { label: '🔴 Red - Big Risk', count: selfReportedRisk.red || 0, color: '#DE350B' },
    { label: '⚪ Not Set', count: selfReportedRisk.notSet || 0, color: '#6c757d' },
  ];
  const trs = rows.map(r => {
    const pct = total ? Math.round((r.count / total) * 100) : 0;
    return `<tr>
      <td style="padding:6px 8px;border:1px solid #1a1a1a;font-size:0.9375rem;">${escapeHtml(r.label)}</td>
      <td style="padding:6px 8px;border:1px solid #1a1a1a;font-size:0.9375rem;text-align:center;">${r.count}</td>
      <td style="padding:6px 8px;border:1px solid #1a1a1a;font-size:0.9375rem;text-align:center;">${pct}%</td>
    </tr>`;
  }).join('');
  return `<h2 style="font-size:1rem;font-weight:600;color:#1a1a1a;border-bottom:1px solid #1a1a1a;padding-bottom:0.5rem;margin-top:2rem;margin-bottom:1rem;">Project Breakdown Summary</h2>
<table style="width:100%;border-collapse:collapse;margin-bottom:1.5rem;border:1px solid #1a1a1a;">
  <thead><tr>
    <th style="padding:6px 8px;border:1px solid #1a1a1a;background:#f5f5f5;text-align:left;font-size:0.9375rem;">Risk Level</th>
    <th style="padding:6px 8px;border:1px solid #1a1a1a;background:#f5f5f5;text-align:center;font-size:0.9375rem;">Count</th>
    <th style="padding:6px 8px;border:1px solid #1a1a1a;background:#f5f5f5;text-align:center;font-size:0.9375rem;">Percentage</th>
  </tr></thead>
  <tbody>
    ${trs}
    <tr style="background:#f5f5f5;font-weight:600;">
      <td style="padding:6px 8px;border:1px solid #1a1a1a;font-size:0.9375rem;">TOTAL</td>
      <td style="padding:6px 8px;border:1px solid #1a1a1a;font-size:0.9375rem;text-align:center;">${total}</td>
      <td style="padding:6px 8px;border:1px solid #1a1a1a;font-size:0.9375rem;text-align:center;">100%</td>
    </tr>
  </tbody>
</table>`;
}

function extractNarrativeSnippet(suValue) {
  if (!suValue || typeof suValue !== 'string') return '';
  const clean = suValue.replace(/\{[^}]+\}/g, ' ').replace(/\s+/g, ' ').trim();
  if (clean.length < 20) return '';
  // Prefer sentence containing recovery/risk/blocker/next steps, else first substantial sentence
  const sentences = clean.split(/(?<=[.!?])\s+/);
  const hit = sentences.find(s => /(path to green|recovery|mitigat|next steps|plan|risk|blocker|waiting|pending|target|eta)/i.test(s) && s.length > 20);
  const chosen = (hit || sentences.find(s => s.length > 20) || clean).trim();
  return chosen.slice(0, 140).replace(/,$/, '');
}

/**
 * Yellow/Red why — VP phrasing, already synthesized. Never instructs reader to check a field.
 * Order: child ticket count → date slips (checkpointHistory moved N) → data misses (47780/55664) with status-update fallback → QI only post-CG.
 * @param {object} item - JIRA issue with fields
 * @param {object} [checkpointHistory] - optional { [key]: { codeComplete:[], commitGate:[], promotionGate:[] } }
 * @param {object} [breakdownDataMap] - optional { [key]: { trulyOpenCount, total } } or similar
 * @param {object} [gateDates] - optional release gate boundary { currentCGDate, currentPGDate, currentCCDate } or dateMetrics
 */
function getWhyLines(item, checkpointHistory = null, breakdownDataMap = null, gateDates = null) {
  const lines = [];
  const ind = getRiskIndicator(item).toLowerCase();
  const isGreen = ind.includes('green');
  const isYellowRed = ind.includes('yellow') || ind.includes('red');
  // Highlights (Green) should also show detail parity — see AUDIT 2026-12-09. Only Not Set/unknown skip.
  if (!isGreen && !isYellowRed) return lines;

  // 1. Child ticket count — open work load
  try {
    let openCount = null;
    if (breakdownDataMap && breakdownDataMap[item.key] != null) {
      const bd = breakdownDataMap[item.key];
      if (typeof bd === 'number') openCount = bd;
      else if (bd && typeof bd.trulyOpenCount === 'number') openCount = bd.trulyOpenCount;
      else if (bd && typeof bd.open === 'number') openCount = bd.open;
      else if (bd && Array.isArray(bd)) openCount = bd.filter(x => x && x.statusCategory !== 'Done' && String(x.status).toLowerCase() !== 'closed' && String(x.status).toLowerCase() !== 'done').length;
    } else if (item.breakdown && typeof item.breakdown.trulyOpenCount === 'number') {
      openCount = item.breakdown.trulyOpenCount;
    } else if (item.fields && Array.isArray(item.fields.subtasks)) {
      // Fallback: count non-done subtasks if present
      const subs = item.fields.subtasks;
      const openSubs = subs.filter(st => {
        const s = (st.fields?.status?.name || st.status || '').toLowerCase();
        const cat = (st.fields?.status?.statusCategory?.name || '').toLowerCase();
        return cat !== 'done' && s !== 'closed' && s !== 'done';
      });
      if (subs.length > 0) openCount = openSubs.length;
    }
    if (openCount != null && openCount > 0) {
      lines.push(`${openCount} open child ticket${openCount === 1 ? '' : 's'} remaining`);
    }
  } catch (_) { /* count optional */ }

  // 2. Date slips — checkpointHistory moved N times + gate boundary check (applies to Green too — parity)
  try {
    if (checkpointHistory && checkpointHistory[item.key]) {
      const hist = checkpointHistory[item.key];
      const gateFields = ['codeComplete', 'commitGate', 'promotionGate'];
      const labels = { codeComplete: 'CC', commitGate: 'CG', promotionGate: 'PG' };
      for (const f of gateFields) {
        const arr = hist[f];
        if (Array.isArray(arr) && arr.length > 1) {
          const moves = arr.length - 1;
          const uniq = [...new Set(arr.map(e => (e && (e.date || e.value || e.from || ''))).filter(Boolean))];
          const weekInfo = uniq.length > 1 ? ` · ${uniq.length} distinct dates` : '';
          let boundary = '';
          if (gateDates) {
            const releaseGateKey = f === 'codeComplete' ? (gateDates.currentCCDate || gateDates.ccDate) : f === 'commitGate' ? (gateDates.currentCGDate || gateDates.cgDate) : (gateDates.currentPGDate || gateDates.pgDate);
            const itemGateVal = getDateField(item, f);
            if (releaseGateKey && itemGateVal) {
              const relD = new Date(String(releaseGateKey).trim());
              const itemD = new Date(String(itemGateVal).trim());
              if (!isNaN(relD.getTime()) && !isNaN(itemD.getTime())) {
                if (itemD > relD) {
                  const overDays = Math.round((itemD - relD) / 86400000);
                  boundary = ` — now ${overDays} days past ${labels[f]} boundary (${fmtShortDate(releaseGateKey) || releaseGateKey})`;
                } else {
                  const toDays = Math.round((relD - itemD) / 86400000);
                  // For Green, show on-track distance — proves gate is met
                  if (isGreen) boundary = ` — ${toDays} days to ${labels[f]} boundary (${fmtShortDate(releaseGateKey) || releaseGateKey})`;
                }
              }
            }
          }
          lines.push(`${labels[f]} date moved ${moves} time${moves === 1 ? '' : 's'}${weekInfo}${boundary}`);
        }
      }
    }
    // Boundary check even without checkpointHistory (applies to Green too)
    if (gateDates) {
      const checks = [
        { field: 'commitGate', label: 'CG', releaseVal: gateDates.currentCGDate || gateDates.cgDate },
        { field: 'promotionGate', label: 'PG', releaseVal: gateDates.currentPGDate || gateDates.pgDate },
        { field: 'codeComplete', label: 'CC', releaseVal: gateDates.currentCCDate || gateDates.ccDate },
      ];
      for (const { field, label, releaseVal } of checks) {
        if (!releaseVal) continue;
        const itemGateVal = getDateField(item, field);
        if (!itemGateVal) continue;
        const relD = new Date(String(releaseVal).trim());
        const itemD = new Date(String(itemGateVal).trim());
        if (!isNaN(relD.getTime()) && !isNaN(itemD.getTime())) {
          const alreadyCounted = checkpointHistory && checkpointHistory[item.key] && Array.isArray(checkpointHistory[item.key][field]) && checkpointHistory[item.key][field].length > 1;
          if (alreadyCounted) continue;
          if (itemD > relD) {
            const overDays = Math.round((itemD - relD) / 86400000);
            lines.push(`${label} ${fmtShortDate(itemGateVal)} — ${overDays} days past ${label} boundary (${fmtShortDate(releaseVal)})`);
          } else if (isGreen) {
            const toDays = Math.round((relD - itemD) / 86400000);
            lines.push(`${label} ${fmtShortDate(itemGateVal)} — ${toDays} days to ${label} boundary (${fmtShortDate(releaseVal)}) — on track`);
          }
        }
      }
    }
  } catch (_) { /* slips optional */ }

  // 3. Data misses — Risk Assessment (47780) / Path to Green (55664) with status-update fallback
  // For Green: skip recovery gap messaging — show statusUpdate narrative as positive update if present
  const assess = getFieldValue(item.fields || item, 'riskAssessment');
  const ptg = getFieldValue(item.fields || item, 'pathToGreen');
  const suRaw = getFieldValue(item.fields || item, 'statusUpdate');
  const suText = suRaw && suRaw.value ? String(suRaw.value) : '';
  const assessMissing = !assess || !assess.value || String(assess.value).trim() === '' || String(assess.value).trim() === 'Not Set';
  const ptgMissing = !ptg || !ptg.value || String(ptg.value).trim() === '' || String(ptg.value).trim() === 'Not Set';
  const snippet = extractNarrativeSnippet(suText);
  if (isGreen) {
    if (snippet) lines.push(snippet);
  } else {
    if (ptgMissing && assessMissing && snippet) {
      lines.push(snippet);
    } else {
      if (ptgMissing && snippet) {
        lines.push(snippet);
      } else if (ptgMissing) {
        lines.push('Recovery outlook not yet detailed in tracking fields');
      }
    }
  }

  // 4. QI only post-CG — QI Not Set is normal before CG, suppress
  // Dense email has no dedicated QI field; only flag if breakdownDataMap explicitly carries QI gap post-CG
  try {
    const phase = (item.fields?.status?.name || item.status || item.phase || '').toLowerCase();
    const isPostCg = ['cg met', 'pg met', 'shipped', 'commit gate met', 'promotion gate met'].some(p => phase.includes(p));
    // QI only expected from CG onward — pre-CG Not Set is normal (per 2026-12-08 feedback)
    // Do not use cgInPast alone: a Coding item with CG date in past is lagging, but QI gap is not the primary signal
    const shouldCheckQi = isPostCg;
    if (shouldCheckQi && breakdownDataMap && breakdownDataMap[item.key]) {
      const bd = breakdownDataMap[item.key];
      const qi = bd && (bd.qi ?? bd.QI ?? bd.qualityIndex);
      if (qi === 'Not Set' || qi === null || qi === 0 || qi === '0%') {
        lines.push('QI not yet established post-CG');
      }
    }
    // Without explicit QI data, do not invent a QI gap — pre-CG Not Set is normal
  } catch (_) { /* QI optional */ }

  // Staleness as context, not instruction
  const sud = getFieldValue(item.fields || item, 'statusUpdateDate');
  if (sud && sud.value && sud.value !== 'Not Set') {
    const d = new Date(String(sud.value).trim());
    if (!isNaN(d.getTime())) {
      const days = Math.floor((Date.now() - d.getTime()) / 86400000);
      if (days >= 14) lines.push(`Last update ${days}d ago`);
    }
  }
  return lines;
}

function renderTicketBullet(item, opts = {}) {
  const key = item.key;
  const summary = item.fields?.summary || item.summary || '';
  const priority = getPriority(item);
  const gates = fmtGateDates(item);
  const status = getStatus(item);
  const whyLines = opts.showWhy ? getWhyLines(item, opts.checkpointHistory, opts.breakdownDataMap, opts.gateDates || opts.dateMetrics || opts.intelligence?.dateMetrics) : [];
  const whyHtml = whyLines.length
    ? `<br/><span style="color:#6c757d;font-size:0.8125rem;">↳ ${whyLines.map(l => escapeHtml(l)).join(' · ')}</span>`
    : '';
  // statusUpdate snippet only for non-yellow non-red (keep yellow/red focused on why)
  let extra = '';
  if (!opts.showWhy) {
    const suRaw = getFieldValue(item.fields || item, 'statusUpdate');
    if (suRaw && suRaw.value && typeof suRaw.value === 'string') {
      const t = suRaw.value.replace(/\{[^}]+\}/g, '').replace(/\s+/g, ' ').trim().slice(0, 180);
      if (t) extra = ` - ${escapeHtml(t)}`;
    }
  }
  return `<p style="margin:6px 0;font-size:0.9375rem;color:#1a1a1a;line-height:1.5;">
    <span style="color:#0065ff;">•</span> <strong>${escapeHtml(summary)}</strong> (<a href="${ticketUrl(key)}" style="color:#0065ff;text-decoration:none;">${escapeHtml(key)}</a>) - ${escapeHtml(priority)} - ${escapeHtml(status)}${gates ? ` - ${escapeHtml(gates)}` : ''}${whyHtml}${extra}
  </p>`;
}

function buildSection(title, items, color, opts = {}) {
  if (!items || !items.length) return '';
  const bullets = items.map(it => renderTicketBullet(it, opts)).join('');
  return `<h3 style="font-size:0.9375rem;font-weight:600;color:${color};margin-top:1.5rem;margin-bottom:0.75rem;">${escapeHtml(title)} (${items.length})</h3>
${bullets}`;
}

// Shared helper — keep checkpointHistory shape compatible with client utils: { [key]: { codeComplete:[], commitGate:[], promotionGate:[] } }
function getCheckpointMovesForItem(checkpointHistory, key, field) {
  if (!checkpointHistory || !checkpointHistory[key]) return null;
  const arr = checkpointHistory[key][field];
  return Array.isArray(arr) && arr.length > 1 ? arr.length - 1 : null;
}

/**
 * @param {object} opts
 * @param {string} opts.version - e.g. NDB-2.11
 * @param {object} opts.intelligence - from buildReleaseIntelligence (+ health)
 * @param {Array} opts.items - commit items (raw JIRA issues with fields)
 * @param {string} opts.aiSummary - LLM executive summary paragraph (or null)
 * @param {string} opts.username - sender
 */
function buildDenseReleaseEmailHtml({ version, intelligence, items, aiSummary, checkpointHistory = null, breakdownDataMap = null, gateDates = null, dateMetrics = null }) {
  // Reconcile D4: intelligence.totalFeatures (filtered fixVersion scope) is authoritative; fallback to items.length only when intelligence missing
  const total = intelligence?.totalFeatures ?? (items ? items.length : 0);
  const effectiveGateDates = gateDates || dateMetrics || intelligence?.dateMetrics || null;
  const selfRisk = intelligence.selfReportedRisk || { green: 0, yellow: 0, red: 0, notSet: 0 };

  // Group by risk indicator
  const byRisk = { green: [], yellow: [], red: [], notSet: [], unknown: [] };
  (items || []).forEach(it => {
    const r = getRiskIndicator(it).toLowerCase();
    if (r.includes('green')) byRisk.green.push(it);
    else if (r.includes('yellow')) byRisk.yellow.push(it);
    else if (r.includes('red')) byRisk.red.push(it);
    else if (!r || r === 'not set') byRisk.notSet.push(it);
    else byRisk.unknown.push(it);
  });

  const visibilityGaps = (items || []).filter(hasMissingGate);

  // Executive summary: prefer AI, fallback to deterministic
  const execHtml = aiSummary
    ? `<div style="background:#f8f9fa;border-left:4px solid #0052cc;padding:12px 16px;margin:12px 0;font-size:0.9375rem;line-height:1.6;color:#1a1a1a;">${escapeHtml(aiSummary).replace(/\n/g, '<br/>')}</div>`
    : `<div style="background:#fff3cd;border:1px solid #ffc107;padding:10px 12px;margin:12px 0;font-size:0.875rem;color:#856404;">AI executive summary not generated — click <strong>✦ AI Briefing</strong> on the Project Status page first, then retry dense email.</div>`;

  return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  body{font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;font-size:0.9375rem;line-height:1.5;color:#1a1a1a;margin:0;padding:0;background:#fff;}
  .email-container{width:100%;max-width:100%;margin:0;background:#fff;padding:2rem;border:1px solid #1a1a1a;box-sizing:border-box;}
  h2{font-size:1rem;font-weight:600;color:#1a1a1a;border-bottom:1px solid #1a1a1a;padding-bottom:0.5rem;margin-top:2rem;margin-bottom:1rem;}
  a{color:#0065ff;text-decoration:none;} a:hover{text-decoration:underline;}
  .footer{margin-top:2rem;padding-top:1rem;border-top:1px solid #1a1a1a;font-size:0.6875rem;color:#666;text-align:center;}
</style>
</head>
<body>
<div class="email-container">
  <p style="margin:0 0 4px;font-size:0.875rem;color:#666;">Release: <strong>${escapeHtml(version)}</strong> &middot; ${total} committed projects &middot; Live JIRA</p>
  <h2 style="margin-top:8px;">Executive Summary</h2>
  ${execHtml}

  ${buildBreakdownTable(selfRisk, total)}

  <h2 style="color:#00AA66;">Highlights (Execution Wins)</h2>
  ${byRisk.green.length ? byRisk.green.map(it => renderTicketBullet(it, { showWhy: true, checkpointHistory, breakdownDataMap, gateDates: effectiveGateDates })).join('') : '<p style="color:#666;font-style:italic;font-size:0.875rem;">No Green projects — no execution wins flagged.</p>'}

  <h2 style="color:#de350b;">Lowlights (Areas Requiring Attention)</h2>
  ${buildSection('Yellow Risk Projects', byRisk.yellow, '#b7791f', { showWhy: true, checkpointHistory, breakdownDataMap, gateDates: effectiveGateDates })}
  ${buildSection('Red Risk Projects', byRisk.red, '#c5221f', { showWhy: true, checkpointHistory, breakdownDataMap, gateDates: effectiveGateDates })}
  ${byRisk.notSet.length ? buildSection('Not Set / Untriaged', byRisk.notSet, '#5f6368') : ''}

  ${visibilityGaps.length ? `<h2 style="color:#6c757d;">Visibility Gaps</h2>
  <p style="font-size:0.875rem;color:#666;margin-bottom:8px;">${visibilityGaps.length} project(s) with missing Commit Gate or Promotion Gate dates — gate timeline incomplete.</p>
  ${visibilityGaps.map(renderTicketBullet).join('')}` : ''}

  <div class="footer">
    <p>Dense format — no Gantt PNG attached. Add Gantt manually in Outlook if needed. Review before sending.</p>
    <p>This is an automated status update email &middot; ${escapeHtml(version)} &middot; ${new Date().toLocaleDateString()}</p>
  </div>
</div>
</body>
</html>`;
}

module.exports = { buildDenseReleaseEmailHtml, getWhyLines, isDoneCategory, hasMissingGate, extractNarrativeSnippet, renderTicketBullet };
