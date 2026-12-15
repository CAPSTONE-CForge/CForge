// Formal Assessment Mode in the browser (FR-FAM-01 to FR-FAM-10), with the TECHNICAL FIXTURE form (not a research
// instrument). The session is authorized server side, as the researchers would do outside CForge.
import { expect, test } from './fixtures'
import { registerNewStudent } from './util'

test('an authorized student starts, answers and finishes a formal assessment without any learning support', async ({ page, memoryApi }) => {
  await registerNewStudent(page, 'Fay Student')
  memoryApi.authorizeFormal()
  await page.reload()
  await expect(page.getByTestId('formal-notice')).toBeVisible()
  await page.getByRole('link', { name: 'See the details' }).click()
  await expect(page.getByTestId('formal-restrictions')).toContainText('No AI Virtual Instructor')
  await page.getByRole('button', { name: 'Start the assessment' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()

  // only the assessment is shown: no navigation, tutor, visualizer or voice-over
  const session = page.getByTestId('formal-session')
  await expect(session).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Tutor', exact: true })).toHaveCount(0)
  await expect(page.getByText(/visuali[sz]e/i)).toHaveCount(0)
  // a reload during the session comes back to the assessment
  await page.goto('/#/activity/1.1-E1')
  await page.reload()
  await expect(session).toBeVisible()
  await expect(page.getByTestId('task-steps')).toHaveCount(0) // no What to do steps in Formal Assessment Mode

  // task 1 is a tracing task: the student sees only that the submission was recorded
  await page.getByRole('button', { name: /^Task 1/ }).click()
  await page.getByLabel('Predicted output').fill('nothing')
  await page.getByRole('button', { name: 'Submit', exact: true }).click()
  await expect(page.getByTestId('formal-result')).toContainText('Submission 1 recorded.')
  await expect(page.getByTestId('formal-result')).not.toContainText(/correct|expected|score/i)

  // task 4 is a construction task: Run shows the program's output only, and submitting gives compiler messages only
  await page.getByRole('button', { name: /^Task 4/ }).click()
  await page.locator('.cm-content').fill('int larger(int a, int b) { return a > b ? a : b; }')
  await page.getByRole('button', { name: 'Run' }).click()
  await expect(page.getByTestId('formal-run')).toBeVisible()
  await page.getByRole('button', { name: 'Submit', exact: true }).click()
  await expect(page.getByTestId('formal-result')).toContainText('Submission 1 recorded.')
  await expect(page.getByTestId('formal-result')).not.toContainText(/passed|correct|score/i)

  await page.getByRole('button', { name: 'Finish the assessment' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible()
  await expect(page.getByTestId('formal-notice')).toHaveCount(0)
  // the formal answer is not learning progress
  expect(await memoryApi.services.progress.events()).toEqual([])
  expect(memoryApi.services.db.formalRecords()).toHaveLength(2)
})
