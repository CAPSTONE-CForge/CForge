// Integrated challenges IC-1 to IC-5 (item 8): listed by category, locked until their skills are at Applying (R10).
import { expect, test } from '@playwright/test'
import { registerNewStudent } from './util'

test('a new student sees the five categories locked, and a challenge says what opens it', async ({ page }) => {
  await registerNewStudent(page, 'Ica Student')
  await page.goto('/#/integrated')
  const panel = page.getByTestId('ic-challenges')
  for (const cat of ['IC-1', 'IC-2', 'IC-3', 'IC-4', 'IC-5']) await expect(panel.getByTestId(`ic-${cat}`)).toContainText('Opens when')
  await expect(panel.getByTestId('ic-IC-4')).toContainText('In-place transformation of an array passed to a function')
  await expect(panel.locator('li li')).toHaveCount(15)
  await page.goto('/#/activity/IC-3a')
  await expect(page.getByText('Not available right now')).toBeVisible()
  await expect(page.getByText(/This integrated challenge opens when SO 1\.4, SO 2\.1, SO 2\.2 are at Applying Independently/)).toBeVisible()
  await page.goto('/')
  await expect(page.getByTestId('stat-activities')).toHaveText('0 / 345') // the challenges are not part of the 345
})
