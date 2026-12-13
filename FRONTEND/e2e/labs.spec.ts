// Laboratories (FR-PG-02, FR-PG-04, D1): prepared simulations only, a recorded prediction, and the SO 1.2 experiment.
import { expect, test } from './fixtures'
import { registerNewStudent } from './util'

test('a laboratory runs only its prepared program and records the prediction made before the first run', async ({ page }) => {
  await registerNewStudent(page, 'Lab Student')
  await page.goto('/#/labs/functions/body')
  await expect(page.getByRole('heading', { level: 1, name: 'Fill in the function body' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'SO 1.2 · Function Definition and Implementation' })).toBeVisible()
  await expect(page.getByTestId('lab-code-note')).toHaveText('Example program')
  await expect(page.getByRole('heading', { name: 'Nothing has run yet' })).toBeVisible()
  await expect(page.getByTestId('step-count')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit the code freely' })).toHaveCount(0)
  await expect(page.locator('section[aria-label="Code"] .cm-content')).toHaveAttribute('contenteditable', 'false') // a laboratory's code is read only

  await page.getByRole('button', { name: 'What to observe · Predict first' }).click()
  await page.getByPlaceholder('Your prediction (optional, saved as practice)').fill('it prints 8')
  const sent = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/progress/events') && (r.postData() ?? '').includes('lab_run'))
  await page.getByRole('button', { name: 'Run experiment' }).click()
  const body = JSON.parse((await sent).postData()!)
  expect(body.events[0]).toMatchObject({ type: 'lab_run', payload: { module: 'functions', experimentId: 'body', prediction: 'it prints 8' } })
  await expect(page.getByTestId('lab-predict-yours')).toContainText('it prints 8')
  await expect(page.getByTestId('lab-predict-answer')).toContainText('main prints 8')

  // learn by breaking: a path without a return is reported, and the simulation stays defined
  await page.getByLabel('Body of bigger()').selectOption('missing')
  await page.getByRole('button', { name: 'Last step' }).first().click()
  await expect(page.getByText(/control reaches the end of non-void function 'bigger'/)).toBeVisible()
})

test('laboratory playback and console precede the memory view', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/labs/pointers/arith')
  await page.getByRole('button', { name: 'Run experiment' }).click()
  const toolbar = page.getByTestId('lab-playback')
  await expect(toolbar.getByRole('slider')).toHaveAttribute('aria-valuetext', /^Step 1 of \d+, line \d+$/)
  await expect(page.getByTestId('lab-console')).toHaveText('(nothing printed yet)')
  const order = await page.locator('section[aria-label="Execution and memory"]').evaluate((el) => {
    const controls = el.querySelector('[data-testid="lab-playback"]')!
    const console = el.querySelector('[data-testid="execution-console-panel"]')!
    const memory = el.querySelector('[data-testid="function-transition"]')!
    return !!(controls.compareDocumentPosition(console) & Node.DOCUMENT_POSITION_FOLLOWING) &&
      !!(console.compareDocumentPosition(memory) & Node.DOCUMENT_POSITION_FOLLOWING)
  })
  expect(order).toBe(true)
  await toolbar.getByRole('button', { name: 'Last step' }).click()
  await expect(page.getByTestId('lab-console')).toContainText('a[2] via pointer = 30')
  await toolbar.getByRole('button', { name: 'First step' }).click()
  await expect(page.getByTestId('lab-console')).toHaveText('(nothing printed yet)')
})
