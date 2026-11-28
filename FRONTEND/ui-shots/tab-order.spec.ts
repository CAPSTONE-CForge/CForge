// Prints the keyboard tab order (accessible name of each stop) for the Shell and pages. Run: npm run ui:shots -- tab-order
import { test } from '@playwright/test'
import { launchDemo, registerNewStudent } from '../e2e/util'

test('tab order', async ({ page }) => {
  await registerNewStudent(page, 'Tab Student')
  await launchDemo(page, 'C')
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
