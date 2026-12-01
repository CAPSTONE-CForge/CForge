// Every browser test runs against the test backend (e2e/fakeApi.ts), installed in its context before the page loads.
import { test as base, expect } from '@playwright/test'
import { apiFor, type FakeApi } from './fakeApi'

export const test = base.extend<{ api: FakeApi }>({
  api: [async ({ context, baseURL }, use) => { await use(await apiFor(context, baseURL!)) }, { auto: true }],
})
export { expect }
