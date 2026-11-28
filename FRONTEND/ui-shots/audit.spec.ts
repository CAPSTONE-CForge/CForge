// Measured UX checks per page: horizontal overflow at 375px, hit targets, unlabelled controls, tiny text.
import { test } from '@playwright/test'
import { launchDemo, registerNewStudent } from '../e2e/util'

const ROUTES = ['/#/activity/2.2-M1', '/#/', '/#/path', '/#/so/2.2', '/#/module/params', '/#/labs', '/#/labs/pointers/aim', '/#/analytics', '/#/settings', '/#/integrated']

test('measured audit', async ({ page }) => {
  await registerNewStudent(page, 'Audit Student')
  await launchDemo(page, 'C')
  for (const w of [375, 1280]) {
    await page.setViewportSize({ width: w, height: 800 })
    for (const r of ROUTES) {
      await page.goto(r)
      await page.waitForTimeout(500)
      const res = await page.evaluate(() => {
        const vis = (e: Element) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 0 && b.height > 0 && s.visibility !== 'hidden' }
        const small = [...document.querySelectorAll('button, a[href], [role=tab], select, input:not([type=range]), textarea')].filter(vis).filter((e) => { const b = e.getBoundingClientRect(); return b.height < 32 || b.width < 32 }).map((e) => (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 30))
        const unlabelled = [...document.querySelectorAll('input, select, textarea')].filter(vis).filter((e) => !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || (e as HTMLInputElement).labels?.length)).map((e) => e.tagName + ':' + (e.getAttribute('type') ?? ''))
        const tiny = [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && (e.textContent ?? '').trim().length > 2 && vis(e) && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => (e.textContent ?? '').trim().slice(0, 25))
        return { over: document.documentElement.scrollWidth - window.innerWidth, small: small.slice(0, 6), unlabelled: unlabelled.slice(0, 5), tiny: tiny.slice(0, 5) }
      })
      console.log(w, r.padEnd(24), JSON.stringify(res))
    }
  }
})
