// The map: a card opens its objective, a locked one says why and stays put, and no connector line runs over a card.
import { expect, test } from './fixtures'
import { registerNewStudent } from './util'

test('map cards open unlocked objectives only, by click and by keyboard', async ({ page }) => {
  await registerNewStudent(page, 'Map Student')
  await page.goto('/#/path')
  await expect(page.getByText('Use arrow keys to move between skills. Press Enter to open one.')).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Selected objective' })).toHaveCount(0)
  expect(await page.locator('[data-node][tabindex="0"]').count()).toBe(1)

  const locked = page.locator('[data-node="3.1"]')
  await expect(locked).toHaveAttribute('aria-disabled', 'true')
  await expect(locked).toHaveAccessibleDescription(/Locked\. .*SO 1\.3/)
  await locked.focus()
  await expect(page.getByRole('tooltip')).toContainText('SO 1.3')
  await page.keyboard.press('Enter')
  await locked.click({ force: true })
  await expect(page).toHaveURL(/#\/path$/)

  await page.locator('[data-node="1.1"]').focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('[data-node="1.2"]')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/so\/1\.1$/)
  await page.goto('/#/path')
  await page.locator('[data-node="1.1"]').click()
  await expect(page).toHaveURL(/#\/so\/1\.1$/)
})

for (const width of [1920, 1440, 1280, 1024]) {
  test(`connector lines stay off the cards at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await registerNewStudent(page, 'Line Student')
    await page.goto('/#/path')
    const ids = await page.locator('[data-node]').evaluateAll((all) => all.map((e) => e.getAttribute('data-node')!))
    expect(ids).toHaveLength(23)
    let drawn = 0
    for (const id of ids) {
      await page.locator(`[data-node="${id}"]`).focus()
      await page.waitForTimeout(50)
      const r = await page.evaluate(() => {
        const cards = [...document.querySelectorAll<HTMLElement>('[data-node]')].map((e) => ({ id: e.dataset.node, r: e.getBoundingClientRect() }))
        const paths = [...document.querySelectorAll<SVGPathElement>('svg path[stroke-width="2"]')].filter((p) => p.ownerSVGElement!.getBoundingClientRect().width > 100)
        const over: string[] = []
        for (const p of paths) {
          const m = p.getScreenCTM()!
          for (let d = 0; d <= p.getTotalLength(); d += 3) {
            const q = p.getPointAtLength(d).matrixTransform(m)
            const hit = cards.find((c) => q.x > c.r.left + 1 && q.x < c.r.right - 1 && q.y > c.r.top + 1 && q.y < c.r.bottom - 1)
            if (hit) { over.push(hit.id!); break }
          }
        }
        return { over, n: paths.length }
      })
      expect(r.over, `lines of ${id}`).toEqual([])
      drawn += r.n
    }
    expect(drawn).toBeGreaterThan(40)
  })
}
