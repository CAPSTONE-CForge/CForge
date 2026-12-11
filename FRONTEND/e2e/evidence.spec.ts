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
  const panel = page.getByTestId('evidence-records')
  await expect(panel).toContainText('Abandoned activities')
  await expect(panel.locator('dd').first()).toHaveText('1 of 1')
  await expect(panel).toContainText('Identical resubmissions')
  await expect(panel).toContainText('counted once, not as new evidence')
  await expect(page.getByText('Same as before · counted once')).toBeVisible()

  // Phase 5: values that cannot be computed are reported as not available, never as 0
  const primary = page.getByTestId('primary-indicators')
  await expect(primary.locator('div', { hasText: 'Reinforcement transfer accuracy' }).first()).toContainText('Not available')
  await expect(primary.locator('div', { hasText: 'Average retry count' }).first()).toContainText('Not available') // nothing completed
  const supplementary = page.getByTestId('supplementary-indicators')
  await expect(supplementary.locator('div', { hasText: 'Abandonment rate' }).first()).toContainText('100%')
  await expect(supplementary.locator('div', { hasText: 'Skill integration' }).first()).toContainText('Not available')
})
