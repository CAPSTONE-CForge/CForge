// Screenshots and measurements for docs/DESIGN_RULES.md: each page at 1440x900 and 390x844, dark and light, for a new
// student and one with data (scenario C), plus Sign in, Register and Verify email.
//   SHOTS_DIR=docs/ui/polish/<page>/before POLISH_PAGES=dashboard npx playwright test -c playwright.ui.config.ts polish-audit
// Output: <new|data|auth>-<page>-<width>-<theme>.png and measure.json (sideways scroll, targets under 44px, heading
// order, text under AA contrast, text under 12px, framed surfaces, primary buttons, gradients, console errors).
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, test, type Page } from '../e2e/fixtures'
import { fakeApi } from '../e2e/fakeApi'
import { registerNewStudent, seedScenario } from '../e2e/util'

const dir = process.env.SHOTS_DIR
const only = process.env.POLISH_PAGES?.split(',')
// POLISH_CSS: extra CSS laid over every page, to compare token values before choosing one (e.g. ':root{--applying:#0e7490}')
const extraCss = process.env.POLISH_CSS
// POLISH_SIZES: other sizes, e.g. 1280x800,375x812
const SIZES = (process.env.POLISH_SIZES?.split(',').map((x) => x.split('x').map(Number) as [number, number]) ?? [[1440, 900], [390, 844]]) as readonly (readonly [number, number])[]
const THEMES = ['dark', 'light'] as const
const PAGES = [
  { name: 'dashboard', route: '/#/' },
  { name: 'path', route: '/#/path' },
  { name: 'module', route: '/#/module/functions' },
  { name: 'integrated', route: '/#/integrated' },
  { name: 'labs-index', route: '/#/labs' },
  { name: 'settings', route: '/#/settings' },
  { name: 'diagnostic', route: '/#/diagnostic' },
  // already redone: checked for consistency only
  { name: 'activity', route: '/#/activity/1.1-E1' },
  { name: 'lab', route: '/#/labs/pointers/aim' },
  { name: 'analytics', route: '/#/analytics' },
].filter((p) => !only || only.includes(p.name))
const AUTH = ['landing', 'signin', 'register', 'verify'].filter((p) => !only || only.includes(p))

/** What the rules can measure on the page as it stands. */
function measure() {
  const shown = (e: Element) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden],[aria-hidden="true"]') }
  const rgb = (c: string) => (c.match(/[\d.]+/g) ?? ['0', '0', '0', '0']).map(Number)
  const lum = ([r, g, b]: number[]) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const bgOf = (e: Element | null): number[] => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length < 4 || c[3] > 0.9) return c.slice(0, 3) } return [255, 255, 255] }
  const label = (e: Element) => (e.getAttribute('aria-label') || (e as HTMLElement).innerText || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 50)
  const small = [...document.querySelectorAll('a[href], button, select, input:not([type=hidden]), summary, [role=tab], [role=switch]')]
    .filter((e) => shown(e) && !(e as HTMLButtonElement).disabled && !e.closest('.cm-editor'))
    .map((e) => { const r = e.getBoundingClientRect(); return `${label(e)} (${Math.round(r.width)}x${Math.round(r.height)})` })
    .filter((x) => { const [w, h] = x.slice(x.lastIndexOf('(') + 1, -1).split('x').map(Number); return w < 44 || h < 44 })
  // a small button's invisible 44px tap area (.btn-sm::after) reaching another control
  const controls = [...document.querySelectorAll('a[href], button, select, input:not([type=hidden]), textarea, summary, [role=tab]')].filter(shown)
  const overlaps = [...document.querySelectorAll('.btn-sm')].filter((b) => shown(b) && getComputedStyle(b, '::after').display !== 'none').flatMap((b) => {
    const r = b.getBoundingClientRect(), w = Math.max(r.width, 44), h = Math.max(r.height, 44)
    const x = r.left + r.width / 2 - w / 2, y = r.top + r.height / 2 - h / 2
    return controls.filter((o) => o !== b && !o.contains(b) && !b.contains(o)).filter((o) => {
      const q = o.getBoundingClientRect(), hit = (ax: number, ay: number, aw: number, ah: number) => ax < q.right && ax + aw > q.left && ay < q.bottom && ay + ah > q.top
      return hit(x, y, w, h) && !hit(r.left, r.top, r.width, r.height)
    }).map((o) => `${label(b)} reaches ${label(o)}`)
  })
  // Learning Path map: points along each connector line that fall inside a skill card (the lines must stay in the gutter)
  const nodes = [...document.querySelectorAll('[data-node]')].filter(shown).map((n) => n.getBoundingClientRect())
  const lineHits = [...document.querySelectorAll('svg path')].filter((pa) => (pa as SVGPathElement).getTotalLength && pa.closest('svg')?.parentElement?.querySelector('[data-node]')).flatMap((pa) => {
    const el = pa as SVGPathElement, m = el.getScreenCTM(), len = el.getTotalLength(), out: string[] = []
    if (!m) return out
    for (let t = 0; t <= len; t += 4) {
      const pt = el.getPointAtLength(t), x = m.a * pt.x + m.c * pt.y + m.e, y = m.b * pt.x + m.d * pt.y + m.f
      if (nodes.some((r) => x > r.left + 1 && x < r.right - 1 && y > r.top + 1 && y < r.bottom - 1)) out.push(`${Math.round(x)},${Math.round(y)}`)
    }
    return out
  })
  const heads = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(shown).map((h) => ({ l: +h.tagName[1], t: label(h) }))
  const skips = heads.flatMap((h, i) => (i && h.l > heads[i - 1].l + 1 ? [`h${heads[i - 1].l} -> h${h.l} "${h.t}"`] : []))
  const low: string[] = [], tiny: string[] = []
  for (const e of document.querySelectorAll('body *')) {
    if (!shown(e) || e.closest('svg,.cm-editor') || (e as HTMLButtonElement).disabled || e.closest('[disabled],[aria-disabled="true"]')) continue
    const text = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim()
    if (!text) continue
    const s = getComputedStyle(e), size = parseFloat(s.fontSize)
    const fg = rgb(s.color), bg = bgOf(e), a = fg[3] ?? 1
    const mix = fg.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a))
    const [x, y] = [lum(mix), lum(bg)], ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    const large = size >= 24 || (size >= 18.66 && +s.fontWeight >= 600)
    if (ratio < (large ? 3 : 4.5) && +s.opacity > 0.5) low.push(`"${text.slice(0, 30)}" ${ratio.toFixed(2)}`)
    if (size < 12) tiny.push(`"${text.slice(0, 30)}" ${size}px`)
  }
  const main = document.querySelector('main') ?? document.body
  return {
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    h1: heads.filter((h) => h.l === 1).length, headings: heads.map((h) => `h${h.l} ${h.t}`), skips,
    small: [...new Set(small)], lineHits: lineHits.length, tapOverlaps: [...new Set(overlaps)],
    // a point 4px above a short small button still lands on it (the invisible tap layer works); each is scrolled into view first
    tapMisses: [...document.querySelectorAll('.btn-sm')].filter((b) => shown(b) && b.getBoundingClientRect().height < 44 && getComputedStyle(b, '::after').display !== 'none').filter((b) => { b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top - 4); return !(hit && b.contains(hit)) }).map(label), lowContrast: [...new Set(low)], under12px: [...new Set(tiny)],
    panels: main.querySelectorAll('.cf-panel').length,
    primaryButtons: [...main.querySelectorAll('.btn-primary')].filter(shown).map(label),
    gradients: [...main.querySelectorAll('*')].filter((e) => getComputedStyle(e).backgroundImage.includes('gradient')).length,
    innerScroll: [...main.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2 && !e.closest('.cm-editor') }).map(label),
  }
}

async function setTheme(page: Page, theme: 'dark' | 'light') {
  const t = page.getByRole('button', { name: 'Toggle dark mode' })
  if (await t.count()) { if ((await t.getAttribute('aria-pressed')) !== String(theme === 'dark')) await t.click() }
  else await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), theme)
}

async function shoot(page: Page, file: string, out: Record<string, unknown>) {
  if (extraCss) await page.addStyleTag({ content: extraCss })
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${dir}/${file}.png`, fullPage: true, animations: 'disabled' })
  out[file] = await page.evaluate(measure)
}

for (const state of ['new', 'data'] as const) {
  test(`polish audit: ${state} student`, async ({ page }) => {
    test.skip(!dir || !PAGES.length, 'set SHOTS_DIR (and POLISH_PAGES) to take the screenshots')
    test.setTimeout(900_000)
    const errors: string[] = []
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push(String(e)))
    mkdirSync(dir!, { recursive: true })
    await registerNewStudent(page, state === 'new' ? 'Ana Student' : 'Ben Student')
    if (state === 'data') await (process.env.POLISH_SCENARIO ? seedScenario(page, process.env.POLISH_SCENARIO as 'A' | 'B' | 'C' | 'D' | 'E', /#\//) : seedScenario(page, 'C')) // POLISH_SCENARIO: another scenario's data
    const out: Record<string, unknown> = {}
    for (const pg of PAGES) for (const theme of THEMES) for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto(pg.route)
      await expect(page.locator('main h1').first()).toBeVisible()
      await setTheme(page, theme)
      await shoot(page, `${state}-${pg.name}-${w}-${theme}`, out)
    }
    out.consoleErrors = errors
    writeFileSync(`${dir}/measure-${state}.json`, JSON.stringify(out, null, 1))
  })
}

test('polish audit: front page, sign in, register and verify email', async ({ browser }) => {
  test.skip(!dir || !AUTH.length, 'set SHOTS_DIR (and POLISH_PAGES) to take the screenshots')
  test.setTimeout(300_000)
  mkdirSync(dir!, { recursive: true })
  const out: Record<string, unknown> = {}
  const API = 'http://localhost:5182' // the API-mode server in playwright.ui.config.ts, answered by e2e/fakeApi.ts
  for (const [w, h] of SIZES) for (const theme of THEMES) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, baseURL: API })
    await fakeApi(context, API, { sessionOnVerify: true })
    const page = await context.newPage()
    if (AUTH.includes('landing')) {
      await page.goto('/')
      await expect(page.getByRole('heading', { name: 'What CForge does' })).toBeVisible()
      await setTheme(page, theme)
      await shoot(page, `auth-landing-${w}-${theme}`, out)
    }
    await page.goto('/#/login')
    for (const [name, tab] of [['signin', 'Sign in'], ['register', 'Create account']] as const) {
      if (!AUTH.includes(name)) continue
      await page.getByRole('tab', { name: tab }).click()
      await setTheme(page, theme)
      await shoot(page, `auth-${name}-${w}-${theme}`, out)
    }
    if (AUTH.includes('verify')) {
      await page.getByRole('tab', { name: 'Create account' }).click()
      await page.getByLabel('Name').fill('Vera Student')
      await page.getByLabel('Email').fill(`vera${Date.now()}@example.com`)
      await page.getByLabel('Password', { exact: true }).fill('password123')
      await page.getByLabel('Confirm password').fill('password123')
      await page.getByRole('button', { name: 'Create my account' }).click()
      await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
      await setTheme(page, theme)
      await shoot(page, `auth-verify-${w}-${theme}`, out)
    }
    await context.close()
  }
  writeFileSync(`${dir}/measure-auth.json`, JSON.stringify(out, null, 1))
})
