// Lab layout: one experiment per lab, before (opened, auto-run, paused) and after the student runs and steps to the end. Dark.
// Output: docs/ui/v2-labs-fix/<experiment>-<before|after>-<width>.png, and a measurement per shot.
import { test } from '@playwright/test'
import { registerNewStudent } from '../e2e/util'

const SIZES = [{ w: 1920, h: 1080 }, { w: 1366, h: 768 }, { w: 820, h: 1180 }]
const EXPS = ['pointers/heap', 'functions/rec', 'params/copy']

test('lab layout', async ({ page }) => {
  test.setTimeout(240_000)
  await registerNewStudent(page, 'Lab Student')
  for (const s of SIZES) {
    await page.setViewportSize({ width: s.w, height: s.h })
    for (const e of EXPS) {
      await page.goto(`/#/labs/${e}`)
      await page.evaluate(() => document.documentElement.classList.add('dark'))
      await page.getByRole('button', { name: 'Run experiment' }).waitFor()
      await page.waitForTimeout(500)
      const measure = () => page.evaluate(() => {
        const r = (sel: string) => { const x = document.querySelector(sel)?.getBoundingClientRect(); return x ? [Math.round(x.top), Math.round(x.bottom)] : null }
        return { pageScroll: document.documentElement.scrollHeight - innerHeight, vh: innerHeight, code: r('section[aria-label="Code"]'), exec: r('section[aria-label="Execution and memory"]') }
      })
      const name = e.replace('/', '-')
      console.log('M', name, 'before', s.w, JSON.stringify(await measure()))
      await page.screenshot({ path: `docs/ui/v2-labs-fix/${name}-before-${s.w}.png` })
      await page.getByRole('button', { name: 'Run experiment' }).click()
      await page.getByRole('button', { name: 'Last step' }).click()
      await page.waitForTimeout(500)
      console.log('M', name, 'after', s.w, JSON.stringify(await measure()))
      await page.screenshot({ path: `docs/ui/v2-labs-fix/${name}-after-${s.w}.png` })
    }
  }
})
