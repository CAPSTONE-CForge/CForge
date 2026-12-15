// Learning Analytics, Adaptive evidence: the summary line, changes grouped by objective with a result word on each, the
// full saved reason behind a toggle, and the first 10 vs last 10 (a progress bar below 20 submissions, rows above).
import { expect, test } from './fixtures'
import { registerNewStudent, seedScenario } from './util'

test('scenario B: summary, groups, result words, full reason and progress toward 20 submissions', async ({ page }) => {
  await registerNewStudent(page, 'Ben Student')
  await seedScenario(page, 'B', /#\/so\/1\.4$/)
  await page.goto('/#/analytics')
  const ae = page.getByTestId('adaptive-evidence')
  await expect(ae.getByTestId('adaptive-summary')).toHaveText('5 changes on 4 objectives: 2 too early to tell, 3 moved up.')
  await expect(ae.getByTestId('adaptive-group')).toHaveCount(4) // each objective once
  const first = ae.getByTestId('adaptive-change').first()
  await expect(first).toContainText('Extra explanation (R6), Easier activities (R5), Lab recommended')
  await expect(first).toContainText('The next activities are Easy, with more guidance.')
  await expect(first.getByTestId('adaptive-result')).toHaveText('Too early to tell') // the result is a word, never colour alone
  const toggle = first.getByRole('button', { name: 'Show full reason' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(first.getByRole('button', { name: 'Hide full reason' })).toHaveAttribute('aria-expanded', 'true')
  await expect(first).toContainText('recommending easy activities with more guidance (R5)') // the saved reason, unchanged
  await expect(ae).toContainText('New, harder level. A lower pass rate at first is expected.')
  const statusOnly = ae.getByTestId('adaptive-change').filter({ has: page.getByTestId('adaptive-result').filter({ hasText: 'Moved up' }) }).first()
  await expect(statusOnly).toContainText('Now Applying Independently, was Not Assessed.')
  await expect(statusOnly).not.toContainText('Before:') // a status change on its own shows no before/after counts
  await expect(ae.getByRole('progressbar', { name: 'Graded submissions toward the comparison' })).toHaveAttribute('aria-valuenow', '10')
  await expect(ae.getByTestId('early-late-progress')).toContainText('10 of 20 submissions')
})

test('scenario E: the latest 4 objectives, then all; first 10 vs last 10 with the change', async ({ page }) => {
  await registerNewStudent(page, 'Eli Student')
  await seedScenario(page, 'E', /#\/activity\/2\.7-M1$/)
  await page.goto('/#/analytics')
  const ae = page.getByTestId('adaptive-evidence')
  await expect(ae.getByTestId('adaptive-group')).toHaveCount(4)
  await ae.getByRole('button', { name: /^Show all \d+ objectives$/ }).click()
  await expect(ae.getByTestId('adaptive-group')).not.toHaveCount(4)
  await expect(ae.getByTestId('adaptive-result').filter({ hasText: 'Moved up' }).first()).toBeVisible()
  const rows = ae.getByTestId('early-late').getByRole('listitem')
  await expect(rows).toHaveCount(3)
  await expect(rows.first()).toContainText('Passed')
  await expect(rows.first()).toContainText(/\d+ of 10/)
})
