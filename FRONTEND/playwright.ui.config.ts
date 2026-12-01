// Screenshots for docs/ui (design-token preview, before/after pages). Run: npm run ui:shots
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './ui-shots',
  timeout: 180_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5181', ...devices['Desktop Chrome'] },
  webServer: [
    // answered by the in-memory test server (e2e/memoryApi.ts)
    { command: 'npx vite --port 5181 --strictPort --bypass-lock', url: 'http://localhost:5181', reuseExistingServer: false, timeout: 120_000, env: { VITE_API_BASE_URL: 'http://localhost:5181' } },
    // for ui-shots/account.spec.ts and verify.spec.ts (answered by e2e/fakeApi.ts)
    { command: 'npx vite --port 5182 --strictPort --bypass-lock', url: 'http://localhost:5182', reuseExistingServer: false, timeout: 120_000, env: { VITE_API_BASE_URL: 'http://localhost:5182' } },
  ],
})
