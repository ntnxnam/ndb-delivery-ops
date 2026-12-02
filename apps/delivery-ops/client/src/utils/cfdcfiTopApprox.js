/**
 * Client-side approximator for Top-CFD/CFI qualifier.
 * Server truth is TOP_QUALIFIER_JQL in cfdcfiDashboardV2.js (derived from kpiConfig.json standardKpis locked:true).
 * This file provides best-effort in-memory filtering for the sampled openTickets array
 * so the drawer can filter without an extra JIRA round-trip. Counts/JQL proof always come from server.
 * Keep in sync with TOP_QUALIFIER_SUBCLAUSES labels — do not add filter=142537 etc.
 */

export function isP0(priority) {
  return /blocker|\bp0\b/i.test(String(priority || ''));
}

export function isP1(priority) {
  return /critical|\bp1\b/i.test(String(priority || ''));
}

/**
 * Approximate Top qualifier for a ticket in the open sample.
 * Mirrors server TOP_QUALIFIER_JQL: (priority in (Blocker-P0,Critical-P1) AND (ONCALL-linked OR SF≥5 OR EELIST/DevEx/Serviceability OR Impact)) OR labels in (NPS_Impacting)
 * Client has only labels/issuelinks/techHelp in sample; SF count and Impact fields are partial — so we check label substrings as proxy.
 * JQL proof (server count/jql) is authoritative; this is for instant drawer UX only.
 * @param {object} t - ticket/stachPreview row
 * @returns {boolean}
 */
export function isTopApprox(t) {
  const labels = Array.isArray(t.labels) ? t.labels : (Array.isArray(t.fields?.labels) ? t.fields.labels : []);
  const has = (s) => labels.some((l) => String(l).toLowerCase().includes(s.toLowerCase()));
  const linkedOncall = (t.techHelp && t.techHelp.length > 0) || (t.issuelinks || t.linked || []).some((l) => String(l.key || l || '').startsWith('ONCALL'));
  const pTop = isP0(t.priority) || isP1(t.priority);
  const triggers = linkedOncall || has('EELIST') || has('DevEx-Top-Issue') || has('Serviceability-Promoted') || has('sf') || has('Unavailability') || has('Data Loss') || has('Corruption');
  return (pTop && triggers) || has('NPS_Impacting');
}
