// Login / sign-up screenshots at 1920, 1366, 820, light and dark -> docs/ui/<UI_LABEL>/
import { test } from '@playwright/test'

const label = process.env.UI_LABEL ?? 'v2-login'
test('login screens', async ({ page }) => {
  await page.goto('/')
  for (const tab of ['Create account', 'Sign in']) {
    await page.getByRole('tab', { name: tab }).click()
    for (const mode of ['light', 'dark']) for (const w of [1920, 1366, 820, 375]) {
      await page.setViewportSize({ width: w, height: w < 600 ? 812 : 900 })
      await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), mode)
      await page.waitForTimeout(250)
      await page.screenshot({ path: `docs/ui/${label}/${tab === 'Sign in' ? 'signin' : 'signup'}-${mode}-${w}.png`, fullPage: true })
    }
  }
})
