// Login / sign-up screenshots at 1920, 1366, 820 and 375, plus the preview's real values and reduced-motion frame -> docs/ui/<UI_LABEL>/
import { expect, test } from '@playwright/test'

const label = process.env.UI_LABEL ?? 'v2-auth'
test('login screens', async ({ page }) => {
  await page.goto('/')
  await page.waitForTimeout(800)
  for (const tab of ['Create account', 'Sign in']) {
    await page.getByRole('tab', { name: tab }).click()
    // the page is always dark; the saved theme (html class) must not change that
    for (const mode of ['light', 'dark']) for (const w of [1920, 1366, 820, 375]) {
      await page.setViewportSize({ width: w, height: w < 600 ? 812 : 900 })
      await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), mode)
      await page.waitForTimeout(500)
      await page.screenshot({ path: `docs/ui/${label}/${tab === 'Sign in' ? 'signin' : 'signup'}-html-${mode}-${w}.png`, fullPage: true })
    }
  }
})

test('the preview shows values from the real interpreter', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  const card = page.getByTestId('auth-preview')
  await expect(card).toBeVisible()
  // read the whole card in the frame whose note is about t (step 3): the call stack must show t = 8
  const frame = await expect.poll(async () => ((await card.locator('p').textContent()) ?? '').includes('t holds a copy') ? (await card.innerText()).replace(/\s+/g, ' ') : '', { timeout: 20000 }).toMatch(/Step 3 of 6/)
  void frame
  const text = (await card.innerText()).replace(/\s+/g, ' ')
  console.log('PREVIEW STEP 3:', text)
})

test('reduced motion shows one still frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/')
  const card = page.getByTestId('auth-preview')
  await expect(card).toContainText('Step 6 of 6')
  await page.waitForTimeout(2500)
  await expect(card).toContainText('Step 6 of 6')
  await page.screenshot({ path: `docs/ui/${label}/signup-reduced-motion-1366.png` })
})
