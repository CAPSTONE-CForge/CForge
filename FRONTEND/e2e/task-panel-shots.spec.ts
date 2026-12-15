// Screenshots of the activity page's task panel at three sizes, dark and light, with its scroll height beside them.
//   SHOTS_DIR=docs/ui/task-panel/after [SHOTS_IDS=1.1-M3,2.2-M3] npx playwright test e2e/task-panel-shots.spec.ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { test, expect } from './fixtures'
import { registerNewStudent, seedScenario } from './util'

const IDS = process.env.SHOTS_IDS?.split(',') ?? ['1.1-E1', '1.1-M3', '1.3-M1', '2.2-M1', '1.3-H1'] // prediction, typed input, one-line call, longer call, hard
// SHOTS_SIZES: other sizes, e.g. 1280x800,375x812
const SIZES = (process.env.SHOTS_SIZES?.split(',').map((x) => x.split('x').map(Number) as [number, number]) ?? [[1440, 900], [1280, 720], [390, 844]]) as readonly (readonly [number, number])[]

test('task panel screenshots', async ({ page }) => {
  const dir = process.env.SHOTS_DIR
  test.skip(!dir, 'set SHOTS_DIR to take the screenshots')
  test.setTimeout(600_000)
  await registerNewStudent(page)
  // SHOTS_SCENARIO=E opens every objective (C opens the later Functions ones and 2.2)
  if (process.env.SHOTS_SCENARIO === 'E') await seedScenario(page, 'E', /#\/activity\/2\.7-M1$/)
  else await seedScenario(page, 'C')
  mkdirSync(dir!, { recursive: true })
  const notes: string[] = []
  for (const theme of ['dark', 'light'] as const) {
    await page.goto('/#/')
    const t = page.getByRole('button', { name: 'Toggle dark mode' })
    if ((await t.getAttribute('aria-pressed')) !== String(theme === 'dark')) await t.click()
    for (const id of IDS) for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto(`/#/activity/${id}`)
      const panel = page.getByRole('complementary', { name: 'Task' })
      await expect(panel).toBeVisible()
      await page.waitForTimeout(300)
      await page.screenshot({ path: `${dir}/${id}-${w}-${theme}.png`, animations: 'disabled', fullPage: w < 768 })
      if (theme === 'dark') notes.push(`${id} ${w}x${h}: ${await panel.evaluate((e) => `content ${e.scrollHeight}px in a panel of ${e.clientHeight}px${e.scrollHeight > e.clientHeight ? ' (scrolls)' : ''}`)}`)
    }
  }
  writeFileSync(`${dir}/measurements.txt`, notes.join('\n') + '\n')
})
