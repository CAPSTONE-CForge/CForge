// Independent Competency Verification (item 4b) in the Workspace: offered at Applying Independently, no help, three tries.
import { expect, test } from './fixtures'
import { registerNewStudent, solveCurrent } from './util'

test('after Applying Independently, a reserved Hard activity is a verification try with no help', async ({ page }) => {
  await registerNewStudent(page, 'Vic Student')
  // reserved for verification (FR-IV-02): not served before verification is offered
  await page.goto('/#/activity/1.1-H1')
  await expect(page.getByText('Activity not available')).toBeVisible()
  await expect(page.getByText(/reserved for Independent Competency Verification/)).toBeVisible()
  for (const id of ['1.1-M1', '1.1-M2']) {
    await page.goto(`/#/activity/${id}`)
    await expect(page.getByTestId('task-steps')).toBeVisible() // practice shows the What to do steps
    await solveCurrent(page)
  }
  await page.goto('/#/path')
  await expect(page.getByText(/Independent Competency Verification is offered/).first()).toBeVisible()
  await page.goto('/#/activity/1.1-H1')
  const bar = page.getByTestId('skill-bar')
  await expect(bar).toContainText('Verification · try 1 of 3')
  // the task statement and requirements stay; the What to do steps do not (no help on a verification try)
  const panel = page.getByRole('complementary', { name: 'Task' })
  await expect(panel.getByTestId('task-requirements')).toBeVisible()
  await expect(panel.getByTestId('task-steps')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Use a hint (0)' })).toBeDisabled()
  await page.getByRole('button', { name: 'Tutor', exact: true }).click()
  await expect(page.getByText(/No help on this try \(a verification or check try\): hints, tutor questions, narration and concept references are off/)).toBeVisible()
  await expect(page.getByText('Concept reference:')).toHaveCount(0)
})
