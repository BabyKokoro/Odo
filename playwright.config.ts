import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.e2e.ts',
  timeout: 45_000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    timezoneId: 'Asia/Jakarta',
    launchOptions: process.env.ODO_CHROMIUM ? { executablePath: process.env.ODO_CHROMIUM } : undefined,
  },
  webServer: [{
    command: 'node tests/preview.mjs',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  }, {
    command: 'node tests/sync-server.mjs',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: false,
  }],
});
