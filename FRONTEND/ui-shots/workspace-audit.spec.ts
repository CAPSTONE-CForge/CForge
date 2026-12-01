// Audit of every activity answer type: before a try, after a wrong try, after a right try, at 1920x1080, 1366x768 and 820. Dark mode.
// Output: docs/ui/<UI_LABEL>/<kind>-<state>-<width>.png and a measurement line per shot. A different Easy activity per size keeps "before" clean.
import { expect, test } from '../e2e/fixtures'
import type { Page } from '@playwright/test'
import { ACT } from '../src/content/bank/index'
import { startCase, registerNewStudent, solveCurrent } from '../e2e/util'

const label = process.env.UI_LABEL ?? 'v2-fix/audit'
const SIZES = [{ w: 1920, h: 1080 }, { w: 1366, h: 768 }, { w: 820, h: 1180 }]
const PICK: Record<string, string[]> = {
  trace: ['1.1-E1', '1.1-E4', '1.2-E1'],
  code: ['1.1-E2', '1.2-E2', '1.2-E3'],
  fix: ['1.5-E3', '1.6-E3', '3.5-E3'],
  build: ['1.1-E3', '1.1-E5', '3.1-E5'],
  memory: ['1.5-E1', '3.1-E1', '3.2-E1'],
}

async function measure(page: Page) {
  return page.evaluate(() => {
    const r = (sel: string) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? { top: Math.round(b.top), bottom: Math.round(b.bottom) } : null }
    const dock = r('section[aria-label^="Skill feedback"]')
    const check = r('[data-testid=check-skill]')
    const marks = r('[data-testid=trace-marks]')
    const scrollers = [...document.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 4 && e.getBoundingClientRect().width > 0 }).map((e) => (e.getAttribute('aria-label') || e.className.toString().split(' ')[0] || e.tagName).slice(0, 24))
    return { pageScroll: document.documentElement.scrollHeight - innerHeight, vh: innerHeight, dock, check, marks, marksUnderDock: !!(dock && marks && marks.bottom > dock.top), scrollers }
  })
}

test('workspace audit', async ({ page }) => {
  test.setTimeout(300_000)
  await registerNewStudent(page, 'Audit Student')
  await startCase(page, 'E')
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  for (const [si, s] of SIZES.entries()) {
    if (process.env.UI_ONLY && +process.env.UI_ONLY !== s.w) continue
    await page.setViewportSize({ width: s.w, height: s.h })
    for (const [kind, ids] of Object.entries(PICK)) {
      const id = ids[si]
      const a = ACT[id]
      const shot = async (state: string) => {
        await page.waitForTimeout(500)
        const m = await measure(page)
        console.log('M', kind, state, s.w, JSON.stringify(m))
        await page.screenshot({ path: `docs/ui/${label}/${kind}-${state}-${s.w}.png` })
      }
      await page.goto(`/#/activity/${id}`)
      await expect(page.getByTestId('skill-bar')).toBeVisible()
      await page.evaluate(() => document.documentElement.classList.add('dark'))
      if (s.w < 1024) await page.getByRole('tab', { name: 'Code' }).click()
      await shot('1-before')
      // a wrong try, through the UI
      if (kind === 'trace') { await page.getByLabel(/Your predicted output/).fill('x'); await page.getByTestId('check-skill').click() }
      else if (kind === 'code' || kind === 'fix') await page.getByTestId('check-skill').click()
      else if (kind === 'build') { await page.getByRole('group', { name: 'Available pieces' }).getByRole('button').first().click(); await page.getByRole('button', { name: 'Check My Skill' }).click() }
      else { for (const c of a.memory!.cells) await page.getByLabel(new RegExp(`^value of ${c.name.replace(/[*[\]().]/g, '\\$&')} `)).fill('0'); await page.getByRole('button', { name: 'Check My Skill' }).click() }
      await expect(page.getByTestId('inline-result')).toContainText(/Not yet/)
      await shot('2-wrong')
      if (s.w < 1024) await page.getByRole('tab', { name: 'Code' }).click() // the answer lives on the Code tab
      if (kind === 'build') await page.getByRole('button', { name: /^Remove / }).first().click() // clear the wrong piece first
      await solveCurrent(page)
      await shot('3-right')
    }
  }
})
