// On desktop the activity page fills the window: the columns end together, one page padding above the bottom, no page scroll.
import { expect, test, type Page } from './fixtures'
import { registerNewStudent } from './util'

async function fits(page: Page, label: string) {
  await page.waitForTimeout(300)
  const m = await page.evaluate(() => {
    const grid = document.querySelector('nav[aria-label="Activity tools"]')!.parentElement!
    const cols = [...grid.children].filter((e) => ['ASIDE', 'SECTION', 'NAV'].includes(e.tagName) && e.getBoundingClientRect().width > 0)
    const box = grid.getBoundingClientRect()
    const code = document.querySelector('section[aria-label=Code]')!
    const last = [...code.children].filter((e) => e.getBoundingClientRect().height > 0).at(-1)!.getBoundingClientRect()
    return {
      bottoms: cols.map((e) => Math.round(e.getBoundingClientRect().bottom)),
      bottomGap: Math.round(innerHeight - box.bottom),
      sideGap: Math.round(document.documentElement.clientWidth - box.right),
      scroll: Math.max(document.documentElement.scrollHeight - innerHeight, document.getElementById('main')!.scrollHeight - document.getElementById('main')!.clientHeight),
      clipped: Math.round(last.bottom - code.getBoundingClientRect().bottom),
    }
  })
  expect(new Set(m.bottoms).size, `${label} ${JSON.stringify(m)}`).toBe(1)
  expect(m.bottomGap, `${label} ${JSON.stringify(m)}`).toBe(24)
  expect(m.scroll, `${label} ${JSON.stringify(m)}`).toBeLessThanOrEqual(0)
  expect(m.clipped, `${label} ${JSON.stringify(m)}`).toBeLessThanOrEqual(0)
}

for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 720]]) {
  test(`activity page fills ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await registerNewStudent(page, 'Height Student')
    const shots = process.env.SHOTS
    const shot = async (name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}-${width}x${height}.png` }) }

    await page.goto('/#/activity/1.1-M2')
    await expect(page.getByRole('button', { name: 'Visualize', exact: true })).toBeVisible()
    await fits(page, 'building, sidebar collapsed')
    await shot('building')
    await page.getByRole('button', { name: /expand/i }).first().click()
    await fits(page, 'building, sidebar expanded')
    await page.getByRole('button', { name: /collapse/i }).first().click()
    await page.locator('.cm-content').first().fill('#include <stdio.h>\nint main(void) {\n    int x = 4;\n    printf("%d", x);\n    return 0;\n}')
    await page.getByRole('button', { name: 'Visualize', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Back to building' })).toBeVisible()
    await fits(page, 'step view')
    await shot('step')

    // a trace activity has the prediction box and its marks under the editor
    await page.goto('/#/activity/1.1-E1')
    await page.getByLabel(/Your predicted output/).fill('1\n2\n3\n4')
    await fits(page, 'trace')
    await page.getByTestId('answer-footer').getByRole('button').first().click()
    await page.waitForTimeout(600)
    await fits(page, 'trace, checked')
    await shot('trace-checked')
  })
}
