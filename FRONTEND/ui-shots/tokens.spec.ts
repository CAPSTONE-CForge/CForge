import { test } from '@playwright/test'

test('design-token preview → docs/ui/tokens.png', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/#/tokens')
  await page.getByRole('heading', { name: 'Light — design tokens' }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: 'docs/ui/tokens.png', fullPage: true })
})
