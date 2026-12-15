// Evidence records (item 11) through the real pages: an identical resubmission is counted once,
// leaving an unfinished activity is recorded as abandoned, and Analytics shows both.
import { expect, test } from './fixtures'
import { registerNewStudent } from './util'

test('identical resubmission and abandonment are recorded and shown in Analytics', async ({ page }) => {
  await registerNewStudent(page, 'Eva Student')
  await page.goto('/#/activity/1.1-E2')
  const check = page.getByTestId('check-skill')
  await check.click() // the starter code: not yet correct
  await expect(page.getByText('Same as an earlier submission')).toHaveCount(0)
  await expect(check).toBeEnabled()
  await check.click() // nothing changed
  await expect(page.getByText('Same as an earlier submission')).toBeVisible()

  await page.goto('/#/analytics') // leaving the unfinished activity
  await expect(page.getByText('Resubmitted, no change')).toBeVisible()
  const panel = page.getByTestId('evidence-records')
  await expect(panel).toBeHidden() // the research section starts collapsed
  await page.getByTestId('research-indicators').locator('summary').click()
  await expect(panel).toContainText('Abandoned activities')
  await expect(panel.getByRole('row', { name: /^Abandoned activities/ })).toContainText('1 of 1')
  await expect(panel).toContainText('Identical resubmissions')
  await expect(panel).toContainText('Counted once, not as new evidence')

  // Phase 5: values that cannot be computed are reported as missing, never as 0
  const primary = page.getByTestId('primary-indicators')
  await expect(primary.getByRole('row', { name: /^Reinforcement transfer accuracy/ })).toContainText('Not enough data')
  await expect(primary.getByRole('row', { name: /^Average retry count/ })).toContainText('Not enough data') // nothing completed
  const supplementary = page.getByTestId('supplementary-indicators')
  await expect(supplementary.getByRole('row', { name: /^Abandonment rate/ })).toContainText('100% (1 of 1, small sample)') // the real value stays, marked as a small sample
  await expect(supplementary.getByRole('row', { name: /^Skill integration/ })).toContainText('Not enough data')
})
