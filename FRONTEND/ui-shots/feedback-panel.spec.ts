// The Feedback panel after a failed submission, on the in-memory test server.
// Run: SHOTS_DIR=docs/ui/polish/feedback/after npx playwright test -c playwright.ui.config.ts feedback-panel
import { writeFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { test } from '../e2e/fixtures'
import { registerNewStudent } from '../e2e/util'
import { ACT } from '../src/content/bank/index'

const dir = process.env.SHOTS_DIR ?? 'docs/ui/polish/feedback/after'
const id = Object.keys(ACT).find((k) => ACT[k].title === 'Call Does Not Match the Prototype')!
// the call is fixed, but printf has one %d too many
const CODE = `#include <stdio.h>

int area(int w, int h);

int main(void) {
    printf("%d %d\\n", area(6, 3));
    return 0;
}

int area(int w, int h) {
    return w * h;
}`

test('feedback panel after a failed check', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.setViewportSize({ width: 1440, height: 900 })
  await registerNewStudent(page, 'Feedback Student')
  await page.goto(`/#/activity/${id}`)
  await page.locator('.cm-content').fill(CODE)
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('feedback')).toBeVisible()
  const report: Record<string, unknown> = { id }
  for (const w of [1440, 390]) {
    for (const mode of ['dark', 'light']) {
      await page.setViewportSize({ width: w, height: w < 600 ? 844 : 900 })
      await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), mode)
      await page.waitForTimeout(500) // the layout changes between widths
      const panel = page.locator('section', { has: page.getByTestId('feedback') }).last()
      await panel.scrollIntoViewIfNeeded()
      report[`${w}-${mode}`] = await page.evaluate(() => {
        const sec = document.querySelector('[data-testid="feedback"]')?.closest('section')
        const sideways = [...(sec?.querySelectorAll('*') ?? [])].filter((e) => e.scrollWidth > e.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowX)).map((e) => e.tagName + '.' + (e as HTMLElement).className.toString().slice(0, 40))
        return { pageSideways: document.documentElement.scrollWidth - document.documentElement.clientWidth, panelSideways: sideways }
      })
      await page.screenshot({ path: `${dir}/feedback-${w}-${mode}.png`, fullPage: w < 600 })
      await panel.screenshot({ path: `${dir}/feedback-panel-${w}-${mode}.png` })
    }
  }
  // reopened from the tool bar at 390, the panel's top must land below the sticky header
  await page.getByRole('button', { name: /^Console/ }).click()
  await page.getByRole('button', { name: /^Feedback/ }).click()
  await page.waitForTimeout(500)
  report.headerGap390 = await page.evaluate(() => {
    const header = document.querySelector('header.sticky')!.getBoundingClientRect()
    const panel = document.querySelector('[data-testid="feedback"]')!.closest('section')!.getBoundingClientRect()
    return Math.round(panel.top - header.bottom)
  })
  // keyboard order inside the panel
  report.focusOrder390 = await page.evaluate(() => [...document.querySelector('[data-testid="feedback"]')!.closest('section')!.querySelectorAll('button, a[href], summary')].map((e) => (e.textContent ?? '').trim().slice(0, 30)))
  report.consoleErrors = errors
  writeFileSync(`${dir}/measure.json`, JSON.stringify(report, null, 2))
})
