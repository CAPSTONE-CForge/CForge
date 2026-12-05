// On desktop the activity page fills the window: the columns end together, one page padding above the bottom, no page scroll.
import { expect, test, type Page } from './fixtures'
import { registerNewStudent } from './util'

async function fits(page: Page, label: string) {
  await page.waitForTimeout(300)
  const m = await page.evaluate(() => {
    const grid = document.querySelector('nav[aria-label="Activity tools"]')!.parentElement!
    const cols = [...grid.children].filter((e) => ['ASIDE', 'SECTION', 'NAV'].includes(e.tagName) && e.getBoundingClientRect().width > 0)
    const box = grid.getBoundingClientRect()
    const code = document.querySelector('section[aria-label=Code]')!
    const last = [...code.children].filter((e) => e.getBoundingClientRect().height > 0).at(-1)!.getBoundingClientRect()
    return {
      bottoms: cols.map((e) => Math.round(e.getBoundingClientRect().bottom)),
      bottomGap: Math.round(innerHeight - box.bottom),
      sideGap: Math.round(document.documentElement.clientWidth - box.right),
      scroll: Math.max(document.documentElement.scrollHeight - innerHeight, document.getElementById('main')!.scrollHeight - document.getElementById('main')!.clientHeight),
      clipped: Math.round(last.bottom - code.getBoundingClientRect().bottom),
    }
  })
  expect(new Set(m.bottoms).size, `${label} ${JSON.stringify(m)}`).toBe(1)
  expect(m.bottomGap, `${label} ${JSON.stringify(m)}`).toBe(24)
  expect(m.scroll, `${label} ${JSON.stringify(m)}`).toBeLessThanOrEqual(0)
  expect(m.clipped, `${label} ${JSON.stringify(m)}`).toBeLessThanOrEqual(0)
}

for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 720]]) {
  test(`activity page fills ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await registerNewStudent(page, 'Height Student')
    const shots = process.env.SHOTS
    const shot = async (name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}-${width}x${height}.png` }) }

    await page.goto('/#/activity/1.1-M2')
    await expect(page.getByRole('button', { name: 'Visualize', exact: true })).toBeVisible()
    await fits(page, 'building, sidebar collapsed')
    await shot('building')
    await page.getByRole('button', { name: /expand/i }).first().click()
    await fits(page, 'building, sidebar expanded')
    await page.getByRole('button', { name: /collapse/i }).first().click()
    await page.locator('.cm-content').first().fill('#include <stdio.h>\nint main(void) {\n    int x = 4;\n    printf("%d", x);\n    return 0;\n}')
    await page.getByRole('button', { name: 'Visualize', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Back to building' })).toBeVisible()
    await fits(page, 'step view')
    await shot('step')

    // a trace activity has the prediction box and its marks under the editor
    await page.goto('/#/activity/1.1-E1')
    await page.getByLabel(/Your predicted output/).fill('1\n2\n3\n4')
    await fits(page, 'trace')
    await page.getByTestId('answer-footer').getByRole('button').first().click()
    await page.waitForTimeout(600)
    await fits(page, 'trace, checked')
    await shot('trace-checked')
  })
}

test('an experiment page: picker, matching card bottoms and no page scroll', async ({ page }) => {
  await registerNewStudent(page, 'Lab Height Student')
  for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 720]]) {
    await page.setViewportSize({ width, height })
    await page.goto('/#/labs/functions/proto')
    await page.reload()
    await expect(page.getByTestId('lab-picker')).toHaveText(/Experiment 1 of 7/)
    // one left edge, matching card headers, 44px controls that share a bottom edge
    const a = await page.evaluate(() => {
      const box = (e: Element) => e.getBoundingClientRect()
      const q = (sel: string) => [...document.querySelectorAll(sel)]
      const controls = q('section[aria-label=Setup] :is(select, input[type=number], button.btn-primary)').map(box)
      return {
        left: [...q('nav[aria-label=Breadcrumb]'), ...q('h1'), ...q('section[aria-label=Setup]'), ...q('section[aria-label=Code]')].map((e) => Math.round(box(e).left)),
        right: [...q('[role=group][aria-label=Experiment]'), ...q('section[aria-label=Setup]'), ...q('section[aria-label="Execution and memory"]')].map((e) => Math.round(box(e).right)),
        heads: q('section[aria-label=Code] > div:first-child, section[aria-label="Execution and memory"] > div:first-child').map((e) => `${box(e).top}:${box(e).height}`),
        bottoms: controls.map((r) => Math.round(r.bottom)),
        heights: controls.map((r) => Math.round(r.height)),
      }
    })
    for (const k of ['left', 'right', 'heads', 'bottoms'] as const) expect(new Set<unknown>(a[k]).size, `${k} ${JSON.stringify(a)}`).toBe(1)
    expect(new Set(a.heights), JSON.stringify(a)).toEqual(new Set([44]))
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lab-empty-${width}x${height}.png` })
    const gap = await page.evaluate(() => {
      const card = document.querySelector('section[aria-label=Code]')!.getBoundingClientRect()
      const ed = document.querySelector('section[aria-label=Code] .cm-editor')!.getBoundingClientRect()
      return [ed.left - card.left, card.right - ed.right, card.bottom - ed.bottom].map(Math.round)
    })
    for (const g of gap) expect(g, `editor fills the card: ${gap}`).toBeLessThanOrEqual(1)
    await page.setViewportSize({ width: 375, height: 800 })
    const run = await page.getByRole('button', { name: 'Run experiment' }).boundingBox()
    const setup = await page.locator('section[aria-label=Setup]').boundingBox()
    expect(run!.width, 'Run is full width on a phone').toBeGreaterThan(setup!.width - 52)
    const over = await page.evaluate(() => [...document.querySelectorAll('section[aria-label=Setup] select, section[aria-label=Setup] button')].some((e) => e.getBoundingClientRect().right > document.querySelector('section[aria-label=Setup]')!.getBoundingClientRect().right))
    expect(over, 'a setup control spills past its card on a phone').toBe(false)
    await page.setViewportSize({ width, height })
    await page.getByRole('button', { name: 'Run experiment' }).click()
    const m = await page.evaluate(() => {
      const bottom = (n: string) => Math.round(document.querySelector(`section[aria-label="${n}"]`)!.getBoundingClientRect().bottom)
      const main = document.getElementById('main')!
      return { code: bottom('Code'), memory: bottom('Execution and memory'), gap: innerHeight - bottom('Code'), scroll: Math.max(main.scrollHeight - main.clientHeight, document.documentElement.scrollHeight - innerHeight), side: document.documentElement.scrollWidth - innerWidth }
    })
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lab-${width}x${height}.png` })
    expect(m.code).toBe(m.memory)
    expect(m.gap, JSON.stringify(m)).toBe(24)
    expect(m.scroll, JSON.stringify(m)).toBeLessThanOrEqual(0)
    expect(m.side).toBeLessThanOrEqual(0)
  }
  await page.getByTestId('lab-picker').click()
  await page.getByRole('button', { name: '3. ' }).click()
  await expect(page.getByTestId('lab-picker')).toHaveText(/Experiment 3 of 7/)
  await page.getByRole('button', { name: 'Previous experiment' }).click()
  await expect(page.getByTestId('lab-picker')).toHaveText(/Experiment 2 of 7/)
  await page.getByRole('button', { name: 'Run experiment' }).click()
  await page.locator('h1').click()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('step-count')).toHaveText(/^Step 2 of/)
  await page.setViewportSize({ width: 375, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lab-375.png`, fullPage: true })
})

test('no setup control or page scrolls sideways on phone or tablet, in any experiment', async ({ page }) => {
  test.setTimeout(180_000)
  await registerNewStudent(page)
  for (const width of [375, 768]) {
    await page.setViewportSize({ width, height: 900 })
    for (const lab of ['functions', 'pointers', 'params']) {
      await page.goto(`/#/labs/${lab}`)
      await page.reload()
      const next = page.getByRole('button', { name: 'Next experiment' })
      const picker = page.getByTestId('lab-picker')
      const total = Number((await picker.innerText()).match(/of (\d+)/)![1])
      for (let n = 1; n <= total; n++) {
        await expect(picker).toContainText(`Experiment ${n} of ${total}`)
        const bad = await page.evaluate(() => {
          const card = document.querySelector('section[aria-label=Setup]')!.getBoundingClientRect()
          const spill = [...document.querySelectorAll('section[aria-label=Setup] :is(select, input, button)')].filter((e) => e.getBoundingClientRect().right > card.right + 1).length
          const small = [...document.querySelectorAll('[role=group][aria-label=Experiment] button')].filter((e) => e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5).length
          return { spill, small, scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth }
        })
        expect(bad, `${width} ${page.url()}`).toEqual({ spill: 0, small: 0, scroll: 0 })
        if (n < total) await next.click()
      }
    }
  }
})


test('lab code editor: Tab in and out, arrows still step, header fits at 1024, dark and phone shots', async ({ page }) => {
  await registerNewStudent(page)
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/#/labs/functions')
  await page.getByRole('heading', { name: 'Nothing has run yet' }).waitFor()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lab-phone-empty.png`, fullPage: true })

  await page.setViewportSize({ width: 1024, height: 768 })
  await page.goto('/#/labs/functions/body')
  await page.reload()
  await page.getByRole('button', { name: 'Run experiment' }).click()
  const clipped = await page.evaluate(() => {
    const head = document.querySelector('section[aria-label=Code] > div:first-child')!.getBoundingClientRect()
    return [...document.querySelectorAll('section[aria-label=Code] > div:first-child *')].filter((e) => e.getBoundingClientRect().right > head.right || e.getBoundingClientRect().bottom > head.bottom + 1).length
  })
  expect(clipped, 'code header content is cut off at 1024').toBe(0)

  const content = page.locator('section[aria-label=Code] .cm-content')
  await page.getByRole('button', { name: 'Run experiment' }).focus()
  await page.keyboard.press('Tab')
  for (let i = 0; i < 6 && !(await content.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab')
  await expect(content).toBeFocused()
  expect(await page.locator('section[aria-label=Code] .cm-editor').evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid')
  const count = page.getByTestId('step-count')
  const before = await count.innerText()
  await page.keyboard.press('ArrowRight')
  await expect(count).not.toHaveText(before)
  await page.keyboard.press('ArrowLeft')
  await expect(count).toHaveText(before)
  await page.keyboard.press('Tab')
  await expect(content).not.toBeFocused()

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: /dark|theme/i }).first().click()
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight')
  await expect(page.locator('section[aria-label=Code] .cm-foldGutter')).toBeHidden()
  await page.waitForTimeout(1500)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/lab-dark.png` })
})
