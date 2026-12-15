// Every email-verification state at 1366x768 and 375x740, in API mode against e2e/fakeApi.ts.
// Output: docs/ui/v2-verify/<state>-<width>.png
import { expect, test, type Page } from '../e2e/fixtures'
import { fakeApi } from '../e2e/fakeApi'

const API = 'http://localhost:5182' // the API-mode server in playwright.ui.config.ts
const SIZES = [{ w: 1366, h: 768 }, { w: 375, h: 740 }]
test.use({ baseURL: API })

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

test('verify states', async ({ browser }) => {
  test.setTimeout(180_000)
  for (const s of SIZES) {
    const context = await browser.newContext({ viewport: { width: s.w, height: s.h } })
    const api = await fakeApi(context, API, { sessionOnVerify: true })
    const page = await context.newPage()
    const shot = async (name: string) => { await page.waitForTimeout(350); await page.screenshot({ path: `docs/ui/v2-verify/${name}-${s.w}.png`, fullPage: true }) }
    api.add('taken@example.com', 'Taken Student')
    await signUp(page, 'Vera Student', 'vera@example.com')
    await expect(page.getByTestId('resend')).toContainText(/Resend email in \d+ s/) // the sign-up email was just sent
    await shot('1-verify-page')
    await page.getByRole('button', { name: 'Already verified? Check now' }).click()
    await expect(page.getByText('Your email is not verified yet.')).toBeVisible()
    await shot('2-not-verified-yet')
    await page.getByRole('button', { name: 'Use a different email' }).click()
    await page.getByLabel('New email address').fill('taken@example.com')
    await page.getByRole('button', { name: 'Send the link to this email' }).click()
    await expect(page.getByText('This email already belongs to another account.')).toBeVisible()
    await shot('3-different-email-taken')
    await page.getByLabel('New email address').fill('vera.fixed@example.com')
    await page.getByRole('button', { name: 'Send the link to this email' }).click()
    await expect(page.getByText('We sent a new link to vera.fixed@example.com.')).toBeVisible()
    await expect(page.getByTestId('verify-email')).toHaveText('vera.fixed@example.com')
    await shot('4-different-email-sent')
    api.fillHour('vera.fixed@example.com') // five emails in the last hour: the next one is refused with a plain message
    await page.reload()
    await page.getByTestId('resend').click()
    await expect(page.getByText('You have asked for several emails in the last hour.')).toBeVisible()
    await shot('5-hourly-limit')
    const link = api.linkFor('vera.fixed@example.com')
    api.expireLinks('vera.fixed@example.com')
    await page.goto(link)
    await expect(page.getByRole('heading', { name: 'Link expired' })).toBeVisible()
    await shot('6-link-expired')
    await page.goto('/#/verify-email?token=garbled')
    await expect(page.getByRole('heading', { name: 'Link not valid' })).toBeVisible()
    await shot('7-link-not-valid')
    // a fresh link signs the student in and opens the Dashboard, with a short toast
    const fresh = api.issueLink('vera.fixed@example.com')
    await page.goto(fresh)
    await expect(page.getByRole('heading', { name: /Welcome, Vera Student/ })).toBeVisible()
    await expect(page.getByText('Email verified', { exact: true })).toBeVisible()
    await shot('8-dashboard-after-link')
    await context.close()

    // a server that returns no session, on a device that is not signed in: the sign-in page says so
    const other = await browser.newContext({ viewport: { width: s.w, height: s.h } })
    const api2 = await fakeApi(other, API, { sessionOnVerify: false })
    api2.add('ben@example.com', 'Ben Student')
    const p2 = await other.newPage()
    const benLink = api2.issueLink('ben@example.com')
    await p2.goto(benLink)
    await expect(p2.getByText('Email verified. Please sign in.')).toBeVisible()
    await p2.waitForTimeout(350)
    await p2.screenshot({ path: `docs/ui/v2-verify/9-sign-in-after-link-${s.w}.png`, fullPage: true })
    // the same link again while signed out: the page explains and offers Sign in (signed in, it opens the Dashboard)
    await p2.goto(benLink)
    await expect(p2.getByRole('heading', { name: 'Already verified' })).toBeVisible()
    await p2.waitForTimeout(350)
    await p2.screenshot({ path: `docs/ui/v2-verify/10-already-verified-${s.w}.png`, fullPage: true })
    await other.close()
  }
})
