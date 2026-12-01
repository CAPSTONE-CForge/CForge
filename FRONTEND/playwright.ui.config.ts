// Screenshots for docs/ui (design-token preview, before/after pages). Run: npm run ui:shots
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './ui-shots',
  timeout: 180_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5182', ...devices['Desktop Chrome'] },
  // answered by the test backend (e2e/fakeApi.ts), same origin
  webServer: { command: 'npx vite --port 5182 --strictPort --bypass-lock', url: 'http://localhost:5182', reuseExistingServer: false, timeout: 120_000, env: { VITE_API_MODE: 'api', VITE_API_BASE_URL: 'http://localhost:5182' } },
})
