// playwright.config.js — minimal, flag-gated (A6, R-E06 / G-05)
// Playwright is optional: `npm i -D @playwright/test` + `npx playwright install` enables live screenshots.
// Deterministic checks (480px preview, Done exclusion, human date) run without Playwright via check-visual.sh.
// This config is not required for `npm run check` — it is for manual visual validation when installed.
/** @type {import('@playwright/test').Config} */
const config = {
  testDir: 'tests/visual',
  timeout: 15_000,
  retries: 0,
  use: {
    baseURL: process.env.VISUAL_CHECK_URL || 'http://localhost:8899',
    viewport: { width: 1440, height: 900 },
    screenshot: 'only-on-failure',
    trace: 'off',
  },
  webServer: undefined, // do not auto-start; harness expects manual `npm run delivery-ops:dev` on 8899/8001
  reporter: [['list']],
};

module.exports = config;
