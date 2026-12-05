// Backend-powered tutor, voice-over and visualization: with the features off (the test server) and with them on but
// failing, the rule-based tutor, the browser voice and the built-in visualizer still work, and nothing blocks the page.
import { expect, test, type Page } from './fixtures'
import { registerNewStudent } from './util'

const CODE = '#include <stdio.h>\nint main(void) {\n  int x = 2;\n  printf("%d", x);\n  return 0;\n}'
async function visualize(page: Page) {
  await page.locator('.cm-content').fill(CODE)
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await page.getByLabel(/Before you run/).fill('2')
  await page.getByRole('button', { name: 'Run and compare' }).click()
  await expect(page.getByTestId('step-count')).toContainText('Step 1 of')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('step-count')).toContainText('Step 2 of')
}

test('capabilities off: rule-based tutor, browser voice, built-in visualizer; no server voice or visualize call', async ({ page }) => {
  const calls: string[] = []
  page.on('request', (r) => { if (/\/api\/v1\/(capabilities|voice|visualize)/.test(r.url())) calls.push(new URL(r.url()).pathname) })
  await registerNewStudent(page, 'Fallback Student')
  expect(calls).toContain('/api/v1/capabilities')
  await page.goto('/#/activity/1.1-E2')
  await page.getByRole('button', { name: 'Tutor', exact: true }).click()
  await page.getByRole('button', { name: 'What is happening now?' }).click()
  await expect(page.getByText('Rule-based', { exact: true })).toBeVisible()
  await visualize(page)
  await page.getByRole('button', { name: 'Voiceover' }).first().click()
  await page.getByRole('button', { name: 'Play', exact: true }).first().click()
  await page.waitForTimeout(800)
  await expect(page.getByTestId('voice-note')).toHaveCount(0)
  expect(calls.filter((c) => c !== '/api/v1/capabilities')).toEqual([])
})

test('capabilities on but the server fails: the built-in visualizer runs with a note and Retry, voice says it is unavailable', async ({ page }) => {
  await page.route('**/api/v1/capabilities', (r) => r.fulfill({ json: { tutorAi: true, voice: true, serverVisualization: true } }))
  await page.route('**/api/v1/visualize', (r) => r.fulfill({ status: 500, contentType: 'text/html', body: '<pre>java.lang.NullPointerException</pre>' }))
  await page.route('**/api/v1/voice/speak', (r) => r.fulfill({ status: 429, headers: { 'Retry-After': '30' }, json: { error: { code: 'RATE_LIMITED', message: 'slow down' } } }))
  await registerNewStudent(page, 'Failing Server Student')
  await page.goto('/#/activity/1.1-E2')
  await visualize(page)
  await expect(page.getByText('Built-in visualizer used')).toBeVisible()
  await expect(page.getByText(/server visualizer is unavailable right now/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
  await expect(page.locator('body')).not.toContainText('NullPointer')
  await page.getByRole('button', { name: 'Voiceover' }).first().click()
  await page.getByRole('button', { name: 'Play', exact: true }).first().click()
  await expect(page.getByTestId('voice-note')).toContainText(/Voice unavailable: The server voice is busy\. Try again in 30 seconds\./)
  await expect(page.locator('body')).not.toContainText('slow down')
})
