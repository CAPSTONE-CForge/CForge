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
