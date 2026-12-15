// Login / sign-up screenshots at 1920, 1366, 820 and 375, plus the preview's real values and reduced-motion frame -> docs/ui/<UI_LABEL>/
import { expect, test } from '../e2e/fixtures'

const label = process.env.UI_LABEL ?? 'v2-auth'
test('login screens', async ({ page }) => {
  await page.goto('/#/login')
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
  await page.goto('/#/login')
  const card = page.getByTestId('auth-preview')
  await expect(card).toBeVisible()
  // at step 3 (after score = score + 5) the real call stack holds myScore = 80 and score = 85; read from data-value, not from text mid-transition
  const vars = async () => card.locator('[data-var]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-var')}=${e.querySelector('[data-value]')?.getAttribute('data-value')}`).join(' '))
  await expect.poll(async () => ((await card.innerText()).includes('Step 3 of 6') ? await vars() : ''), { timeout: 20000 }).toBe('main.myScore=80 main.result=? addBonus.score=85')
})

test('reduced motion shows one still frame', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#/login')
  const card = page.getByTestId('auth-preview')
  await expect(card).toContainText('Step 6 of 6')
  await page.waitForTimeout(2500)
  await expect(card).toContainText('Step 6 of 6')
  await page.screenshot({ path: `docs/ui/${label}/signup-reduced-motion-1366.png` })
})

test('the form never moves while the preview plays, and the page fits 1366x768', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#/login')
  const card = page.getByTestId('auth-preview')
  await expect(card).toBeVisible()
  await page.getByRole('tab', { name: 'Create account' }).click()
  const field = page.getByLabel('Full name')
  await page.waitForTimeout(1200) // the one entrance on load is over
  const tops = new Set<string>()
  const heights = new Set<number>()
  for (let k = 0; k < 40; k++) { // about 14 s: a full loop and a bit more
    const f = await field.boundingBox(); const c = await card.boundingBox()
    tops.add(`${Math.round(f!.x)},${Math.round(f!.y)}`); heights.add(Math.round(c!.height))
    await page.waitForTimeout(350)
  }
  expect([...tops]).toHaveLength(1)
  expect([...heights]).toHaveLength(1)
  const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  console.log('overflow at 1366x768:', over, 'card height:', [...heights][0])
  expect(over).toBeLessThanOrEqual(0)
})

test('step by hand: mid-step and final step screenshots', async ({ page }) => {
  for (const w of [1920, 1366]) {
    await page.setViewportSize({ width: w, height: w === 1920 ? 1080 : 768 })
    await page.goto('/#/login')
    const card = page.getByTestId('auth-preview')
    await expect(card).toBeVisible()
    await page.getByRole('button', { name: 'Pause' }).click()
    while (!(await card.innerText()).includes('Step 3 of 6')) await page.getByRole('button', { name: 'Next step' }).click()
    await page.waitForTimeout(900)
    await page.screenshot({ path: `docs/ui/${label}/preview-mid-step-${w}.png` })
    while (!(await card.innerText()).includes('Step 6 of 6')) await page.getByRole('button', { name: 'Next step' }).click()
    await page.waitForTimeout(900)
    await page.screenshot({ path: `docs/ui/${label}/preview-final-${w}.png` })
  }
})
