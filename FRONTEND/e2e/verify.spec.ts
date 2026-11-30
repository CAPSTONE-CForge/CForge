// Email verification. Demo mode skips it; API mode runs against the stand-in backend in fakeApi.ts.
import { expect, test, type Page } from '@playwright/test'
import { fakeApi } from './fakeApi'
import { registerNewStudent } from './util'

const API = 'http://localhost:5180' // the API-mode dev server (playwright.config.ts)

async function signUp(page: Page, name: string, email: string) {
  await page.goto('/')
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
}
const dashboard = (page: Page, name: string, timeout?: number) => expect(page.getByRole('heading', { name: new RegExp(`Welcome, ${name}`) })).toBeVisible({ timeout })

test.describe('demo mode', () => {
  test('a new sign-up goes straight to the Dashboard; the link route does nothing', async ({ page }) => {
    await registerNewStudent(page, 'Dana Student')
    await expect(page.getByText('Verify your email address')).toHaveCount(0)
    await page.goto('/#/verify-email?token=anything')
    await expect(page.getByRole('heading', { name: 'Link not valid' })).toHaveCount(0)
    await expect(page.getByRole('navigation').first()).toBeVisible()
  })
})

test.describe('API mode', () => {
  test.use({ baseURL: API })

  test('a valid link signs the student in and opens the Dashboard (session returned, another device)', async ({ page, context }) => {
    const api = await fakeApi(context, API, { sessionOnVerify: true })
    api.add('ana@example.com', 'Ana Student')
    const link = api.issueLink('ana@example.com')
    await page.goto(link) // this browser was never signed in
    await dashboard(page, 'Ana Student')
    await expect(page).toHaveURL(/#\/$/)
    await expect(page.getByText('Email verified', { exact: true })).toBeVisible() // the toast
  })

  test('no session returned and not signed in: the sign-in page says the email is verified', async ({ page, context }) => {
    const api = await fakeApi(context, API, { sessionOnVerify: false })
    api.add('ben@example.com', 'Ben Student')
    await page.goto(api.issueLink('ben@example.com'))
    await expect(page.getByText('Email verified. Please sign in.')).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Sign in' })).toHaveAttribute('aria-selected', 'true')
    await page.getByLabel('Email').fill('ben@example.com')
    await page.getByLabel('Password', { exact: true }).fill('password123')
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
    await dashboard(page, 'Ben Student')
  })

  test('same browser, no session returned: the signed-in, unverified session goes on to the Dashboard', async ({ page, context }) => {
    const api = await fakeApi(context, API, { sessionOnVerify: false })
    await signUp(page, 'Cara Student', 'cara@example.com')
    await expect(page.getByText('Demo inbox')).toHaveCount(0)
    await page.goto(api.linkFor('cara@example.com'))
    await dashboard(page, 'Cara Student')
    await expect(page.getByText('Email verified', { exact: true })).toBeVisible()
  })

  test('a second tab on the Verify page moves to the Dashboard when the link is opened in another tab', async ({ page, context }) => {
    const api = await fakeApi(context, API, { sessionOnVerify: true })
    await signUp(page, 'Dev Student', 'dev@example.com')
    const other = await context.newPage()
    await other.goto(api.linkFor('dev@example.com'))
    await dashboard(other, 'Dev Student')
    await dashboard(page, 'Dev Student', 3000) // well before the next 5 s poll: the tabs told each other
  })

  test('verified on another device: the Verify page notices by itself (polling)', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    await signUp(page, 'Eli Student', 'eli@example.com')
    api.verifyElsewhere('eli@example.com')
    await dashboard(page, 'Eli Student', 12_000)
    expect(api.calls).toContain('GET /auth/verification-status')
  })

  test('"Already verified? Check now" says when it is not verified yet', async ({ page, context }) => {
    await fakeApi(context, API)
    await signUp(page, 'Fay Student', 'fay@example.com')
    await page.getByRole('button', { name: 'Already verified? Check now' }).click()
    await expect(page.getByText('Your email is not verified yet.')).toBeVisible()
  })

  test('while unverified, protected pages show the Verify page; sign out; invalid and used links', async ({ page, context }) => {
    const api = await fakeApi(context, API, { sessionOnVerify: false })
    await signUp(page, 'Una Student', 'una@example.com')
    const link = api.linkFor('una@example.com')
    for (const r of ['/#/', '/#/module/functions', '/#/labs', '/#/activity/1.1-E1', '/#/diagnostic', '/#/analytics', '/#/settings']) {
      await page.goto(r)
      await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
      await expect(page.getByRole('navigation')).toHaveCount(0) // no app shell, no data
    }
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible()
    await page.goto('/#/verify-email?token=garbled')
    await expect(page.getByRole('heading', { name: 'Link not valid' })).toBeVisible()
    await page.goto(link)
    await expect(page.getByText('Email verified. Please sign in.')).toBeVisible()
    await page.goto(link) // used again, signed out
    await expect(page.getByRole('heading', { name: 'Already verified' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  })

  test('already verified with a session: straight to the Dashboard with a short message', async ({ page, context }) => {
    const api = await fakeApi(context, API, { sessionOnVerify: true })
    await signUp(page, 'Gia Student', 'gia@example.com')
    const link = api.linkFor('gia@example.com')
    await page.goto(link)
    await dashboard(page, 'Gia Student')
    await page.goto(link)
    await dashboard(page, 'Gia Student')
    await expect(page).toHaveURL(/#\/$/)
    await expect(page.getByText('Your email is already verified')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Already verified' })).toHaveCount(0)
  })
})
