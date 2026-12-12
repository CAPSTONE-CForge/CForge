import { mkdirSync } from 'node:fs'
import { test, expect, type Page } from './fixtures'
import { registerNewStudent } from './util'
import { OBJECTIVES } from '../src/content/objectives'
import type { ModuleId } from '../src/services/api/types'

const firstOf = (m: ModuleId) => OBJECTIVES.find((o) => o.module === m)!.id
const overview = (page: Page) => page.getByTestId('overview')
const toggle = (page: Page) => overview(page).getByRole('button', { name: /^Overview/ })

test('each module page opens with its overview above the objectives', async ({ page }) => {
  await registerNewStudent(page)
  for (const [m, idea] of [['functions', 'A call jumps into the function'], ['pointers', 'means “the address of x”'], ['params', 'Pass by value: the parameter is a copy']] as const) {
    await page.goto(`/#/module/${m}`)
    await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
    for (const h of ['What it is', 'Why it matters', 'Key ideas', 'Sample program', 'Watch it run', 'Common mistakes', 'Key terms']) await expect(overview(page).getByRole('heading', { name: h, exact: true })).toBeVisible()
    await expect(overview(page)).toContainText(idea)
    await expect(overview(page).getByRole('region', { name: 'Sample program, main.c' }).locator('.cm-content')).toHaveAttribute('contenteditable', 'false')
    // the overview sits above the objectives, which are always there
    const box = await overview(page).boundingBox()
    const list = await page.getByRole('heading', { name: /Available now/ }).boundingBox()
    expect(box!.y).toBeLessThan(list!.y)
  }
})

test('closing the overview is remembered for this student; the objectives stay', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/module/functions')
  await toggle(page).focus()
  await page.keyboard.press('Enter')
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(overview(page).getByRole('heading', { name: 'What it is' })).toBeHidden()
  await page.reload()
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('heading', { name: /Available now/ })).toBeVisible()
  // another module keeps its own choice
  await page.goto('/#/module/pointers')
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  // a "Read the overview" link opens it for that visit without changing the saved choice
  await page.goto(`/#/so/${firstOf('functions')}`)
  await page.getByTestId('read-overview').click()
  await expect(page).toHaveURL(/#\/module\/functions\?overview$/)
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(overview(page)).toBeInViewport()
  await page.goto('/#/module/functions')
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'false')
})

test('Watch it run steps the sample through the memory view, read-only', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/module/params')
  await overview(page).getByRole('button', { name: 'Step through the sample' }).click()
  // once stepping starts the button goes away and focus moves to Next step
  await expect(overview(page).getByRole('button', { name: 'Step through the sample' })).toHaveCount(0)
  await expect(overview(page).getByRole('button', { name: 'Next step' }).first()).toBeFocused()
  const count = overview(page).getByTestId('step-count')
  await expect(count).toHaveText('Step 1 of 11')
  await expect(overview(page).getByTestId('overview-line')).toHaveText('Line 15')
  const said = overview(page).getByTestId('step-explanation')
  await overview(page).getByRole('button', { name: 'Next step' }).first().click()
  await expect(count).toHaveText('Step 2 of 11')
  await expect(said).toContainText('a now holds 5')
  await page.keyboard.press('ArrowRight')
  await expect(count).toHaveText('Step 3 of 11')
  await expect(overview(page).getByTestId('active-frame')).toContainText('addOneCopy')
  await overview(page).getByRole('button', { name: 'Last step' }).first().click()
  await expect(overview(page).getByTestId('overview-console')).toHaveText('5 6')
  // the step text is announced
  await expect(overview(page).locator('[aria-live=polite]').first()).toBeAttached()
})

test('Start practice goes to the first open objective; a locked module says what it needs', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/module/functions')
  await overview(page).getByRole('link', { name: 'Start practice' }).click()
  await expect(page).toHaveURL(new RegExp(`#/so/${firstOf('functions').replace('.', '\\.')}$`))
  await page.goto('/#/module/pointers')
  // a new student has nothing open in Stage 2 yet
  const start = overview(page).getByTestId('overview-start')
  await expect(start).toHaveText('See what this module needs')
  await start.click()
  await expect(page).toHaveURL(new RegExp(`#/so/${firstOf('pointers').replace('.', '\\.')}$`))
})

test('the Learning Path links each stage to its overview', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/path')
  await page.locator('[data-testid=read-overview-pointers]:visible').click()
  await expect(page).toHaveURL(/#\/module\/pointers\?overview$/)
  await expect(toggle(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(overview(page)).toBeInViewport()
  // the list view (phone width) has the same link
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/#/path')
  await page.locator('[data-testid=read-overview-params]:visible').click()
  await expect(page).toHaveURL(/#\/module\/params\?overview$/)
})

test('phone width: no sideways scroll, 44px targets, dark and light; screenshots with SHOTS=1', async ({ page }) => {
  test.setTimeout(180_000) // 12 page loads (3 topics x 2 widths x 2 themes)
  await registerNewStudent(page)
  const dir = 'docs/ui/overview'
  if (process.env.SHOTS) mkdirSync(dir, { recursive: true })
  for (const theme of ['light', 'dark'] as const) {
    const dark = page.getByRole('button', { name: 'Toggle dark mode' })
    if ((await dark.getAttribute('aria-pressed')) !== String(theme === 'dark')) await dark.click()
    await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /^(?!.*dark)/)
    for (const m of ['functions', 'pointers', 'params'] as const) {
      for (const [w, h] of [[1440, 900], [375, 812]] as const) {
        await page.setViewportSize({ width: w, height: h })
        await page.goto(`/#/module/${m}`)
        await page.reload()
        await overview(page).getByRole('button', { name: 'Step through the sample' }).click()
        for (let i = 0; i < 3; i++) await overview(page).getByRole('button', { name: 'Next step' }).first().click()
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow, `${m} ${w}px ${theme}: sideways scroll`).toBeLessThanOrEqual(0)
        for (const t of [toggle(page), overview(page).getByTestId('overview-start')]) expect((await t.boundingBox())!.height).toBeGreaterThanOrEqual(44)
        // the code never scrolls sideways (long comments wrap); the dark editor fills the code card; on desktop the two cards share their edges
        const layout = await page.evaluate(() => {
          const sc = document.querySelector('[data-testid=overview] .cm-scroller')!
          const [a, b] = ['overview-sample', 'overview-run'].map((id) => document.getElementById(id)!.closest('section')!.getBoundingClientRect())
          const code = document.querySelector('[data-testid=overview-code]')!.getBoundingClientRect()
          const card = (id: string) => document.getElementById(id)!.closest('section')!.getBoundingClientRect()
          const rows = [['overview-what', 'overview-ideas'], ['overview-mistakes', 'overview-terms'], ['overview-sample', 'overview-run']].map(([l, r]) => [card(l), card(r)])
          return { sideways: sc.scrollWidth - sc.clientWidth, edges: rows.map(([l, r]) => Math.round(Math.abs(l.top - r.top) + Math.abs(l.bottom - r.bottom))), lefts: [...new Set(rows.map(([l]) => Math.round(l.left)))].length, rights: [...new Set(rows.map(([, r]) => Math.round(r.right)))].length, under: a.bottom - code.bottom }
        })
        expect(layout.sideways, `${m} ${w}px: code scrolls sideways`).toBeLessThanOrEqual(0)
        expect(layout.under, `${m} ${w}px: the dark editor fills the code card`).toBeLessThanOrEqual(2)
        // every row: both cards share their top and bottom edges, and the rows share their outer edges
        if (w === 1440) expect([layout.edges, layout.lefts, layout.rights], `${m}: card edges`).toEqual([[0, 0, 0], 1, 1])
        // no Voice button or speed on the overview
        await expect(overview(page).getByRole('button', { name: 'Voiceover' })).toHaveCount(0)
        await expect(overview(page).getByRole('combobox', { name: 'Playback speed' })).toHaveCount(0)
        // the five stepping buttons and Show why and how are 44px targets
        for (const name of ['First step', 'Previous step', 'Play', 'Next step', 'Last step', 'Replay', 'Show why and how']) {
          const box = (await overview(page).getByRole('button', { name, exact: true }).first().boundingBox())!
          expect(box.height, `${m} ${w}px: ${name}`).toBeGreaterThanOrEqual(44)
        }
        if (w === 1440) {
          // the code scrolls with the page: it does not follow the run panel
          const code = overview(page).getByTestId('overview-code')
          await code.scrollIntoViewIfNeeded()
          const before = (await code.boundingBox())!.y
          await page.mouse.wheel(0, 300)
          await expect.poll(async () => Math.round(before - (await code.boundingBox())!.y)).toBe(300)
        }
        if (process.env.SHOTS) {
          await page.waitForTimeout(400)
          await overview(page).screenshot({ path: `${dir}/${m}-${w}-${theme}.png`, animations: 'disabled', style: 'body > div header.sticky { visibility: hidden }' })
        }
      }
    }
  }
})

// Module samples play silently at a fixed interval and expose only output produced so far.
test('all module overviews use fast silent playback and step-specific output', async ({ page }) => {
  await registerNewStudent(page)
  for (const [module, expected] of [['functions', '8'], ['pointers', '9'], ['params', '5 6']] as const) {
    await page.goto(`/#/module/${module}`)
    const panel = overview(page)
    await panel.getByRole('button', { name: 'Step through the sample' }).click()
    const count = panel.getByTestId('step-count')
    const output = panel.getByTestId('overview-console')
    await expect(count).toHaveText(/^Step 1 of/)
    await expect(output).toHaveText('(nothing printed yet)')
    const toolbar = panel.getByTestId('overview-playback')
    await expect(toolbar.getByRole('slider', { name: 'Execution step' })).toHaveAttribute('aria-valuetext', /^Step 1 of \d+, line \d+$/)
    const order = await panel.evaluate((el) => {
      const controls = el.querySelector('[data-testid="overview-playback"]')!
      const console = el.querySelector('[data-testid="execution-console-panel"]')!
      const memory = el.querySelector('[data-testid="function-transition"]')!
      return !!(controls.compareDocumentPosition(console) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        !!(console.compareDocumentPosition(memory) & Node.DOCUMENT_POSITION_FOLLOWING)
    })
    expect(order).toBe(true)
    await expect(panel.getByRole('button', { name: 'Voiceover' })).toHaveCount(0)
    await expect(panel.getByRole('combobox', { name: 'Playback speed' })).toHaveCount(0)
    await panel.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(count).not.toHaveText(/^Step 1 of/, { timeout: 3000 })
    await panel.getByRole('button', { name: 'Pause', exact: true }).click()
    const paused = await count.textContent()
    await page.waitForTimeout(1100)
    await expect(count).toHaveText(paused!)
    await panel.getByRole('button', { name: 'Last step', exact: true }).click()
    await expect(output).toHaveText(expected)
    await panel.getByRole('button', { name: 'First step', exact: true }).click()
    await expect(output).toHaveText('(nothing printed yet)')
    await expect(panel.getByTestId('voice-failed')).toHaveCount(0)
  }
})

// FR-VIS-01/03: control flow and return values must follow the real frames of the sample.
test('function call, parameters and return are shown from execution snapshots', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/module/functions')
  const panel = overview(page)
  await panel.getByRole('button', { name: 'Step through the sample' }).click()
  const event = panel.getByTestId('function-event')
  const count = panel.getByTestId('step-count')
  await expect(event).toHaveText('Program entry')
  const total = Number((await count.textContent())!.split(' of ')[1])
  let called = false
  let returned = false
  let resumed = false
  for (let i = 1; i < total; i++) {
    await panel.getByRole('button', { name: 'Next step', exact: true }).click()
    await expect(count).toHaveText('Step ' + (i + 1) + ' of ' + total)
    const kind = await event.textContent()
    if (kind === 'Function call') {
      called = true
      await expect(panel.getByTestId('frame-call-link')).toContainText('main() calls twice()')
      await expect(panel.getByTestId('active-frame')).toContainText('twice()')
      await expect(panel.getByTestId('active-frame')).toContainText('param')
      await expect(panel.getByTestId('active-frame').locator('[data-addr]', { hasText: /^4/ }).first()).toBeVisible()
      await expect(panel.getByTestId('overview-console')).toHaveText('(nothing printed yet)')
    }
    if (kind === 'Return' && await panel.getByTestId('active-frame').textContent().then((s) => s?.includes('twice()'))) {
      returned = true
      await expect(panel.getByTestId('function-return-value')).toHaveText('8')
    }
    if (kind === 'Control resumes') {
      resumed = true
      await expect(panel.getByTestId('active-frame')).toContainText('main()')
      await expect(panel.getByTestId('frame-call-link')).toHaveCount(0)
    }
  }
  expect({ called, returned, resumed }).toEqual({ called: true, returned: true, resumed: true })
  await expect(event).toHaveText('Program finished')
  await expect(panel.getByTestId('overview-console')).toHaveText('8')
  await panel.getByRole('button', { name: 'First step', exact: true }).click()
  await expect(event).toHaveText('Program entry')
  await expect(panel.getByTestId('frame-call-link')).toHaveCount(0)
})
