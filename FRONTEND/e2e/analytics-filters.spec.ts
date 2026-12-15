// FR-LA-03 through the real page: the five filters, the scope line, objectives that follow the module, the empty state,
// custom ranges, reset, and the lifetime sections that filters never change. Screenshots (light and dark) on request:
//   SHOTS_DIR=docs/ui/analytics-filters npx playwright test e2e/analytics-filters.spec.ts
import { mkdirSync } from 'node:fs'
import { expect, test } from './fixtures'
import { registerNewStudent } from './util'


test('Learning Analytics filters work alone and together, and reset', async ({ page }) => {
  await registerNewStudent(page, 'Fil Student')
  await page.goto('/#/activity/1.1-E2')
  await page.getByTestId('check-skill').click() // the starter code: one practice submission on SO 1.1, Easy, today
  await expect(page.getByTestId('check-skill')).toBeEnabled()
  await page.goto('/#/analytics')

  const filters = page.getByTestId('analytics-filters')
  const scope = page.getByTestId('analytics-scope')
  const primary = page.getByTestId('primary-indicators')
  const reset = filters.getByRole('button', { name: 'Reset filters' })
  await expect(scope).toHaveText('') // nothing filtered: no Showing line
  await expect(reset).toBeDisabled()
  await expect(primary).toContainText('Reinforcement transfer accuracy')
  await expect(primary).not.toContainText('Overall, all records')

  // the objectives offered follow the module, in the instructional sequence
  const objective = filters.getByLabel('Objective')
  await filters.getByLabel('Module').selectOption({ label: 'Pointers' })
  const opts = await objective.locator('option').allTextContents()
  expect(opts[0]).toBe('All Objectives')
  expect(opts.length).toBeGreaterThan(1)
  expect(opts.slice(1).every((o) => o.startsWith('SO 3.'))).toBe(true)
  expect(opts.slice(1).map((o) => o.split(' ')[1])).toEqual(opts.slice(1).map((o) => o.split(' ')[1]).sort())
  await expect(page.getByTestId('analytics-empty')).toContainText('No recorded work matches these filters')
  await expect(page.getByTestId('competency-matrix')).toContainText('whole record, not filtered')
  await page.getByTestId('analytics-empty').getByRole('button', { name: 'Reset filters' }).click()
  await expect(scope).toHaveText('') // nothing filtered: no Showing line
  // a filter set back to All by hand: no Showing line and Reset off again
  await filters.getByLabel('Difficulty').selectOption({ label: 'Easy' })
  await expect(reset).toBeEnabled()
  await filters.getByLabel('Difficulty').selectOption({ label: 'All Difficulties' })
  await expect(scope).toHaveText('')
  await expect(reset).toBeDisabled()

  // all five together: the submission is in scope
  await filters.getByLabel('Module').selectOption({ label: 'Functions' })
  await objective.selectOption('1.1')
  await filters.getByLabel('Difficulty').selectOption({ label: 'Easy' })
  await filters.getByLabel('Mode').selectOption({ label: 'Practice' })
  await filters.getByLabel('Time').selectOption({ label: 'Today' })
  await expect(scope).toContainText('Showing: Functions · SO 1.1 · Easy · Practice · Today')
  await expect(primary).toContainText('Primary indicators · filtered summary')
  await expect(primary).toContainText('Overall, all records')
  await expect(page.getByTestId('supplementary-indicators').locator('tr', { hasText: 'Abandonment rate' })).toContainText('100% (1 of 1, small sample)') // the real value stays, marked as a small sample
  await expect(page.locator('table').filter({ hasText: 'Diagnosed sub-skill' })).toContainText('Not yet') // the history keeps the submission

  // one filter that excludes it
  await filters.getByLabel('Difficulty').selectOption({ label: 'Hard' })
  await expect(page.getByTestId('analytics-empty')).toBeVisible()
  await filters.getByLabel('Difficulty').selectOption({ label: 'All Difficulties' })
  await filters.getByLabel('Mode').selectOption({ label: 'Integrated Programming Challenges' })
  await expect(page.getByTestId('analytics-empty')).toBeVisible()
  await filters.getByLabel('Mode').selectOption({ label: 'All Learning Modes' })

  // a module change drops an objective outside it
  await filters.getByLabel('Module').selectOption({ label: 'Parameter Passing' })
  await expect(objective).toHaveValue('')
  await filters.getByLabel('Module').selectOption({ label: 'All Modules' })

  // custom ranges: a past range is empty; a start after the end is refused
  await filters.getByLabel('Time').selectOption({ label: 'Custom Date Range' })
  await filters.getByLabel('From', { exact: true }).fill('2020-01-01')
  await filters.getByLabel('To', { exact: true }).fill('2020-01-31')
  await expect(scope).toContainText('2020-01-01 to 2020-01-31')
  await expect(page.getByTestId('analytics-empty')).toBeVisible()
  await filters.getByLabel('From', { exact: true }).fill('2020-02-10')
  await expect(filters.getByRole('alert')).toHaveText('The start date is after the end date.')
  await filters.getByLabel('To', { exact: true }).fill('')
  await filters.getByLabel('From', { exact: true }).fill('2020-01-01') // open end: up to now
  await expect(page.getByTestId('analytics-empty')).toHaveCount(0)

  await reset.click()
  await expect(scope).toHaveText('') // nothing filtered: no Showing line
  await expect(reset).toBeDisabled()
  await expect(primary).toContainText('Primary indicators')
  await expect(primary).not.toContainText('filtered summary')
})

test('Learning Analytics filter screenshots, light and dark', async ({ page }) => {
  const dir = process.env.SHOTS_DIR
  test.skip(!dir, 'set SHOTS_DIR to take the screenshots')
  mkdirSync(dir!, { recursive: true })
  await registerNewStudent(page, 'Shot Student')
  await page.goto('/#/activity/1.1-E2')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('check-skill')).toBeEnabled()
  for (const [w, h] of [[1440, 900], [390, 844]] as const) for (const theme of ['light', 'dark'] as const) {
    await page.setViewportSize({ width: w, height: h })
    await page.goto('/#/analytics')
    const t = page.getByRole('button', { name: 'Toggle dark mode' })
    if ((await t.getAttribute('aria-pressed')) !== String(theme === 'dark')) await t.click()
    const filters = page.getByTestId('analytics-filters')
    await page.screenshot({ path: `${dir}/all-${w}-${theme}.png`, fullPage: true, animations: 'disabled' })
    await filters.getByLabel('Module').selectOption({ label: 'Functions' })
    await filters.getByLabel('Objective').selectOption('1.1')
    await filters.getByLabel('Mode').selectOption({ label: 'Practice' })
    await filters.getByLabel('Time').selectOption({ label: 'Last 7 Days' })
    await page.screenshot({ path: `${dir}/filtered-${w}-${theme}.png`, fullPage: true, animations: 'disabled' })
    await filters.getByLabel('Mode').selectOption({ label: 'Integrated Programming Challenges' })
    await page.screenshot({ path: `${dir}/empty-${w}-${theme}.png`, fullPage: true, animations: 'disabled' })
  }
})
