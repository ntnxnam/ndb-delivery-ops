const { parseInvalidPrimaryComponentNames, rewritePrimaryComponentClauses, isSavedFilterReference } = require('../utils/primaryComponentFilter');
const teamInspectService = require('./teamInspectService');

function badRequest(message) {
  const err = new Error(message);
  err.statusCode = 400;
  err.publicError = message;
  return err;
}

async function normalizeBaseFilter(jira, baseFilter) {
  let current = String(baseFilter || '').trim();
  if (!current) throw badRequest('baseFilter is required');
  const original = current;
  const invalidAll = [];

  for (let i = 0; i < 3; i++) {
    try {
      await jira.searchCount(current);
      const changed = current !== original;
      const result = { original, rewritten: current, changed, invalidNames: [...new Set(invalidAll)], ok: true };
      if (changed) result.notice = `Moved ${[...new Set(invalidAll)].join(', ')} to the JIRA Component field because they are not Primary Component options.`;
      return result;
    } catch (err) {
      const text = (teamInspectService.jiraErrorText ? teamInspectService.jiraErrorText(err) : (err?.response?.data?.errorMessages?.join(', ') || err.message || ''));
      const invalid = parseInvalidPrimaryComponentNames(text);
      if (invalid.length === 0) {
        return { original, rewritten: current, changed: current !== original, invalidNames: [...new Set(invalidAll)], ok: false, error: text };
      }
      invalidAll.push(...invalid);
      if (isSavedFilterReference(current)) {
        const filterName = current.match(/filter\s*=\s*"?([^"\s]+)"?/i)?.[1] || 'saved filter';
        return {
          original, rewritten: current, changed: false, invalidNames: [...new Set(invalidAll)],
          ok: false, error: text, savedFilter: true,
          notice: `The filter ${filterName} is saved in JIRA and uses Primary Component values that do not exist (${[...new Set(invalidAll)].join(', ')}). Ask the filter owner to change them to Component, or paste the filter's JQL here instead.`
        };
      }
      const out = rewritePrimaryComponentClauses(current, invalid);
      if (!out.changed) {
        return { original, rewritten: current, changed: current !== original, invalidNames: [...new Set(invalidAll)], ok: false, error: text, unrewritable: out.unrewritable };
      }
      current = out.jql;
    }
  }
  return { original, rewritten: current, changed: current !== original, invalidNames: [...new Set(invalidAll)], ok: false, error: 'Filter still invalid after 3 rewrites' };
}

module.exports = { normalizeBaseFilter };
