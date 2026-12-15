// Email verification, against the scripted stand-in backend in fakeApi.ts.
import { expect, test, type Page } from './fixtures'
import { fakeApi } from './fakeApi'
import { registerNewStudent } from './util'

const API = 'http://localhost:5180' // the API-mode dev server (playwright.config.ts)

async function signUp(page: Page, name: string, email: string) {
  await page.goto('/#/login')
  await page.getByRole('tab', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
}
const dashboard = (page: Page, name: string, timeout?: number) => expect(page.getByRole('heading', { name: new RegExp(`Welcome, ${name}`) })).toBeVisible({ timeout })

test.describe('email verification', () => {
  test.use({ baseURL: API })

  const confirmed = async (page: Page) => {
    await expect(page.getByRole('heading', { name: 'Email Verified Successfully!' })).toBeVisible()
    await expect(page.getByText('Your email address has been verified. Please return to the computer where you registered. You will be automatically logged in to CForge.')).toBeVisible()
    await expect(page.getByText('You may now close this page.')).toBeVisible()
  }

  test('the link on another device (never signed in) verifies, shows the confirmation and signs nobody in, even if a server sends a session', async ({ page, context }) => {
    const api = await fakeApi(context, API, { sessionOnVerify: true }) // an older server that still returned a session
    api.add('ana@example.com', 'Ana Student')
    await page.goto(api.issueLink('ana@example.com'))
    await confirmed(page)
    await expect(page.getByRole('heading', { name: /Welcome, / })).toHaveCount(0)
    await page.goto('/#/login') // nothing was stored: this device is still signed out
    await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible()
    expect(api.calls).not.toContain('GET /content/catalog')
  })

  test('cross-device: registered on the PC, verified on the phone: the PC continues to the Dashboard by itself, the phone does not', async ({ page, context, browser }) => {
    const api = await fakeApi(context, API, { sessionOnVerify: true })
    await signUp(page, 'Pia Student', 'pia@example.com') // the PC waits on the Verify page
    const phoneContext = await browser.newContext({ baseURL: API })
    await api.attach(phoneContext)
    const phone = await phoneContext.newPage()
    await phone.goto(api.linkFor('pia@example.com'))
    await confirmed(phone)
    await dashboard(page, 'Pia Student', 12_000) // the PC's own registration session; no refresh, no password, no button
    await expect(page.getByRole('tab', { name: 'Sign in' })).toHaveCount(0)
    await expect(phone.getByRole('heading', { name: /Welcome, / })).toHaveCount(0)
    await phone.goto('/#/login')
    await expect(phone.getByRole('tab', { name: 'Create account' })).toBeVisible() // the phone was never signed in
    await phoneContext.close()
  })

  test('the registration session expired while waiting: the PC explains and asks to sign in instead of waiting forever', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    await signUp(page, 'Rex Student', 'rex@example.com')
    api.expireSessions('rex@example.com')
    await page.getByRole('button', { name: 'Already verified? Check now' }).click()
    await expect(page.getByText('Your sign-in session on this browser has ended. If you have verified your email, sign in to continue.')).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Sign in' })).toHaveAttribute('aria-selected', 'true')
  })

  test('a connection failure while opening the link offers Try again; the link still works', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    api.add('tom@example.com', 'Tom Student')
    const link = api.issueLink('tom@example.com')
    api.net.down = true
    await page.goto(link)
    await expect(page.getByRole('heading', { name: 'The link could not be checked' })).toBeVisible()
    api.net.down = false
    await page.getByRole('button', { name: 'Try again' }).click()
    await confirmed(page)
  })

  test('same browser, no session returned: the signed-in, unverified session goes on to the Dashboard', async ({ page, context }) => {
    const api = await fakeApi(context, API, { sessionOnVerify: false })
    await signUp(page, 'Cara Student', 'cara@example.com')
    await expect(page.getByText('Demo inbox')).toHaveCount(0)
    await page.goto(api.linkFor('cara@example.com'))
    await dashboard(page, 'Cara Student')
    await expect(page.getByText('Email verified', { exact: true })).toBeVisible()
  })

  test('same browser, link opened in a new tab: the registration tab goes to the Dashboard, the link tab only confirms', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    await signUp(page, 'Dev Student', 'dev@example.com')
    const other = await context.newPage() // the email client opens the link in a new tab
    await other.goto(api.linkFor('dev@example.com'))
    await expect(other.getByRole('heading', { name: 'Email Verified Successfully!' })).toBeVisible()
    await expect(other.getByText('Go back to the CForge tab where you registered: you are logged in there and your dashboard is open.')).toBeVisible()
    await expect(other.getByText('You may now close this page.')).toBeVisible()
    await dashboard(page, 'Dev Student', 3000) // well before the next 5 s poll: the tabs told each other
    await expect(page.getByText('Email verified', { exact: true })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Sign in' })).toHaveCount(0) // no password asked
    await expect(other.getByRole('heading', { name: /Welcome, / })).toHaveCount(0) // no second Dashboard
  })

  test('same browser, registration tab closed: the link tab continues to the Dashboard itself', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    await signUp(page, 'Ida Student', 'ida@example.com')
    const link = api.linkFor('ida@example.com')
    const other = await context.newPage()
    await page.close() // the registration tab is gone
    await other.goto(link)
    await dashboard(other, 'Ida Student')
    await expect(other.getByText('Email verified', { exact: true })).toBeVisible()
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
    await page.goto(link) // signed out on this browser now: the link verifies and signs nobody in
    await confirmed(page)
    await page.reload() // the same link used again, signed out
    await expect(page.getByRole('heading', { name: 'Already verified' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  })

  test('already verified with a session: straight to the Dashboard with a short message', async ({ page, context }) => {
    const api = await fakeApi(context, API)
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
