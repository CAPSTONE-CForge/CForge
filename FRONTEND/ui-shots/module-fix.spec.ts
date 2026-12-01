// Module page after the polish: dark, 1920x1080, 1366x768, 820. Output: docs/ui/v2-fix/modules/<student>-<module>-<width>.png
import { test } from '../e2e/fixtures'
import { seedScenario, registerNewStudent } from '../e2e/util'

const SIZES = [{ w: 1920, h: 1080 }, { w: 1366, h: 768 }, { w: 820, h: 1180 }]

test('modules', async ({ page }) => {
  test.setTimeout(180_000)
  const shoot = async (who: string, mod: string) => {
    for (const s of SIZES) {
      await page.setViewportSize({ width: s.w, height: s.h })
      await page.goto(`/#/module/${mod}`)
      await page.evaluate(() => document.documentElement.classList.add('dark'))
      await page.waitForTimeout(400)
      await page.screenshot({ path: `docs/ui/v2-fix/modules/${who}-${mod}-${s.w}.png`, fullPage: true })
    }
  }
  await registerNewStudent(page, 'Module Student')
  await shoot('new', 'functions')
  await page.setViewportSize({ width: 1366, height: 768 })
  await seedScenario(page, 'E', /#\/activity\/2\.7-M1$/)
  await shoot('demoE', 'functions')
  await shoot('demoE', 'params')
})
