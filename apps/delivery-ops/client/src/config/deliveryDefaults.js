/**
 * deliveryDefaults — client-side fallback for Standard companions/capacity.
 * Product-specific values live in config (allowed by check:hardcoding). Server SoT is
 * apps/delivery-ops/server/config/deliveryDefaults.json; this file mirrors it for
 * offline/unauthenticated preview. TeamForm fetches GET /api/config/delivery-defaults
 * when available (A30) and falls back to these constants; server route is SoT when available.
 */

// Standard inherited — shown as read-only chips; editable "+ Add extra" holds only additional beyond standard.
// On save, if extra matches standard, send empty [] meaning inherited.
export const STANDARD_RELEASE_COMPANIONS = ['FEAT', 'SDL', 'LBDR', 'TECHPUBS', 'LEG', 'SR'];
export const STANDARD_COMPANION_DISCIPLINES = [
  { projectKey: 'TECHPUBS', label: 'TechPubs / Docs', hardGate: 'GA' },
  { projectKey: 'SDL', label: 'Security (SDL)', hardGate: 'GA' },
  { projectKey: 'LEG', label: 'Legal', hardGate: 'GA' },
  { projectKey: 'SR', label: 'Security Review', hardGate: 'GA' },
  { projectKey: 'NDBQUAL', label: 'NDB Quality', hardGate: 'GA' },
  { projectKey: 'OSS', label: 'OSS / Third-party', hardGate: 'GA' },
  { projectKey: 'LBDR', label: 'Third Party Compliance', hardGate: 'GA' },
];
export const STANDARD_COMPANION_COMPONENT_PROJECTS = ['ENG', 'ONCALL', 'TH', 'SDL', 'TECHPUBS', 'SR', 'LEG', 'ACP', 'LBDR', 'PAT'];
export const STANDARD_GAP_PREFIXES = ['NDB', 'NDB-', 'ERA'];

export const STANDARD_CAPACITY = {
  fyStartMonth: 8,
  reservePct: 20,
  roles: [
    { key: 'SWE', label: 'SWE', pct: 0.8, kind: 'dev' },
    { key: 'TL', label: 'TL', pct: 0.4, kind: 'dev' },
    { key: 'QA', label: 'QA', pct: 0.8, kind: 'qa' },
  ],
  tshirt: [
    { size: 'XS', minWeeks: 0, maxWeeks: 1 },
    { size: 'S', minWeeks: 1, maxWeeks: 3 },
    { size: 'M', minWeeks: 3, maxWeeks: 5 },
    { size: 'L', minWeeks: 5, maxWeeks: 8 },
    { size: 'XL', minWeeks: 8, maxWeeks: 13 },
    { size: 'XXL', minWeeks: 13, maxWeeks: 26 },
    { size: 'XXXL', minWeeks: 26, maxWeeks: 52 },
  ],
  gates: [
    { key: 'allocationStart', label: 'EC' },
    { key: 'commitGate', label: 'CG' },
    { key: 'codeComplete', label: 'CC' },
    { key: 'ship', label: 'PG' },
  ],
};
