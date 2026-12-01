import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5179', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    // the tests answer /api/v1 themselves on the same origin: the in-memory test server (e2e/memoryApi.ts, every spec)
    { command: 'npx vite --port 5179 --strictPort --bypass-lock', url: 'http://localhost:5179', reuseExistingServer: false, timeout: 120_000, env: { VITE_API_BASE_URL: 'http://localhost:5179' } },
    // ... or the scripted stand-in for email verification and failures (e2e/fakeApi.ts)
    { command: 'npx vite --port 5180 --strictPort --bypass-lock', url: 'http://localhost:5180', reuseExistingServer: false, timeout: 120_000, env: { VITE_API_BASE_URL: 'http://localhost:5180' } },
  ],
})
