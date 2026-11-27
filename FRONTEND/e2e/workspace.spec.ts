import { expect, test } from '@playwright/test'
import { registerNewStudent } from './util'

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

test('trace task: a wrong prediction never shows the expected output', async ({ page }) => {
  await registerNewStudent(page, 'Trace Student')
  await page.goto('/#/activity/1.1-E1')
  await page.getByLabel(/Your predicted output/).fill('7\n20')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('trace-marks')).toContainText('line 1: not what the program prints')
  await expect(page.getByTestId('feedback')).not.toContainText('21')
  await expect(page.getByText('The visualizer unlocks after a correct prediction or after two wrong tries')).toBeVisible()
})
