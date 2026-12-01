// Item 8: the integrated challenges on the Integrated page, at 1366 and 375 wide. Output: docs/ui/v2-challenges/<state>-<width>.png
import { expect, test, serveMemoryApi } from '../e2e/fixtures'
import { seedScenario, registerNewStudent } from '../e2e/util'

test('integrated challenges', async ({ browser }) => {
  test.setTimeout(180_000)
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  await serveMemoryApi(ctx)
  const page = await ctx.newPage()
  await registerNewStudent(page, 'Shot Student')
  await seedScenario(page, 'C') // prerequisites applied: IC-1 and the non-heap IC-2 challenge are open
  await page.goto('/#/integrated')
  await expect(page.getByTestId('ic-challenges')).toBeVisible()
  for (const s of [{ w: 1366, h: 768 }, { w: 375, h: 740 }]) {
    await page.setViewportSize({ width: s.w, height: s.h })
    await page.getByTestId('ic-challenges').evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - (document.querySelector('header')?.getBoundingClientRect().height ?? 0) - 12))
    await page.waitForTimeout(300)
    await page.screenshot({ path: `docs/ui/v2-challenges/1-categories-${s.w}.png` })
  }
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/#/activity/IC-1a')
  await expect(page.getByTestId('skill-bar')).toContainText('Integrated challenge IC-1 · near transfer')
  await page.waitForTimeout(300)
  await page.screenshot({ path: 'docs/ui/v2-challenges/2-workspace-1366.png' })
  await ctx.close()
})
