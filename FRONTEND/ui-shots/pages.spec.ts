// Screenshots of every page for docs/ui/<before|after>/. Run: UI_LABEL=before npm run ui:shots -- pages
// A demo student (Scenario C) gives every page real data. Output: <page>-<light|dark>-<width>.png
import { test, type Page } from '../e2e/fixtures'
import { seedScenario, registerNewStudent } from '../e2e/util'

const label = process.env.UI_LABEL ?? 'after'
const only = process.env.UI_PAGES?.split(',')

type Setup = (p: Page) => Promise<void>
const PAGES: { name: string; route: string; setup?: Setup; full?: boolean }[] = [
  { name: 'workspace', route: '/#/activity/2.2-M1', full: false, setup: async (p) => {
    await p.getByRole('button', { name: 'Visualize', exact: true }).click()
    // narrow screens may show the visualizer without a Next step button: step only where it appears
    const next = p.getByRole('button', { name: 'Next step' }).first()
    if (await next.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) for (let i = 0; i < 4; i++) await next.click()
  } },
  { name: 'dashboard', route: '/#/' },
  { name: 'path', route: '/#/path' },
  { name: 'objective', route: '/#/so/2.2' },
  { name: 'module', route: '/#/module/params' },
  { name: 'functions', route: '/#/module/functions' },
  { name: 'integrated', route: '/#/integrated' },
  { name: 'diagnostic', route: '/#/diagnostic' },
  { name: 'quickcheck', route: '/#/check' },
  { name: 'labs-index', route: '/#/labs' },
  { name: 'labs', route: '/#/labs/pointers/aim', setup: async (p) => { await p.getByRole('button', { name: /Run experiment/ }).click() } },
  { name: 'analytics', route: '/#/analytics' },
  { name: 'settings', route: '/#/settings' },
]
// UI_SHOTS='light:1366,dark:820' overrides the default set; UI_STUDENT=new skips the demo history
const SHOTS = (process.env.UI_SHOTS ?? 'light:1280,dark:1280,light:375').split(',').map((x) => { const [mode, w] = x.split(':'); return { mode, w: +w, h: +w < 600 ? 812 : 900 } })

test('page screenshots', async ({ page }) => {
  await registerNewStudent(page, 'Screenshot Student')
  if (process.env.UI_STUDENT !== 'new') await seedScenario(page, 'C')
  for (const pg of PAGES.filter((x) => !only || only.includes(x.name))) {
    for (const s of SHOTS) {
      await page.setViewportSize({ width: s.w, height: s.h })
      await page.goto(pg.route)
      await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), s.mode)
      await page.waitForTimeout(400)
      await pg.setup?.(page)
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(250)
      await page.screenshot({ path: `docs/ui/${label}/${process.env.UI_STUDENT === 'new' ? 'new-' : ''}${pg.name}-${s.mode}-${s.w}.png`, fullPage: pg.full ?? true })
    }
  }
})
