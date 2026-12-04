import { expect, test } from './fixtures'
import { seedScenario, registerNewStudent } from './util'

test('trace activity: the visualizer stays locked until two wrong predictions', async ({ page }) => {
  await registerNewStudent(page, 'Trace Lock Student')
  await page.goto('/#/activity/1.1-E1')
  const run = page.getByRole('button', { name: 'Visualize', exact: true })
  await run.click()
  await expect(page.getByText(/Predict the output first/)).toBeVisible()
  await page.getByLabel(/Your predicted output/).fill('1')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('trace-marks')).toBeVisible()
  await run.click()
  await expect(page.getByTestId('viz-locked')).toBeVisible()
  await page.getByLabel(/Your predicted output/).fill('2')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('feedback')).toBeVisible()
  await run.click()
  await expect(page.getByRole('button', { name: 'Previous step' })).toBeVisible()
})

test('memory activity: the visualizer stays locked after a wrong prediction; opening it early is guided', async ({ page }) => {
  test.setTimeout(120_000)
  await registerNewStudent(page, 'Memory Lock Student')
  await seedScenario(page, 'C') // a history in which 1.5 is unlocked
  await page.goto('/#/activity/1.5-E1')
  const run = page.getByRole('button', { name: 'Visualize', exact: true })
  await run.click()
  await expect(page.getByText(/Predict the memory boxes first/)).toBeVisible()
  await page.getByLabel(/^value of count /).fill('101')
  await page.getByRole('button', { name: 'Check My Skill' }).click()
  await expect(page.getByTestId('feedback')).toContainText('Not yet')
  await run.click()
  await expect(page.getByRole('button', { name: /Open the visualizer now \(this try becomes guided\)/ })).toBeVisible()
})
