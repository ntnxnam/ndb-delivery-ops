/**
 * Warn-only check: does each selected FEAT component also exist (same name)
 * in the team's companionComponentProjects?
 */

const { getTeamById } = require('../utils/teamConfig');
const { listProjectComponents } = require('../utils/projectComponents');
const { runWithConcurrency } = require('../utils/concurrency');

function httpError(statusCode, error, message) {
  const err = new Error(message || error);
  err.statusCode = statusCode;
  err.publicError = error;
  return err;
}

function normComponent(name) {
  return String(name || '').trim().toLowerCase();
}

/**
 * @param {object} jira
 * @param {{ teamId: string, components: string[] }} opts
 * @returns {{ projects: string[], coverage: Record<string, Record<string, true|false|'no_access'>>, missingCount: number }}
 */
async function checkComponentCoverage(jira, { teamId, components } = {}) {
  const team = getTeamById(teamId);
  if (!team) throw httpError(404, 'Team not found', `No team "${teamId}"`);

  const projects = Array.isArray(team.companionComponentProjects)
    ? team.companionComponentProjects.map((p) => String(p).trim().toUpperCase()).filter(Boolean)
    : [];

  const names = (components || []).map((c) => String(c || '').trim()).filter(Boolean);
  if (!names.length) {
    return { projects, coverage: {}, missingCount: 0 };
  }

  const tasks = projects.map((projectKey) => async () => {
    try {
      const { components: list } = await listProjectComponents(jira, projectKey);
      const set = new Set(list.map((c) => normComponent(c.name)));
      return [projectKey, { ok: true, set }];
    } catch (err) {
      return [projectKey, { ok: false, set: null }];
    }
  });

  const byProject = Object.fromEntries(await runWithConcurrency(tasks, 4));

  const coverage = {};
  let missingCount = 0;
  for (const name of names) {
    const row = {};
    for (const projectKey of projects) {
      const entry = byProject[projectKey];
      if (!entry || !entry.ok) {
        row[projectKey] = 'no_access';
        continue;
      }
      const present = entry.set.has(normComponent(name));
      row[projectKey] = present;
      if (!present) missingCount += 1;
    }
    coverage[name] = row;
  }

  return { projects, coverage, missingCount };
}

module.exports = { checkComponentCoverage };
