// Below 1024px the sticky playback bar is compact (about 90px); params/const says its compile error is expected. Dark. Output: docs/ui/v2-labs-fix/bar-compact-*.png
import { test } from '@playwright/test'
import { registerNewStudent } from '../e2e/util'
test('compact playback bar and the expected compile error', async ({ page }) => {
  await registerNewStudent(page, 'Lab Student')
  for (const [w, h] of [[820, 1180], [375, 740]]) {
    await page.setViewportSize({ width: w, height: h })
    await page.goto('/#/labs/functions/rec')
    await page.evaluate(() => document.documentElement.classList.add('dark'))
    await page.getByTestId('lab-playback').waitFor()
    await page.getByRole('button', { name: 'Next step' }).click()
    await page.evaluate(() => window.scrollTo(0, 700))
    await page.waitForTimeout(400)
    console.log('BAR', w, JSON.stringify(await page.evaluate(() => { const b = document.querySelector('[data-testid=lab-playback]')!.getBoundingClientRect(); return { top: Math.round(b.top), h: Math.round(b.height), overflowX: document.documentElement.scrollWidth - innerWidth } })))
    await page.screenshot({ path: `docs/ui/v2-labs-fix/bar-compact-${w}.png` })
    await page.getByRole('button', { name: 'More' }).click()
    await page.waitForTimeout(300)
    await page.screenshot({ path: `docs/ui/v2-labs-fix/bar-compact-more-${w}.png` })
    await page.keyboard.press('Escape')
  }
  await page.goto('/#/labs/params/const')
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await page.getByTestId('lab-expected-fail').waitFor()
  await page.screenshot({ path: 'docs/ui/v2-labs-fix/const-expected-fail-375.png' })
  console.log('CONST OK')
})
