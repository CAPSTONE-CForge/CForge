// Lab layout, all 15 experiments: no inner scrollbars, and the playback bar stays under the top bar while the page scrolls.
// Screenshots for one experiment per lab (top of page, then scrolled down): docs/ui/v2-labs-fix/<experiment>-<top|scrolled>-<width>.png. Dark.
import { test } from '../e2e/fixtures'
import { LABS } from '../src/content/labs'
import { registerNewStudent } from '../e2e/util'

const SIZES = [{ w: 1920, h: 1080 }, { w: 1366, h: 768 }, { w: 820, h: 1180 }]
const SHOT = new Set(['pointers/heap', 'functions/rec', 'params/copy'])
const ALL = Object.entries(LABS).flatMap(([m, l]) => l.experiments.map((e) => `${m}/${e.id}`))

test('lab layout', async ({ page }) => {
  test.setTimeout(420_000)
  await registerNewStudent(page, 'Lab Student')
  for (const s of SIZES) {
    await page.setViewportSize({ width: s.w, height: s.h })
    for (const e of ALL) {
      await page.goto(`/#/labs/${e}`)
      await page.evaluate(() => document.documentElement.classList.add('dark'))
      await page.locator('section[aria-label="Execution and memory"]').waitFor()
      await page.waitForTimeout(300)
      const hasBar = await page.getByTestId('lab-playback').count() > 0 // params/const opens on a compile error, which has no run to step
      await page.waitForTimeout(250)
      const name = e.replace('/', '-')
      if (SHOT.has(e)) await page.screenshot({ path: `docs/ui/v2-labs-fix/${name}-top-${s.w}.png` })
      if (hasBar) { // below 1024px the compact bar keeps Last step under More
        const last = page.getByRole('button', { name: 'Last step' })
        if (!(await last.isVisible())) await page.getByRole('button', { name: 'More' }).click()
        await last.click()
        await page.keyboard.press('Escape')
      }
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await page.waitForTimeout(350)
      const m = await page.evaluate(() => {
        const inner = [...document.querySelectorAll('main *')].filter((x) => /(auto|scroll)/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight + 2 && x.getBoundingClientRect().width > 0).map((x) => (x.getAttribute('aria-label') || x.className.toString().split(' ')[0]).slice(0, 22))
        const bar = document.querySelector('[data-testid=lab-playback]')?.getBoundingClientRect() ?? new DOMRect()
        return { overflowX: document.documentElement.scrollWidth - innerWidth, pageH: document.documentElement.scrollHeight, barTop: Math.round(bar.top), barH: Math.round(bar.height), inner }
      })
      console.log('M', e, s.w, JSON.stringify(m))
      if (SHOT.has(e)) await page.screenshot({ path: `docs/ui/v2-labs-fix/${name}-scrolled-${s.w}.png` })
    }
  }
})
