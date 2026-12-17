/**
 * Organization Config Utility
 *
 * Single source of truth for corporate email domain (product-agnostic).
 * Reads from server/config/organizationConfig.json with env override support.
 */

const fs = require('fs');
const path = require('path');

const configPath = path.join(__dirname, '../config/organizationConfig.json');
let cachedConfig = null;

function loadConfig() {
  if (cachedConfig) return cachedConfig;
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    cachedConfig = JSON.parse(raw);
  } catch (_e) {
    cachedConfig = {};
  }
  return cachedConfig;
}

function getOrganizationConfig() {
  return loadConfig();
}

function getEmailDomain() {
  if (process.env.ORG_EMAIL_DOMAIN) return String(process.env.ORG_EMAIL_DOMAIN).trim();
  const cfg = loadConfig();
  return cfg.emailDomain || 'nutanix.com';
}

function getEmailSuffix() {
  if (process.env.ORG_EMAIL_SUFFIX) return String(process.env.ORG_EMAIL_SUFFIX).trim();
  const cfg = loadConfig();
  return cfg.emailSuffix || `@${getEmailDomain()}`;
}

module.exports = {
  getOrganizationConfig,
  getEmailDomain,
  getEmailSuffix
};
