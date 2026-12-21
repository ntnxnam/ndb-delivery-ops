/**
 * actuals — Jira done rules + remaining effort (spec §5.8)
 * Pure, no I/O, browser-safe.
 *
 * doneRules shape: { dev: [{types?, statuses}], qa: [...] }
 * Default (spec §5.8):
 *   dev: Closed (all types) + Resolved for Bug/Improvement
 *   qa: Closed for Bug/Improvement/Test/Test Plan
 */

export const DEFAULT_DONE_RULES = {
  dev: [
    { statuses: ['Closed'] },
    { types: ['Bug', 'Improvement'], statuses: ['Resolved'] },
  ],
  qa: [
    { types: ['Bug', 'Improvement', 'Test', 'Test Plan'], statuses: ['Closed'] },
  ],
};

function normalizeStatus(s) {
  return String(s || '').trim().toLowerCase();
}

function isStatusIn(status, list) {
  if (!Array.isArray(list) || !list.length) return false;
  const n = normalizeStatus(status);
  return list.some((x) => normalizeStatus(x) === n);
}

function isTypesMatch(issueType, ruleTypes) {
  if (!Array.isArray(ruleTypes) || !ruleTypes.length) return true; // applies to all
  if (!issueType) return false;
  const t = String(issueType).trim().toLowerCase();
  return ruleTypes.some((x) => String(x).trim().toLowerCase() === t);
}

function isDone(status, issueType, rules) {
  if (!Array.isArray(rules) || !rules.length) return false;
  if (!status) return false;
  for (const rule of rules) {
    if (!rule || !Array.isArray(rule.statuses) || !rule.statuses.length) continue;
    if (!isTypesMatch(issueType, rule.types)) continue;
    if (isStatusIn(status, rule.statuses)) return true;
  }
  return false;
}

export function isDevDone(status, issueType, doneRules) {
  const rules = (doneRules && Array.isArray(doneRules.dev) && doneRules.dev.length)
    ? doneRules.dev
    : DEFAULT_DONE_RULES.dev;
  return isDone(status, issueType, rules);
}

export function isQaDone(status, issueType, doneRules) {
  const rules = (doneRules && Array.isArray(doneRules.qa) && doneRules.qa.length)
    ? doneRules.qa
    : DEFAULT_DONE_RULES.qa;
  return isDone(status, issueType, rules);
}

/**
 * Compute dev/qa done ratios + remaining effort for one item.
 * @param {object} item — must have effortDays, qaEffortDays, jiraStatus, jiraIssueType (or status/issuetype)
 * @param {Array<{status:string, issueType:string}>} children — child issues (may be empty)
 * @param {object} doneRules — {dev, qa}
 * @returns {{devDoneRatio:number, qaDoneRatio:number, remainingDevDays:number, remainingQaDays:number}}
 */
export function computeActualsForItem(item, children, doneRules) {
  const effortDays = Number(item?.effortDays ?? item?.effort ?? 0) || 0;
  const qaEffortDays = Number(item?.qaEffortDays ?? item?.qaEffort ?? 0) || 0;

  let devDoneRatio = 0;
  let qaDoneRatio = 0;

  if (Array.isArray(children) && children.length) {
    const devDone = children.filter((c) => isDevDone(c.status ?? c.jiraStatus, c.issueType ?? c.jiraIssueType ?? c.type, doneRules)).length;
    const qaDone = children.filter((c) => isQaDone(c.status ?? c.jiraStatus, c.issueType ?? c.jiraIssueType ?? c.type, doneRules)).length;
    devDoneRatio = devDone / children.length;
    qaDoneRatio = qaDone / children.length;
  } else {
    const status = item?.jiraStatus ?? item?.status ?? null;
    const type = item?.jiraIssueType ?? item?.issueType ?? item?.type ?? null;
    devDoneRatio = isDevDone(status, type, doneRules) ? 1 : 0;
    qaDoneRatio = isQaDone(status, type, doneRules) ? 1 : 0;
  }

  const remainingDevDays = Math.max(0, effortDays * (1 - devDoneRatio));
  const remainingQaDays = Math.max(0, qaEffortDays * (1 - qaDoneRatio));

  return {
    devDoneRatio: Math.round(devDoneRatio * 1000) / 1000,
    qaDoneRatio: Math.round(qaDoneRatio * 1000) / 1000,
    remainingDevDays: Math.round(remainingDevDays * 10) / 10,
    remainingQaDays: Math.round(remainingQaDays * 10) / 10,
  };
}

export function normalizeDoneRules(raw) {
  if (!raw || typeof raw !== 'object') return JSON.parse(JSON.stringify(DEFAULT_DONE_RULES));
  const out = { dev: null, qa: null };
  for (const k of ['dev', 'qa']) {
    const arr = raw[k];
    if (Array.isArray(arr) && arr.length) {
      out[k] = arr.map((r) => ({
        ...(Array.isArray(r.types) && r.types.length ? { types: r.types.map((x) => String(x).trim()).filter(Boolean) } : {}),
        statuses: Array.isArray(r.statuses) ? r.statuses.map((x) => String(x).trim()).filter(Boolean) : Array.isArray(r.status) ? r.status.map((x) => String(x).trim()).filter(Boolean) : [],
      })).filter((r) => r.statuses.length);
      if (!out[k].length) out[k] = JSON.parse(JSON.stringify(DEFAULT_DONE_RULES[k]));
    } else {
      out[k] = JSON.parse(JSON.stringify(DEFAULT_DONE_RULES[k]));
    }
  }
  return out;
}
