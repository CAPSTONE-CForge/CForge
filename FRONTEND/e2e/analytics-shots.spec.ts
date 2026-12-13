// Screenshots of Learning Analytics at four sizes, dark and light: a new student and one with mixed results.
//   SHOTS_DIR=docs/ui/analytics/after npx playwright test e2e/analytics-shots.spec.ts
// Output: <new|mixed>-<width>-<dark|light>.png, full page; mixed-research-* with the research section open.
import { mkdirSync, writeFileSync } from 'node:fs'
import { test, expect } from './fixtures'
import { registerNewStudent, seedMixedStudent } from './util'

const SIZES = [[1920, 1080], [1440, 900], [1280, 720], [390, 844]] as const

for (const state of ['new', 'mixed'] as const) {
  test(`analytics screenshots: ${state} student`, async ({ page }) => {
    const dir = process.env.SHOTS_DIR
    test.skip(!dir, 'set SHOTS_DIR to take the screenshots')
    test.setTimeout(300_000)
    const errors: string[] = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push(String(e)))
    await registerNewStudent(page)
    if (state === 'mixed') await seedMixedStudent(page)
    mkdirSync(dir!, { recursive: true })
    const notes: string[] = []
    for (const theme of ['dark', 'light'] as const) for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/#/analytics')
      await expect(page.getByRole('heading', { level: 1, name: 'Learning Analytics' })).toBeVisible()
      const t = page.getByRole('button', { name: 'Toggle dark mode' })
      if ((await t.getAttribute('aria-pressed')) !== String(theme === 'dark')) await t.click()
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.waitForTimeout(400)
      await page.screenshot({ path: `${dir}/${state}-${w}-${theme}.png`, fullPage: true, animations: 'disabled' })
      notes.push(`${state} ${w}x${h} ${theme}: ${await page.evaluate(() => { const d = document.documentElement; return `page ${d.scrollHeight}px tall, ${d.scrollWidth - d.clientWidth}px sideways` })}`)
      const research = page.getByTestId('research-indicators').locator('summary')
      if (state === 'mixed' && await research.count()) {
        await research.click()
        await page.evaluate(() => window.scrollTo(0, 0))
        await page.screenshot({ path: `${dir}/mixed-research-${w}-${theme}.png`, fullPage: true, animations: 'disabled' })
        await research.click()
      }
    }
    writeFileSync(`${dir}/${state}-measurements.txt`, [...notes, `console errors: ${JSON.stringify(errors)}`].join('\n') + '\n')
  })
}
