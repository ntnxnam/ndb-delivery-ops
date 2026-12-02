const fs = require('fs');
const path = require('path');

function getTeamOrgConfigPath() {
  return process.env.TEAM_ORG_CONFIG_PATH || path.join(__dirname, '..', 'config', 'teamOrgConfig.json');
}

function loadTeamOrgConfig() {
  const p = getTeamOrgConfigPath();
  try {
    const raw = fs.readFileSync(p, 'utf8');
    if (raw && raw.trim()) return JSON.parse(raw);
  } catch (_) {}
  return { _schema_version: '1.0', orgs: [] };
}

function saveTeamOrgConfig(config) {
  const p = getTeamOrgConfigPath();
  fs.writeFileSync(p, JSON.stringify(config, null, 2), 'utf8');
  return config;
}

module.exports = { loadTeamOrgConfig, saveTeamOrgConfig, getTeamOrgConfigPath };
