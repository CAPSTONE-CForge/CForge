import { expect, test } from './fixtures'
import { seedScenario, registerNewStudent, solveCurrent } from './util'

test('Scenario C in the browser: quick check without skip, locks, banner, reinforcement, resume', async ({ page }) => {
  test.setTimeout(180_000)
  await registerNewStudent(page, 'Remediation Student')
  await seedScenario(page, 'C')

  // the repeated mistake (the scenario already replayed the first one) opens the quick check
  await expect(page.locator('.cm-content')).toContainText('int old = update(score);')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('diagnosis-reason')).toContainText('gets an address with &')
  await page.getByTestId('start-quick-check').click()

  // quick check: no way to skip it; answer it wrongly → weakness confirmed
  await expect(page.getByTestId('quickcheck-reason')).toBeVisible()
  await expect(page.getByRole('button', { name: /skip/i })).toHaveCount(0)
  await page.getByRole('group', { name: 'Available pieces' }).getByRole('button', { name: 'int', exact: true }).click()
  await page.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(page.getByText(/Weakness confirmed/)).toBeVisible()

  // persistent banner with progress
  const banner = page.getByTestId('remediation-banner')
  await expect(banner).toContainText('round 1: practice 0 of 1, then a check')
  await expect(banner).toContainText('gets an address with &')

  // the original challenge is read-only and cannot be submitted
  await page.goto('/#/activity/2.2-E1')
  await expect(page.getByText('Saved challenge (read-only)')).toBeVisible()
  await expect(page.getByTestId('check-skill')).toBeDisabled()

  // unrelated and dependent activities are locked
  await page.goto('/#/activity/1.6-E1')
  await expect(page.getByText('Not available right now')).toBeVisible()
  await page.goto('/#/activity/2.3-E2')
  await expect(page.getByText('Not available right now')).toBeVisible()

  // reinforcement: the banner always offers the next step; a short round, then the unseen check without help
  for (let i = 0; i < 4 && !(await banner.textContent())?.includes('ready to resume'); i++) {
    await banner.getByRole('button').click()
    await expect(page.getByTestId('skill-bar')).toContainText('Reinforcement')
    await solveCurrent(page)
  }
  await expect(banner).toContainText('ready to resume')

  // resume: the saved code is restored; passing confirms integrated competency and lifts the locks
  await banner.getByRole('button', { name: 'Resume original challenge' }).click()
  await expect(page).toHaveURL(/#\/activity\/2\.2-E1/)
  await expect(page.locator('.cm-content')).toContainText('int old = update(score);')
  await solveCurrent(page)
  await expect(page.getByTestId('feedback')).toContainText('Integrated competency confirmed')
  await expect(page.getByTestId('remediation-banner')).toHaveCount(0)
})
