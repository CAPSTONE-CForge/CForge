// Prints the keyboard tab order (accessible name of each stop) for the Shell and pages. Run: npm run ui:shots -- tab-order
import { test } from '../e2e/fixtures'
import { seedScenario, registerNewStudent } from '../e2e/util'

test('tab order', async ({ page }) => {
  await registerNewStudent(page, 'Tab Student')
  await seedScenario(page, 'C')
  for (const route of ['/#/', '/#/path']) {
    await page.setViewportSize({ width: 1366, height: 900 })
    await page.goto(route)
    await page.waitForTimeout(400)
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
    const stops: string[] = []
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      const s = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement
        const cs = getComputedStyle(e)
        const r = e.getBoundingClientRect()
        const ring = cs.outlineStyle !== 'none' || cs.boxShadow !== 'none'
        return `${(e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 48)} | ${Math.round(r.left)},${Math.round(r.top)} | ring:${ring}`
      })
      stops.push(s)
    }
    console.log(`TAB ORDER ${route}\n` + stops.map((x, i) => `${i + 1}. ${x}`).join('\n'))
  }
})

test('learning path map: one Tab stop, arrows move, Enter opens the panel heading, Esc returns', async ({ page }) => {
  const { expect } = await import('@playwright/test')
  await registerNewStudent(page, 'Map Student')
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/#/path')
  const nodes = page.locator('[data-node]')
  await expect(nodes.first()).toBeVisible()
  // exactly one node is in the Tab order
  expect(await page.locator('[data-node][tabindex="0"]').count()).toBe(1)
  await page.locator('[data-node][tabindex="0"]').focus()
  const first = await page.evaluate(() => document.activeElement?.getAttribute('data-node'))
  await page.keyboard.press('ArrowDown')
  const second = await page.evaluate(() => document.activeElement?.getAttribute('data-node'))
  expect(second).not.toBe(first)
  await page.keyboard.press('ArrowRight')
  expect(await page.evaluate(() => document.activeElement?.getAttribute('data-node'))).not.toBe(second)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('complementary', { name: 'Selected objective' }).getByRole('heading').first()).toBeFocused()
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => document.activeElement?.getAttribute('aria-pressed'))).toBe('true')
  // Tab from the map leaves it after one stop (next stop is in the side panel)
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => document.activeElement?.hasAttribute('data-node'))).toBe(false)
})

test('workspace: panels resize with the arrow keys', async ({ page }) => {
  const { expect } = await import('@playwright/test')
  await registerNewStudent(page, 'Split Student')
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/#/activity/1.1-E1')
  const sep = page.getByRole('separator', { name: 'Resize the problem panel' })
  await sep.focus()
  const before = Number(await sep.getAttribute('aria-valuenow'))
  await page.keyboard.press('ArrowRight')
  expect(Number(await sep.getAttribute('aria-valuenow'))).toBe(before + 16)
})

async function stops(page: import('@playwright/test').Page, n: number) {
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur())
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab')
    out.push(await page.evaluate(() => {
      const e = document.activeElement as HTMLElement
      const cs = getComputedStyle(e); const r = e.getBoundingClientRect()
      const name = (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 40)
      return `${name} | ${Math.round(r.left)},${Math.round(r.top)} | ${e.tabIndex > 0 ? 'POSITIVE TABINDEX ' : ''}ring:${cs.outlineStyle !== 'none' || cs.boxShadow !== 'none'}`
    }))
  }
  return out
}

test('tab order: workspace and flow screens', async ({ page }) => {
  test.setTimeout(180_000)
  await registerNewStudent(page, 'Flow Tab')
  const shots: Record<string, string[]> = {}
  await page.goto('/#/diagnostic'); await page.getByRole('button', { name: 'Begin' }).click(); await page.waitForTimeout(300)
  shots['skill check item (1366)'] = (await stops(page, 30)).slice(13)
  await seedScenario(page, 'C')
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/#/activity/2.2-M1'); await page.waitForTimeout(400)
  shots['workspace (1366)'] = (await stops(page, 36)).slice(14)
  await page.setViewportSize({ width: 820, height: 900 }); await page.waitForTimeout(300)
  await page.goto('/#/activity/2.2-M1'); await page.waitForTimeout(400)
  shots['workspace (820, tabs)'] = (await stops(page, 24)).slice(4)
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/#/activity/2.2-E1'); await page.getByTestId('check-skill').click()
  await page.getByTestId('start-quick-check').click(); await page.waitForTimeout(400)
  shots['quick check (1366)'] = (await stops(page, 30)).slice(13)
  for (const [k, v] of Object.entries(shots)) console.log(`TAB ORDER ${k}\n` + v.map((x, i) => `${i + 1}. ${x}`).join('\n'))
})

test('code editor: Esc then Tab leaves it (no keyboard trap)', async ({ page }) => {
  const { expect } = await import('@playwright/test')
  await registerNewStudent(page, 'Trap Student')
  await seedScenario(page, 'C')
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/#/activity/2.2-M1')
  await page.locator('.cm-content').click()
  await page.keyboard.press('Tab') // indents
  expect(await page.evaluate(() => document.activeElement?.classList.contains('cm-content'))).toBe(true)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => document.activeElement?.classList.contains('cm-content'))).toBe(false)
})
