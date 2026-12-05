// The two experiments added for item 9 (SO 1.1 and SO 2.1), at 1366x768 and 375x740. Output: docs/ui/v2-labs-new/<state>-<width>.png
import { expect, test, serveMemoryApi } from '../e2e/fixtures'
import { registerNewStudent } from '../e2e/util'

const SIZES = [{ w: 1366, h: 768 }, { w: 375, h: 740 }]

test('new laboratory experiments', async ({ browser }) => {
  test.setTimeout(120_000)
  for (const s of SIZES) {
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h } })
    await serveMemoryApi(ctx)
    const page = await ctx.newPage()
    const shot = async (name: string) => { await page.waitForTimeout(400); await page.screenshot({ path: `docs/ui/v2-labs-new/${name}-${s.w}.png`, fullPage: true }) }
    await registerNewStudent(page, 'Lab Student')
    await page.goto('/#/labs/functions/proto')
    await expect(page.getByRole('heading', { name: 'Declare before you call' })).toBeVisible()
    await shot('1-proto-prototype')
    await page.getByLabel('How area() is announced').selectOption('none')
    await page.getByRole('button', { name: 'Run experiment' }).click()
    await expect(page.getByText(/implicit declaration of function 'area'/)).toBeVisible()
    await shot('2-proto-no-prototype')
    await page.goto('/#/labs/params/value')
    await expect(page.getByRole('heading', { name: 'Copies stay in the function' })).toBeVisible()
    await page.getByRole('button', { name: 'Run experiment' }).click()
    await shot('3-value-copy')
    await ctx.close()
  }
})
