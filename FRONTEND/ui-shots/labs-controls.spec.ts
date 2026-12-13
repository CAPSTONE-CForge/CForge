// Laboratory setup controls: three experiments (one per lab) at 1440x900 and 390x844, dark and light, plus a measurement of
// the setup row on every experiment at 1440 (control heights, widths, bottom edges, label above the control).
//   SHOTS_DIR=docs/ui/polish/labs-controls/before npx playwright test -c playwright.ui.config.ts labs-controls
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Page } from '../e2e/fixtures'
import { registerNewStudent } from '../e2e/util'
import { LABS } from '../src/content/labs'

const dir = process.env.SHOTS_DIR
const SHOTS = ['functions/rec', 'pointers/heap', 'params/value']

async function setTheme(page: Page, theme: 'dark' | 'light') {
  const t = page.getByRole('button', { name: 'Toggle dark mode' }).filter({ visible: true }).first()
  if ((await t.getAttribute('aria-pressed')) !== String(theme === 'dark')) await t.click()
}

test('laboratory setup controls', async ({ page }) => {
  test.skip(!dir, 'set SHOTS_DIR to take the screenshots')
  test.setTimeout(600_000)
  mkdirSync(dir!, { recursive: true })
  await registerNewStudent(page, 'Lab Student')
  const out: Record<string, unknown> = {}
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const [lab, l] of Object.entries(LABS)) for (const e of l.experiments) {
    await page.goto(`/#/labs/${lab}/${e.id}`)
    await expect(page.getByRole('heading', { name: e.title, level: 1 })).toBeVisible()
    out[`${lab}/${e.id}`] = await page.locator('section[aria-label="Setup"] > div').last().evaluate((row) => {
      const r = (el: Element) => el.getBoundingClientRect()
      const ctrls = [...row.querySelectorAll('input, select')].map((c) => {
        const lab = c.closest('label')!.querySelector('span')!
        return { label: (lab as HTMLElement).innerText, tag: c.tagName.toLowerCase(), h: Math.round(r(c).height), w: Math.round(r(c).width), bottom: Math.round(r(c).bottom), labelAbove: r(lab).bottom <= r(c).top + 1 }
      })
      const run = row.querySelector('button')!
      return { controls: ctrls, run: { h: Math.round(r(run).height), bottom: Math.round(r(run).bottom) }, oneRow: new Set([...ctrls.map((c) => c.bottom), Math.round(r(run).bottom)]).size === 1 }
    })
  }
  for (const route of SHOTS) for (const theme of ['dark', 'light'] as const) for (const [w, h] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width: w, height: h })
    await page.goto(`/#/labs/${route}`)
    await expect(page.locator('main h1')).toBeVisible()
    await setTheme(page, theme)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${dir}/${route.replace('/', '-')}-${w}-${theme}.png`, fullPage: true, animations: 'disabled' })
    out[`sideways ${route} ${w} ${theme}`] = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  }
  writeFileSync(`${dir}/measure.json`, JSON.stringify(out, null, 1))
})
