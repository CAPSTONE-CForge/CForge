// Learning Analytics: what a student sees first, its empty states, keyboard use and layout. The numbers themselves are
// tested in tests/indicators.test.ts; here they must agree with each other on the page.
import type { Page } from '@playwright/test'
import { ITEM } from '../src/content/items'
import { correctItemResponse } from '../tests/support/replay'
import { expect, test } from './fixtures'
import { memoryApiOf } from './memoryApi'
import { registerNewStudent, seedMixedStudent, seedScenario, solveCurrent } from './util'

const SIZES = [[1920, 1080], [1440, 900], [1280, 720], [390, 844]] as const
const NOTE = 'Each passing try counts on its own. An activity counts as guided if you used help on any try, so these numbers can differ from Activities completed.'
const open = async (page: Page) => { await page.goto('/#/analytics'); await expect(page.getByTestId('up-next')).toBeVisible() }

test('summary, modules, skills and chart show the student’s own numbers', async ({ page }) => {
  await registerNewStudent(page)
  await seedMixedStudent(page)
  await open(page)
  const summary = page.getByRole('region', { name: 'Summary' })
  await expect(page.getByTestId('up-next')).toContainText('SO 1.4')
  await expect(page.getByTestId('up-next').locator('.cf-status')).toHaveText('Developing')
  await expect(summary).toContainText('73%8 of 11 activities you tried were completed without any help')
  await expect(summary).toContainText('Goal: 2 or fewer') // ARC's benchmark; the other two numbers have none
  await expect(summary.getByText(/^Goal:/)).toHaveCount(1)

  const modules = page.getByTestId('modules')
  await expect(modules.getByRole('listitem').first()).toContainText('8 independent1 guidedof 11 tried')
  await expect(modules.getByRole('listitem').first()).toContainText('3 of 8 objectives at Applying Independently or higher')
  await expect(modules).toContainText('Pointers and Parameter Passing: not started yet')
  await expect(modules.getByRole('listitem')).toHaveCount(1)

  // one hint was used on a listed submission: the Hints column shows, with 0 for the others
  const history = page.getByTestId('history')
  await expect(history.getByRole('columnheader', { name: 'Hints' })).toBeVisible()
  await expect(history.getByRole('row', { name: /Return or Print\?/ })).toContainText('Passed · guided1')
  await expect(history.getByRole('row', { name: /Largest of Three/ })).toContainText('Passed · independent0')

  const chart = page.getByTestId('success-chart')
  await expect(chart.getByRole('img')).toHaveAccessibleName(/after 11 submissions: 8 independent, 1 guided/)
  await expect(chart).toContainText(NOTE)
  await chart.getByText('Show the numbers').focus()
  await page.keyboard.press('Enter')
  await expect(chart.getByRole('row').last()).toHaveText('1181')
  await expect(chart.getByRole('region')).toHaveAccessibleDescription(NOTE)

  await page.getByRole('link', { name: /^Practice this ?: returns a value on every path$/ }).click()
  await expect(page).toHaveURL(/#\/so\/1\.4$/)
  await page.goBack()
  await page.getByTestId('up-next').getByRole('link', { name: 'Continue' }).click()
  await expect(page).toHaveURL(/#\/activity\/1\.4-/)
})

test('the info button explains the numbers by mouse and keyboard', async ({ page }) => {
  await registerNewStudent(page)
  await seedScenario(page, 'C')
  await open(page)
  const info = page.getByRole('button', { name: 'About these numbers' })
  const text = page.getByText('not validated measures of competency')
  await info.click()
  await expect(text.first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(info).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'About these numbers' })).toContainText('15 graded submissions')
})

test('empty states: no guided success, and only a skill-check answer', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/analytics')
  await expect(page.getByText('No data yet.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Start the skill check' })).toBeVisible()

  const item = ITEM['d1.1a']
  await memoryApiOf(page.context()).services.evaluation.evaluateItem({ itemId: item.id, response: correctItemResponse(item) })
  await page.reload()
  await expect(page.getByTestId('up-next')).toContainText('Interactive skill check')
  await expect(page.getByTestId('up-next').locator('.cf-status')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Summary' }).getByText('Not enough data')).toHaveCount(3)
  await expect(page.getByTestId('modules')).toContainText('Functions, Pointers and Parameter Passing: not started yet')
  await expect(page.getByTestId('skills-to-work-on')).toContainText('No repeated mistakes so far.')
  await expect(page.getByTestId('success-chart')).toContainText('No passing submissions yet.')

  await seedScenario(page, 'C')
  await open(page)
  await expect(page.getByTestId('history').getByRole('columnheader', { name: 'Hints' })).toHaveCount(0) // no hint on any listed row
  await expect(page.getByTestId('success-chart')).toContainText('No passing tries used help yet')
  await expect(page.getByTestId('success-chart').getByRole('img')).toHaveAccessibleName(/14 independent, 0 guided\. No passing tries used help yet\./)
  await expect(page.getByTestId('success-chart').locator('path.stroke-warn')).toHaveCount(0)
})

test('chart with only a guided pass says no passing try was without help', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/activity/1.1-E2')
  await page.getByRole('button', { name: 'Tutor', exact: true }).click()
  await page.getByRole('button', { name: /Open level 1 hint/ }).click()
  await expect(page.getByRole('button', { name: /Open level 1 hint/ })).toHaveCount(0)
  await solveCurrent(page)
  await open(page)
  const chart = page.getByTestId('success-chart')
  await expect(chart.getByText('No passing tries without help yet', { exact: true })).toBeVisible()
  await expect(chart.getByRole('img')).toHaveAccessibleName(/0 independent, 1 guided\. No passing tries without help yet\. The numbers/)
  await expect(chart.locator('path.stroke-ok')).toHaveCount(0)
})

test('matrix: rows grouped by module, groups open by keyboard, empty rows dimmed, aligned numbers and no scroll box', async ({ page }) => {
  await registerNewStudent(page)
  await seedMixedStudent(page)
  await open(page)
  const matrix = page.getByRole('region', { name: 'Competency matrix' })
  const functions = matrix.getByRole('button', { name: /^Functions/ })
  const params = matrix.getByRole('button', { name: /^Parameter Passing/ })
  // the module with recorded work starts open, the others closed, each with a count of its objectives by status
  await expect(functions).toHaveAttribute('aria-expanded', 'true')
  await expect(functions).toContainText('8 objectives · 4 Not Assessed · 1 Developing · 3 Applying Independently')
  await expect(params).toHaveAttribute('aria-expanded', 'false')
  await expect(matrix.getByRole('row', { name: /^1\.4/ }).getByRole('cell')).toHaveText(['Developing', '3 of 3', '0 of 2', '–', '2', '1'])
  await expect(matrix.getByRole('row', { name: /^2\.8/ })).toHaveCount(0)
  await params.focus()
  await page.keyboard.press('Enter')
  await expect(params).toHaveAttribute('aria-expanded', 'true')
  const empty = matrix.getByRole('row', { name: /^2\.8/ })
  await expect(empty.getByRole('cell')).toHaveText(['Not Assessed', '–', '–', '–', '–', '–'])
  await expect(empty).toHaveAttribute('data-empty', 'true')
  await expect(matrix.getByRole('row', { name: /^1\.4/ })).not.toHaveAttribute('data-empty')
  await page.keyboard.press('Space')
  await expect(params).toHaveAttribute('aria-expanded', 'false')
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const r = await matrix.evaluate((box) => {
      const head = box.querySelector('thead th:last-child')!, cell = [...box.querySelectorAll('tbody[id]:not([hidden]) td:last-child')].at(-1)!
      const right = (e: Element) => Math.round(e.getBoundingClientRect().right)
      return { innerScroll: box.scrollHeight - box.clientHeight, aligned: right(head) === right(cell), nums: getComputedStyle(cell).textAlign }
    })
    expect(r, `${width}px`).toEqual({ innerScroll: 0, aligned: true, nums: 'right' })
  }
})

test('the research section is collapsed, opens by mouse and keyboard, and holds every indicator', async ({ page }) => {
  await registerNewStudent(page)
  await seedMixedStudent(page)
  await open(page)
  const research = page.getByTestId('research-indicators')
  const table = research.getByRole('region', { name: 'Indicators', exact: true })
  await expect(table).toBeHidden()
  await research.locator('summary').first().click()
  await expect(table).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(table).toBeHidden()
  await page.keyboard.press('Space')
  await expect(table).toBeVisible()
  await expect(page.getByTestId('primary-indicators').getByRole('cell').filter({ hasText: /^(SCR|CAR|HLCR|ARC|RTA)$/ })).toHaveText(['SCR', 'CAR', 'HLCR', 'ARC', 'RTA'])
  await expect(page.getByTestId('supplementary-indicators').locator('tr:has(td)')).toHaveCount(12)
  await expect(research).toContainText('Proposal Table 22; benchmarks are provisional')
  await expect(research.getByRole('region', { name: 'Scenario completion rate by module' }).getByRole('row', { name: /^Functions/ })).toContainText('100% (1 of 1, small sample)') // the real value stays, marked as a small sample
  await expect(research.getByRole('region', { name: 'Code accuracy rate by objective' }).getByRole('row')).toHaveCount(5)
  await expect(page.locator('main')).not.toContainText('Not available')
})

test('headings in order, 44px targets and no sideways scroll at four sizes', async ({ page }) => {
  await registerNewStudent(page)
  await seedMixedStudent(page)
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height })
    await open(page)
    const summary = page.getByTestId('research-indicators').locator('summary')
    if (!(await page.getByTestId('evidence-records').isVisible())) await summary.click()
    const r = await page.locator('main').evaluate((main) => {
      const levels = [...main.querySelectorAll('h1,h2,h3,h4')].map((h) => +h.tagName[1])
      const d = document.documentElement
      return {
        skipped: levels.filter((l, k) => k > 0 && l > levels[k - 1] + 1),
        sideways: d.scrollWidth - d.clientWidth,
        small: [...main.querySelectorAll<HTMLElement>('[data-testid="up-next"] a, [data-testid="modules"] a, [data-testid="skills-to-work-on"] a, [data-testid="success-chart"] summary, [data-testid="competency-matrix"] a, [data-testid="competency-matrix"] button, [data-testid="analytics-filters"] select, [data-testid="analytics-filters"] button, [data-testid="history"] a, [data-testid="history"] button, [data-testid="research-indicators"] summary, [data-testid="research-indicators"] a, header button')]
          .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().height < 44).map((e) => e.textContent), // rows of a closed matrix group are not shown
      }
    })
    expect(r, `${width}px`).toEqual({ skipped: [], sideways: 0, small: [] })
  }
})

test('phone: the competency matrix says it scrolls sideways until its last column is in view', async ({ page }) => {
  await registerNewStudent(page)
  await seedMixedStudent(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const matrix = page.getByTestId('competency-matrix')
  const region = matrix.getByRole('region', { name: 'Competency matrix' })
  await expect(matrix.getByTestId('scroll-hint')).toHaveText('Scroll sideways for more columns →')
  await region.scrollIntoViewIfNeeded()
  await region.evaluate((el) => { el.scrollLeft = el.scrollWidth })
  await expect(matrix.getByTestId('scroll-hint')).toHaveCount(0)
  await expect(matrix.getByRole('columnheader', { name: 'Guided' })).toBeInViewport()
  // wide enough for every column: no hint
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page)
  await expect(page.getByTestId('competency-matrix').getByTestId('scroll-hint')).toHaveCount(0)
})
