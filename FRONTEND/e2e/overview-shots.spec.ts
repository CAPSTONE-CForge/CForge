// Screenshots of the three overviews at four sizes, dark and light, with a few measurements beside them.
//   SHOTS_DIR=docs/ui/overview-polish/after npx playwright test e2e/overview-shots.spec.ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { test, expect } from './fixtures'
import { registerNewStudent } from './util'

const SIZES = [[1920, 1080], [1440, 900], [1280, 720], [390, 844]] as const
const HIDE_BAR = 'body > div header.sticky { visibility: hidden }'

test('overview screenshots and measurements', async ({ page }) => {
  const dir = process.env.SHOTS_DIR
  test.skip(!dir, 'set SHOTS_DIR to take the screenshots')
  test.setTimeout(600_000)
  await registerNewStudent(page)
  mkdirSync(dir!, { recursive: true })
  const notes: string[] = []
  for (const theme of ['dark', 'light'] as const) {
    const t = page.getByRole('button', { name: 'Toggle dark mode' })
    if ((await t.getAttribute('aria-pressed')) !== String(theme === 'dark')) await t.click()
    for (const m of ['functions', 'pointers', 'params']) for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto(`/#/module/${m}`)
      await page.reload()
      const ov = page.getByTestId('overview')
      await expect(ov).toBeVisible()
      // CodeMirror measures wrapped lines once they are on screen; the line numbers follow then
      await ov.locator('.cm-editor').scrollIntoViewIfNeeded()
      await page.waitForTimeout(400)
      await ov.screenshot({ path: `${dir}/${m}-${w}-${theme}.png`, style: HIDE_BAR, animations: 'disabled' })
      if (theme === 'dark') {
        const info = await page.evaluate(() => {
          const ov = document.querySelector('[data-testid=overview]')!.getBoundingClientRect()
          const sc = document.querySelector('[data-testid=overview] .cm-scroller') as HTMLElement
          const cs = getComputedStyle(document.querySelector('[data-testid=overview] .cm-content')!)
          return { pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, overviewWidth: Math.round(ov.width), codeSideways: sc.scrollWidth - sc.clientWidth, codeVertical: sc.scrollHeight - sc.clientHeight, codeFont: cs.fontSize }
        })
        notes.push(`${m} ${w}: ${JSON.stringify(info)}`)
      }
      if (m === 'params' && theme === 'dark' && w !== 390) {
        await ov.getByRole('button', { name: 'Step through the sample' }).click()
        for (let i = 0; i < 3; i++) await ov.getByRole('button', { name: 'Next step' }).first().click()
        const edges = await page.evaluate(() => ['overview-sample', 'overview-run'].map((id) => { const r = document.getElementById(id)!.closest('section')!.getBoundingClientRect(); return `${Math.round(r.top)}-${Math.round(r.bottom)}` }))
        notes.push(`${m} ${w} running: sample panel ${edges[0]}, run panel ${edges[1]}`)
        await ov.screenshot({ path: `${dir}/${m}-${w}-${theme}-running.png`, style: HIDE_BAR, animations: 'disabled' })
      }
    }
  }
  writeFileSync(`${dir}/measurements.txt`, notes.join('\n') + '\n')
})
