// `test` for browser tests: every context gets its own in-memory backend (e2e/memoryApi.ts) on the app's origin.
// Everything else is Playwright's own, so specs import from here instead of '@playwright/test'.
import { test as base, type BrowserContext } from '@playwright/test'
import { memoryApi, type MemoryApi } from './memoryApi'

export * from '@playwright/test'

export const test = base.extend<{ memoryApi: MemoryApi }>({
  memoryApi: [async ({ context }, use, testInfo) => {
    // the app's dev server, from the config (a spec that moves to the fakeApi server keeps that one to itself)
    await use(await memoryApi(context, String(testInfo.project.use.baseURL)))
  }, { auto: true }],
})

/** For a context a test creates itself (browser.newContext): give it its own in-memory backend too. */
export const serveMemoryApi = (context: BrowserContext) => memoryApi(context, String(test.info().project.use.baseURL))
