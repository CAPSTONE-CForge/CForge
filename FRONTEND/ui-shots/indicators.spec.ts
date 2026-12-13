// Item 7: the Primary indicators panel in Analytics, at 1366 and 375 wide. Output: docs/ui/v2-evidence/<state>-<width>.png
import { expect, test, serveMemoryApi } from '../e2e/fixtures'
import { seedScenario, registerNewStudent } from '../e2e/util'

test('primary indicators', async ({ browser }) => {
  test.setTimeout(180_000)
  // the scenario helper expects the desktop header, so the flow runs wide and the page is then narrowed
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  await serveMemoryApi(ctx)
  const page = await ctx.newPage()
  await registerNewStudent(page, 'Shot Student')
  await seedScenario(page, 'C') // the first mistake is replayed; the editor holds the second try
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('remediation-banner')).toBeVisible()
  await page.goto('/#/analytics')
  await page.getByTestId('research-indicators').locator('summary').first().click()
  for (const s of [{ w: 1366, h: 768 }, { w: 375, h: 740 }]) {
    await page.setViewportSize({ width: s.w, height: s.h })
    // scroll the panel to just below the sticky header, then capture the screen
    await page.getByTestId('primary-indicators').first().evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - (document.querySelector('header')?.getBoundingClientRect().height ?? 0) - 12))
    await page.waitForTimeout(300)
    await page.screenshot({ path: `docs/ui/v2-indicators/1-primary-indicators-${s.w}.png` })
  }
  await ctx.close()
})
