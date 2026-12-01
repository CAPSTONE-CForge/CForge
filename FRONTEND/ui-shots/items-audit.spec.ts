// Skill check item types (build, order, memory, arrow, repair, params, minitask): wrong and right, at 1366x768 and 820. Dark.
// Output: docs/ui/v2-fix/items/<type>-<wrong|right>-<width>.png and one measurement line per shot (is the feedback and its Next button in view?).
import { expect, test } from '../e2e/fixtures'
import type { Page } from '@playwright/test'
import { DIAG_ITEMS } from '../src/content/diagnostic'
import { EXTRA_DIAGNOSTIC } from '../src/content/quickchecks'
import { correctItemResponse, wrongItemResponse } from '../tests/support/replay'
import { registerNewStudent } from '../e2e/util'

test.use({ actionTimeout: 8000 })
const SIZES = [{ w: 1366, h: 768 }, { w: 820, h: 1180 }]
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const byPrompt = new Map([...DIAG_ITEMS, ...EXTRA_DIAGNOSTIC].map((i) => [i.prompt, i]))

async function answer(page: Page, it: (typeof DIAG_ITEMS)[number], right: boolean) {
  const r = right ? correctItemResponse(it as never) : wrongItemResponse(it as never)
  if (r.kind === 'build') {
    for (const t of r.tokens) await page.getByRole('group', { name: 'Available pieces' }).getByRole('button', { name: t, exact: true }).and(page.locator(':not([disabled])')).first().click()
    await page.getByRole('button', { name: 'Check', exact: true }).click()
  } else if (r.kind === 'order') {
    const steps = (it as { steps: string[] }).steps
    for (const i of r.order) await page.getByRole('group', { name: 'Remaining steps' }).getByRole('button', { name: steps[i], exact: true }).first().click()
    await page.getByRole('button', { name: 'Check order' }).click()
  } else if (r.kind === 'memory') {
    for (const [n, v] of Object.entries(r.cells)) await page.getByLabel(new RegExp(`^value of ${esc(n)} `)).fill(v)
    await page.getByRole('button', { name: 'Check memory' }).click()
  } else if (r.kind === 'arrow') {
    await page.getByRole('radio', { name: new RegExp(`^${esc(r.target)}\\b`) }).click()
    await page.getByRole('button', { name: 'Connect arrow' }).click()
  } else if (r.kind === 'repair') {
    await page.getByLabel(/^Line \d+ \(edit it\)/).fill(r.line)
    await page.getByRole('button', { name: 'Submit repair' }).click()
  } else if (r.kind === 'params') {
    const p = (it as { params?: { args: string[] } }).params ?? (it as unknown as { args: string[] })
    for (const [slot, arg] of Object.entries(r.assignments)) {
      const a = right ? arg : p.args[0]
      await page.getByRole('radiogroup', { name: 'Arguments' }).getByRole('radio', { name: a, exact: true }).click()
      await page.getByRole('button', { name: new RegExp(`^Parameter .* ${esc(slot)}\\b`) }).click()
    }
    await page.getByRole('button', { name: 'Check', exact: true }).click()
  } else if (r.kind === 'minitask') {
    if (right) { await page.locator('.cm-content').click(); await page.keyboard.press('Control+a'); await page.keyboard.insertText(r.code) }
    await page.getByRole('button', { name: 'Submit', exact: true }).click()
  }
}

test('skill check item types', async ({ page }) => {
  test.setTimeout(600_000)
  await registerNewStudent(page, 'Item Student')
  for (const s of SIZES) {
    if (process.env.UI_ONLY && +process.env.UI_ONLY !== s.w) continue
    await page.setViewportSize({ width: s.w, height: s.h })
    for (const right of [false, true]) {
      await page.goto('/#/diagnostic')
      await page.evaluate(() => document.documentElement.classList.add('dark'))
      const begin = page.getByRole('button', { name: 'Begin' })
      await begin.or(page.getByRole('button', { name: 'Retake skill check' })).or(page.locator('section[aria-label="Current item"] h2')).first().waitFor()
      if (await begin.isVisible()) await begin.click()
      const seen = new Set<string>()
      for (let n = 0; n < 80; n++) {
        const h2 = page.locator('section[aria-label="Current item"] h2')
        if (!(await h2.waitFor({ timeout: n === 0 ? 10_000 : 2_000 }).then(() => true, () => false))) break
        const it = byPrompt.get((await h2.innerText()).trim())
        if (!it) { console.log('NOITEM', JSON.stringify((await h2.innerText()).slice(0, 120))); break }
        console.log('I', n, it.id, it.type)
        if (seen.has(it.type)) { await page.getByRole('button', { name: /haven.t learned this yet/ }).click(); await page.waitForTimeout(150); continue }
        seen.add(it.type)
        console.log('A', it.id, it.type, right)
        await answer(page, it, right)
        const fb = page.getByText(/^(Correct|Not quite)/).first()
        await expect(fb).toBeVisible()
        await page.waitForTimeout(400)
        const m = await page.evaluate(() => {
          const next = [...document.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Next'))
          const r = next?.getBoundingClientRect()
          return { pageScroll: document.documentElement.scrollHeight - innerHeight, nextBottom: r ? Math.round(r.bottom) : null, vh: innerHeight }
        })
        console.log('M', it.type, right ? 'right' : 'wrong', s.w, JSON.stringify(m))
        await page.screenshot({ path: `docs/ui/v2-fix/items/${it.type}-${right ? 'right' : 'wrong'}-${s.w}.png` })
        await page.getByRole('button', { name: /^Next/ }).click()
      }
      // finish and retake so the next pass starts clean
      if (!right) {
        await page.getByRole('button', { name: /Finish now|See my starting points/ }).first().click({ timeout: 3000 }).catch(() => {})
        await page.goto('/#/diagnostic')
        await page.getByRole('button', { name: 'Retake skill check' }).click()
        await page.getByRole('button', { name: 'Continue' }).click()
      }
    }
    // reset for the next size
    await page.goto('/#/diagnostic')
    if (await page.getByRole('button', { name: 'Retake skill check' }).isVisible().catch(() => false)) { await page.getByRole('button', { name: 'Retake skill check' }).click(); await page.getByRole('button', { name: 'Continue' }).click() }
  }
})
