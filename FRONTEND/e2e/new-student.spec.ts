import { expect, test } from './fixtures'
import { registerNewStudent } from './util'

test('a brand-new student sees 0/23, 0/207, 0%, all Not Assessed and exact locks', async ({ page }) => {
  await registerNewStudent(page)
  await expect(page.getByTestId('stat-objectives')).toHaveText('0 / 23')
  await expect(page.getByTestId('stat-activities')).toHaveText('0 / 207')
  await expect(page.getByTestId('status-summary')).toHaveText('23 Not Assessed')
  await expect(page.getByTestId('module-functions-state')).toContainText('0 of 8 at Applying Independently or higher')
  await expect(page.getByTestId('module-pointers-state')).toContainText('Locked · needs 2 earlier skills')
  await expect(page.getByTestId('module-params-state')).toContainText('Locked')
  await page.getByRole('link', { name: 'My Learning Path' }).click()
  for (const so of ['1.1', '2.1', '3.1']) await expect(page.getByTestId(`path-${so}`)).toContainText('Not Assessed')
  // Appendix B: SO 2.1 needs SO 1.3 and SO 1.5 (genuine) and the SO 3.1 sequencing gate
  await expect(page.getByTestId('path-2.1')).toContainText('Needs SO 1.3')
  await expect(page.getByTestId('path-2.1')).toContainText('SO 3.1 (sequencing gate)')
})
