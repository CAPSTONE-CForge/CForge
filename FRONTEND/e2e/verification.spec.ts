// Independent Competency Verification (item 4b) in the Workspace: offered at Applying Independently, no help, three tries.
import { expect, test } from '@playwright/test'
import { registerNewStudent, solveCurrent } from './util'

test('after Applying Independently, an unseen Hard activity is a verification try with no help', async ({ page }) => {
  await registerNewStudent(page, 'Vic Student')
  for (const id of ['1.1-M1', '1.1-M2']) {
    await page.goto(`/#/activity/${id}`)
    await solveCurrent(page)
  }
  await page.goto('/#/path')
  await expect(page.getByText(/Independent Competency Verification is offered/).first()).toBeVisible()
  await page.goto('/#/activity/1.1-H1')
  const bar = page.getByTestId('skill-bar')
  await expect(bar).toContainText('Verification · try 1 of 3')
  await expect(page.getByTestId('hints-remaining')).toHaveText('Hints left: none (verification)')
  await page.getByRole('tab', { name: 'AI tutor (simulated)' }).click()
  await expect(page.getByText(/No help on this try \(a verification or check try\): hints, tutor questions, narration and concept references are off/)).toBeVisible()
  await expect(page.getByText('Concept reference:')).toHaveCount(0)
})
