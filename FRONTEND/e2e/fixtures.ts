// Every browser test runs against the test backend (e2e/testBackend.ts), installed in its context before the page loads.
import { test as base, expect } from '@playwright/test'
import { apiFor, type TestBackend } from './testBackend'

export const test = base.extend<{ api: TestBackend }>({
  api: [async ({ context, baseURL }, use) => { await use(await apiFor(context, baseURL!)) }, { auto: true }],
})
export { expect }
