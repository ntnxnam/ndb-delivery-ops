// Jest setup file
// Global test configuration

// Mock environment variables
process.env.NODE_ENV = 'test';
process.env.REACT_APP_ENABLE_RELEASE_VERSIONS = 'true';
if (!process.env.JIRA_BASE_URL) process.env.JIRA_BASE_URL = 'https://jira.example.com';
if (!process.env.JIRA_PAT) process.env.JIRA_PAT = 'test-pat';

// Repo fixture configs — env-aware paths in teamConfig.js now honour these in tests
// (replaces NODE_ENV==='test' branches removed in step 4). Must be set before
// server/utils/teamConfig is first required in each test worker.
const path = require('path');
process.env.TEAM_BOARD_CONFIG_PATH = path.join(__dirname, 'server/config/teamBoardConfig.json');
process.env.KPI_CONFIG_PATH = path.join(__dirname, 'server/config/kpiConfig.json');
process.env.ALLOWED_USERS_PATH = path.join(__dirname, 'server/config/allowedUsers.json');
process.env.ALLOWED_USERS_CONFIG_PATH = path.join(__dirname, 'server/config/allowedUsers.json');

// Suppress console warnings in tests
global.console = {
  ...console,
  warn: jest.fn(),
  error: jest.fn(),
};

// Bust teamConfig mtime cache between tests — replaces NODE_ENV==='test' skipCache
// Tests that mutate config fixtures (fs.writeFileSync) also call invalidateTeamBoardCache() explicitly.
beforeEach(() => {
  try {
    const { invalidateTeamBoardCache } = require('./server/utils/teamConfig');
    invalidateTeamBoardCache();
  } catch {}
});

