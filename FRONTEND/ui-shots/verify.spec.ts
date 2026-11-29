// Every email-verification state at 1366x768 and 375x740. Output: docs/ui/v2-verify/<state>-<width>.png
import { expect, test, type Page } from '@playwright/test'

const SIZES = [{ w: 1366, h: 768 }, { w: 375, h: 740 }]
const KEY = 'cforge:v2:verifications'

async function signUp(page: Page, name: string, email: string) {
  await page.goto('/')
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
}
const setExpiry = (page: Page, ms: number) => page.evaluate(([k, t]) => localStorage.setItem(k as string, JSON.stringify(JSON.parse(localStorage.getItem(k as string) ?? '[]').map((v: object) => ({ ...v, expiresAt: t })))), [KEY, ms])

test('verify states', async ({ page }) => {
  test.setTimeout(180_000)
  for (const s of SIZES) {
    await page.setViewportSize({ width: s.w, height: s.h })
    const shot = async (name: string) => { await page.waitForTimeout(350); await page.screenshot({ path: `docs/ui/v2-verify/${name}-${s.w}.png`, fullPage: true }) }
    const n = Date.now()
    const taken = `taken${n}@example.com`
    await signUp(page, 'Taken Student', taken)
    await page.getByRole('button', { name: 'Sign out' }).click()
    await signUp(page, 'Vera Student', `vera${n}@example.com`)
    await expect(page.getByTestId('resend')).toContainText(/Resend email in \d+ s/) // the sign-up email was just sent
    await shot('1-verify-page')
    await page.getByRole('button', { name: 'I’ve verified my email' }).click()
    await expect(page.getByText('Your email is not verified yet.')).toBeVisible()
    await shot('2-not-verified-yet')
    await page.getByRole('button', { name: 'Use a different email' }).click()
    await page.getByLabel('New email address').fill(taken)
    await page.getByRole('button', { name: 'Send the link to this email' }).click()
    await expect(page.getByText('This email already belongs to another account.')).toBeVisible()
    await shot('3-different-email-taken')
    await page.getByLabel('New email address').fill(`vera.fixed${n}@example.com`)
    await page.getByRole('button', { name: 'Send the link to this email' }).click()
    await expect(page.getByText(`We sent a new link to vera.fixed${n}@example.com.`)).toBeVisible()
    await expect(page.getByTestId('verify-email')).toHaveText(`vera.fixed${n}@example.com`)
    await shot('4-different-email-sent')
    // five emails in the last hour: the next one is refused with a plain message
    await page.evaluate(() => {
      const id = JSON.parse(localStorage.getItem('cforge:v2:session')!).studentId
      const now = Date.now()
      localStorage.setItem('cforge:v2:verification-sends', JSON.stringify({ [id]: [0, 1, 2, 3, 4].map((i) => now - 600_000 + i * 70_000) }))
    })
    await page.reload()
    await page.getByTestId('resend').click()
    await expect(page.getByText('You have asked for several emails in the last hour.')).toBeVisible()
    await shot('5-hourly-limit')
    const href = (await page.getByRole('link', { name: 'Open the verification link' }).getAttribute('href'))!
    await setExpiry(page, 0)
    await page.goto('/' + href)
    await expect(page.getByRole('heading', { name: 'Link expired' })).toBeVisible()
    await shot('6-link-expired')
    await setExpiry(page, Date.now() + 3600_000)
    await page.goto('/#/verify-email?token=garbled')
    await expect(page.getByRole('heading', { name: 'Link not valid' })).toBeVisible()
    await shot('7-link-not-valid')
    await page.goto('/' + href)
    await expect(page.getByRole('heading', { name: 'Email verified' })).toBeVisible()
    await shot('8-email-verified')
    await page.getByRole('button', { name: 'Continue' }).click()
    await expect(page.getByRole('heading', { name: /Welcome, Vera Student/ })).toBeVisible()
    await shot('9-dashboard-after-verify')
    await page.goto('/' + href)
    await expect(page.getByRole('heading', { name: 'Already verified' })).toBeVisible()
    await shot('10-already-verified')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: /Welcome, Vera Student/ })).toBeVisible()
    await page.evaluate(() => localStorage.removeItem('cforge:v2:session'))
  }
})
