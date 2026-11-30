// R4 (item 6) in the Workspace: after a success that needed a level 2 hint, the next activity's hints stop one level lower.
import { expect, test } from '@playwright/test'
import { registerNewStudent, solveCurrent } from './util'

test('R4: a level 2 hint lowers the next activity’s maximum, and the tutor says why', async ({ page }) => {
  await registerNewStudent(page, 'Rae Student')
  await page.goto('/#/activity/1.1-E2')
  await page.getByRole('tab', { name: 'AI tutor (simulated)' }).click()
  await page.getByRole('button', { name: /Open level 1 hint/ }).click()
  await page.getByRole('button', { name: /Open level 2 hint/ }).click()
  await expect(page.getByTestId('hints-remaining')).toHaveText('Hints left: 1')
  await solveCurrent(page)
  await page.goto('/#/activity/1.1-E5')
  await expect(page.getByTestId('hints-remaining')).toHaveText('Hints left: 2')
  await page.getByRole('tab', { name: 'AI tutor (simulated)' }).click()
  await expect(page.getByText('Hints go up to level 2 for this activity, because you needed a level 2 hint.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Open level 3 hint/ })).toHaveCount(0)
})

test('Table 15: Hard practice offers a Level 1 hint only and no concept reference', async ({ page }) => {
  await registerNewStudent(page, 'Hal Student')
  await page.goto('/#/activity/1.1-H1')
  await expect(page.getByTestId('hints-remaining')).toHaveText('Hints left: 1')
  await page.getByRole('tab', { name: 'AI tutor (simulated)' }).click()
  await expect(page.getByRole('button', { name: /Open level 1 hint/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Open level 2 hint/ })).toHaveCount(0)
  await expect(page.getByText('Concept reference:')).toHaveCount(0)
})
