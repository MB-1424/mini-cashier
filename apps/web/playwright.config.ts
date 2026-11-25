import { defineConfig, devices } from '@playwright/test';

const port = 3100;

// End-to-end tests run against the production build, the same artefact that is deployed.
export default defineConfig({
  testDir: './e2e',
  forbidOnly: true, // TST-1
  retries: 0, // a flaky test is a failing test (TST-7)
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${String(port)}`,
    locale: 'ar-SA',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npm run build && npm run start -- --port ${String(port)}`,
    url: `http://127.0.0.1:${String(port)}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    // The local Supabase database (`npm run db:start`); not a secret.
    env: {
      APP_ENV: 'local',
      DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
    },
  },
});
