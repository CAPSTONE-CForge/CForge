// Password and profile screens (item 3) at 1366x768 and 375x740. Output: docs/ui/v2-account/<state>-<width>.png
import { expect, test, type Page, serveMemoryApi } from '../e2e/fixtures'
import { fakeApi } from '../e2e/fakeApi'

const API = 'http://localhost:5182' // the API-mode server in playwright.ui.config.ts
const SIZES = [{ w: 1366, h: 768 }, { w: 375, h: 740 }]

const shoot = (page: Page, name: string, w: number) => page.waitForTimeout(350).then(() => page.screenshot({ path: `docs/ui/v2-account/${name}-${w}.png`, fullPage: true }))

test('account screens', async ({ browser }) => {
  test.setTimeout(180_000)
  for (const s of SIZES) {
    // confirm password on sign-up, then the profile editors
    const demo = await browser.newContext({ viewport: { width: s.w, height: s.h } })
    await serveMemoryApi(demo)
    const page = await demo.newPage()
    await page.goto('/#/login')
    await page.getByRole('tab', { name: 'Create account' }).click()
    await page.getByLabel('Name').fill('Lia Student')
    await page.getByLabel('Email').fill(`lia${Date.now()}@example.com`)
    await page.getByLabel('Password', { exact: true }).fill('password123')
    await page.getByLabel('Confirm password').fill('password12')
    await page.getByRole('button', { name: 'Create my account' }).click()
    await expect(page.getByText('Enter the same password again.')).toBeVisible()
    await shoot(page, '1-sign-up-confirm', s.w)
    await page.getByLabel('Confirm password').fill('password123')
    await page.getByRole('button', { name: 'Create my account' }).click()
    await expect(page.getByRole('heading', { name: /Welcome, Lia Student/ })).toBeVisible()
    await page.goto('/#/settings')
    await page.getByRole('button', { name: 'Edit name' }).click()
    await page.getByRole('button', { name: 'Change password' }).click()
    await page.getByLabel('Current password').fill('nope-nope')
    await page.getByLabel('New password', { exact: true }).fill('newpass123')
    await page.getByLabel('Confirm new password').fill('newpass123')
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByText('Your current password is not correct.')).toBeVisible()
    await page.locator('#profile').scrollIntoViewIfNeeded()
    await page.locator('#profile').screenshot({ path: `docs/ui/v2-account/2-profile-editing-${s.w}.png` })
    await demo.close()

    // API mode: forgot password and the reset link
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, baseURL: API })
    const api = await fakeApi(ctx, API)
    api.add('mia@example.com', 'Mia Student', true)
    const p = await ctx.newPage()
    await p.goto('/#/forgot-password')
    await expect(p.getByRole('heading', { name: 'Reset your password' })).toBeVisible()
    await shoot(p, '3-forgot-password', s.w)
    await p.getByLabel('Email').fill('mia@example.com')
    await p.getByRole('button', { name: 'Send reset link' }).click()
    await expect(p.getByText(/If an account uses mia@example.com/)).toBeVisible()
    await shoot(p, '4-reset-link-sent', s.w)
    const link = api.resetLinkFor('mia@example.com')
    await p.goto(link)
    await p.getByLabel('New password', { exact: true }).fill('fresh-pass1')
    await p.getByLabel('Confirm new password').fill('fresh-pass')
    await p.getByRole('button', { name: 'Save new password' }).click()
    await expect(p.getByText('Enter the same password again.')).toBeVisible()
    await shoot(p, '5-new-password', s.w)
    await p.getByLabel('Confirm new password').fill('fresh-pass1')
    await p.getByRole('button', { name: 'Save new password' }).click()
    await expect(p.getByRole('heading', { name: /Welcome, Mia Student/ })).toBeVisible()
    await shoot(p, '6-dashboard-after-reset', s.w)
    await p.goto(link) // used
    await p.getByLabel('New password', { exact: true }).fill('fresh-pass1')
    await p.getByLabel('Confirm new password').fill('fresh-pass1')
    await p.getByRole('button', { name: 'Save new password' }).click()
    await expect(p.getByRole('heading', { name: 'Link not valid' })).toBeVisible()
    await shoot(p, '7-link-not-valid', s.w)
    await ctx.close()
  }
})
