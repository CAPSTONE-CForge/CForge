// Laboratories after the layout fix: dark, 1920x1080, 1366x768, 820, after a run. Output: docs/ui/v2-fix/labs/<experiment>-<width>.png
import { test } from '@playwright/test'
import { registerNewStudent } from '../e2e/util'

const SIZES = [{ w: 1920, h: 1080 }, { w: 1366, h: 768 }, { w: 820, h: 1180 }]
const EXPS = ['pointers/aim', 'pointers/heap', 'functions/rec', 'params/copy']

test('labs', async ({ page }) => {
  test.setTimeout(180_000)
  await registerNewStudent(page, 'Lab Student')
  for (const s of SIZES) {
    await page.setViewportSize({ width: s.w, height: s.h })
    for (const e of EXPS) {
      await page.goto(`/#/labs/${e}`)
      await page.evaluate(() => document.documentElement.classList.add('dark'))
      await page.getByRole('button', { name: /Run experiment/ }).click()
      await page.getByRole('button', { name: 'Play', exact: true }).hover()
      await page.waitForTimeout(700)
      await page.screenshot({ path: `docs/ui/v2-fix/labs/${e.replace('/', '-')}-${s.w}.png`, fullPage: true })
      const m = await page.evaluate(() => ({ overflowX: document.documentElement.scrollWidth - innerWidth, scrollers: [...document.querySelectorAll('*')].filter((x) => /(auto|scroll)/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight + 4 && x.getBoundingClientRect().width > 0).map((x) => x.className.toString().split(' ')[0]) }))
      console.log('M', e, s.w, JSON.stringify(m))
    }
  }
})
