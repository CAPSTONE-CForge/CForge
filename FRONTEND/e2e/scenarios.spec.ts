import { expect, test } from './fixtures'
import { ITEM } from '../src/content/items'
import { seedScenario, registerNewStudent, solveCurrent } from './util'

const pieces = (page: import('@playwright/test').Page) => page.getByRole('group', { name: 'Available pieces' })

test('diagnostic → personalized path: strong 1.1 (two formats) is offered verification at once', async ({ page }) => {
  await registerNewStudent(page, 'Diagnostic Student')
  await page.getByRole('link', { name: 'Start skill check' }).click()
  await page.getByRole('button', { name: 'Begin' }).click()
  // d1.1a (build): the prototype of area, answered through the UI
  const build = ITEM['d1.1a'] as Extract<(typeof ITEM)[string], { type: 'build' }>
  for (const tok of build.answer) await pieces(page).getByRole('button', { name: tok, exact: true, disabled: false }).first().click()
  await page.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(page.getByText('Correct', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Next →' }).click()
  // d1.1b (order): arrange the file in the first valid order
  const order = ITEM['d1.1b'] as Extract<(typeof ITEM)[string], { type: 'order' }>
  for (const i of order.answers![0]) await page.getByRole('group', { name: 'Remaining steps' }).getByRole('button', { name: order.steps[+i], exact: true }).click()
  await page.getByRole('button', { name: 'Check order' }).click()
  await expect(page.getByText('Correct', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Next →' }).click()
  // not learned the rest yet
  for (const stage of ['Functions', 'Pointers', 'Parameter Passing']) await page.getByRole('button', { name: `Skip the ${stage} stage` }).click()
  await page.getByRole('button', { name: 'See my starting points' }).click()
  await expect(page.getByRole('heading', { name: 'Skill check results' })).toBeVisible()
  await expect(page.getByText('strong — verification offered')).toBeVisible()
  await page.getByRole('button', { name: 'Go to my dashboard' }).click()
  await expect(page.getByTestId('rec-reason')).toContainText('already understand')
  await expect(page.getByTestId('rec-title')).not.toHaveText('Interactive skill check')
})

test('Scenario C slip branch: a passed quick check returns to the challenge with the Level 1 hint open', async ({ page }) => {
  test.setTimeout(120_000)
  await registerNewStudent(page, 'Slip Student')
  await seedScenario(page, 'C')
  await page.getByTestId('check-skill').click()
  await page.getByTestId('start-quick-check').click()
  const q = ITEM['q-3.1.address-of'] as Extract<(typeof ITEM)[string], { type: 'build' }>
  for (const tok of q.answer) await pieces(page).getByRole('button', { name: tok, exact: true, disabled: false }).first().click()
  await page.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(page.getByText('It was a slip')).toBeVisible()
  await page.getByTestId('back-to-challenge').click()
  await expect(page.getByText('The quick check says it was a slip')).toBeVisible()
  await expect(page.getByText('Level 1 · Where to look')).toBeVisible()
  await expect(page.getByTestId('remediation-banner')).toHaveCount(0)
  await solveCurrent(page) // the hint is recorded: passing now counts as guided
  await expect(page.getByTestId('feedback')).toContainText('Passed with guidance')
})

test('Scenario D: the ignored return value is traced to 1.4 and confirmed with a quick check', async ({ page }) => {
  test.setTimeout(120_000)
  await registerNewStudent(page, 'Return Student')
  await seedScenario(page, 'D')
  await expect(page.locator('.cm-content')).toContainText('update(&score);')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('diagnosis-reason')).toContainText('stores or uses a returned value')
  await page.getByTestId('start-quick-check').click()
  await expect(page.getByRole('heading', { name: /stores or uses a returned value/ })).toBeVisible()
  await expect(page.getByTestId('remediation-banner')).toContainText('SO 1.4')
})

test('Scenario E: a mixed problem fails on one tagged sub-skill and only that one is revisited', async ({ page }) => {
  test.setTimeout(150_000)
  await registerNewStudent(page, 'Integration Student')
  await seedScenario(page, 'E', /#\/activity\/2\.7-M1$/)
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('diagnosis-reason')).toContainText('writes *param, not param')
  await page.getByTestId('start-quick-check').click()
  await expect(page.getByRole('heading', { name: /writes \*param, not param/ })).toBeVisible()
  const banner = page.getByTestId('remediation-banner')
  await expect(banner).toContainText('writes *param, not param')
  await expect(banner).toContainText('Statistics in One Call')
  await page.goto('/#/integrated')
  await page.getByRole('button', { name: /Why is SO .* locked?/ }).first().click()
  await expect(page.getByText('Locked while you reinforce “writes *param, not param”').first()).toBeVisible()
})

test('Reset progress restores the exact new-student state', async ({ page }) => {
  await registerNewStudent(page, 'Reset Student')
  await page.goto('/#/activity/1.1-E1')
  await page.getByLabel(/Your predicted output/).fill('1')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('trace-marks')).toBeVisible()
  await page.goto('/#/settings')
  await page.getByTestId('reset-progress').click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByTestId('stat-objectives')).toHaveText('0 / 23')
  await expect(page.getByTestId('stat-activities')).toHaveText('0 / 207')
  await expect(page.getByTestId('status-summary')).toHaveText('23 Not Assessed')
  await expect(page.getByText('You are starting with a brand-new profile')).toBeVisible()
  await page.getByRole('link', { name: 'Learning Analytics' }).click()
  await expect(page.getByText('No data yet.')).toBeVisible()
})
