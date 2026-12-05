import { defineConfig, devices } from '@playwright/test';
import { API_URL, CLIENT_URL, E2E } from './e2e/fixtures';

/**
 * End-to-end tests. Run with `npm run test:e2e` from client/.
 *
 * - Uses the Google Chrome already installed on this PC (`channel: 'chrome'`),
 *   so no Playwright browser download is needed.
 * - Starts its own API (port 5100, `safar_db_test`, Gemini OFF) and Vite client
 *   (port 5174). The normal dev servers on 5000/5173 and the real `safar_db`
 *   are never used.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  workers: 1, // one shared test database
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: CLIENT_URL,
    channel: 'chrome',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  outputDir: './e2e/.results',
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome' }, testIgnore: '**/mobile.e2e.ts' },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel: 'chrome' }, testMatch: '**/mobile.e2e.ts' },
  ],
  webServer: [
    {
      command: 'npm run e2e:server',
      cwd: '../server',
      url: `${API_URL}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        E2E_API_PORT: String(E2E.apiPort),
        E2E_CLIENT_URL: CLIENT_URL,
        E2E_ADMIN_EMAIL: E2E.admin.email,
        E2E_ADMIN_NAME: E2E.admin.name,
        E2E_ADMIN_PASSWORD: E2E.admin.password,
      },
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: `npx vite --port ${E2E.clientPort} --strictPort`,
      url: CLIENT_URL,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { VITE_API_URL: API_URL },
    },
  ],
});
