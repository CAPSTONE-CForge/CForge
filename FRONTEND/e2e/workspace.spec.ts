import { expect, test } from './fixtures'
import { registerNewStudent } from './util'
import { ACT } from '../src/content/bank/index'

test('workspace: skill bar without a score, submission feedback grouped by sub-skill', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/activity/1.1-E2')
  const bar = page.getByTestId('skill-bar')
  await expect(bar).toContainText('Missing Prototype: square')
  await expect(bar).toContainText('Hints left: 3')
  await expect(bar).toContainText('This try counts as independent')
  await expect(bar).not.toContainText('/10')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('feedback')).toContainText('Not yet')
  await expect(page.getByTestId('diagnosis-reason')).toContainText('declares a function before calling it')
})

test('Easy code task starts with a prediction; Run uses the standard input box', async ({ page }) => {
  await registerNewStudent(page, 'Predict Student')
  await page.goto('/#/activity/1.1-E2')
  await page.locator('.cm-content').fill(ACT['1.1-E2'].ref)
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await expect(page.getByTestId('predict-first')).toBeVisible()
  await page.getByLabel(/Before you run/).fill('49')
  await page.getByRole('button', { name: 'Run and compare' }).click()
  const consoleTool = page.getByRole('button', { name: 'Console', exact: true })
  await consoleTool.click()
  await expect(page.getByText('Your prediction matches what your code prints.')).toBeVisible()
  await page.getByLabel('Standard input for the next run').fill('5')
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Previous step' })).toBeVisible()
  await consoleTool.click()
  await expect(page.locator('pre').filter({ hasText: '25' }).first()).toBeVisible()
})

test('trace task: a wrong prediction never shows the expected output', async ({ page }) => {
  await registerNewStudent(page, 'Trace Student')
  await page.goto('/#/activity/1.1-E1')
  await page.getByLabel(/Your predicted output/).fill('7\n20')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('trace-marks')).toContainText('line 1: not what the program prints')
  await expect(page.getByTestId('feedback')).not.toContainText('21')
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await expect(page.getByTestId('viz-locked')).toContainText('unlocks after a correct prediction or two wrong tries')
})

test('a tutor question makes the try guided (proposal: independent means no AI explanations)', async ({ page }) => {
  await registerNewStudent(page, 'Asking Student')
  await page.goto('/#/activity/1.1-E2')
  const bar = page.getByTestId('skill-bar')
  await expect(bar).toContainText('This try counts as independent')
  await page.getByRole('button', { name: 'Tutor', exact: true }).click()
  await page.getByRole('button', { name: 'What is happening now?' }).click()
  await expect(bar).toContainText('This try counts as guided')
})
