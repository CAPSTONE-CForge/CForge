// Measures the Workspace layout per width (for DESIGN_DIRECTION.md) and saves a screenshot of each.
import { test } from '../e2e/fixtures'
import { seedScenario, registerNewStudent } from '../e2e/util'

test('workspace widths', async ({ page }) => {
  await registerNewStudent(page, 'Width Student')
  await seedScenario(page, 'C')
  const out = process.env.UI_LABEL ?? 'v2-before'
  for (const w of [1366, 1280, 1024, 820, 768, 375]) {
    await page.setViewportSize({ width: w, height: 900 })
    await page.goto('/#/activity/2.2-M1')
    await page.getByRole('button', { name: 'Visualize', exact: true }).click()
    await page.waitForTimeout(400)
    const m = await page.evaluate(() => {
      const r = (sel: string) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? `${Math.round(b.left)}+${Math.round(b.width)}x${Math.round(b.height)} @y${Math.round(b.top)}` : 'hidden' }
      const run = document.querySelector('button:has(svg) + button[data-testid=check-skill], [data-testid=check-skill]')!.getBoundingClientRect()
      const runBtn = [...document.querySelectorAll('button')].find((b) => /Run & Visualize/.test(b.textContent ?? ''))!.getBoundingClientRect()
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        sidebar: r('aside.fixed'), problem: r('aside[aria-label=Problem]'), editor: r('.cm-editor'), editorPanel: r('section[aria-label=Code]'),
        visualizer: r('section[aria-label^="Memory visualizer"]'), panel: r('section[aria-label^="Skill feedback"]'),
        checkWrapsBelowRun: Math.round(run.top) > Math.round(runBtn.top),
      }
    })
    console.log('W', w, JSON.stringify(m))
    await page.screenshot({ path: `docs/ui/${out}/workspace-light-${w}.png` })
  }
})
