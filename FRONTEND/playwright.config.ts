import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5180', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // the app talks to its backend at the same origin; every test answers /api/v1 itself (e2e/fakeApi.ts, installed by e2e/fixtures.ts)
  webServer: { command: 'npx vite --port 5180 --strictPort --bypass-lock', url: 'http://localhost:5180', reuseExistingServer: false, timeout: 120_000, env: { VITE_API_MODE: 'api', VITE_API_BASE_URL: 'http://localhost:5180' } },
})
