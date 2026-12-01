// The AI tutor in API mode (item 13): AI text is labelled, a busy server (429) shows when to ask again.
import { expect, test } from './fixtures'
import { fakeApi } from './fakeApi'

const API = 'http://localhost:5180' // the API-mode dev server (playwright.config.ts)
test.use({ baseURL: API })

test('AI-written hints and answers are labelled; a busy tutor says when to ask again', async ({ page, context }) => {
  const api = await fakeApi(context, API)
  api.tutor.ai = true // the server answers with a language model
  api.add('tia@example.com', 'Tia Student', true)
  await page.goto('/')
  await page.getByRole('tab', { name: 'Sign in' }).click()
  await page.getByLabel('Email').fill('tia@example.com')
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: /Welcome, Tia Student/ })).toBeVisible()

  await page.goto('/#/activity/1.1-E2') // an Easy activity of the first objective
  await page.getByRole('tab', { name: /tutor/i }).click()
  await page.getByRole('button', { name: /Open level 1 hint/ }).click()
  await expect(page.getByText('Read the line where the function is called.')).toBeVisible()
  await expect(page.getByText(/AI-generated\. It can be wrong/)).toHaveCount(1)

  await page.getByRole('button', { name: 'What is happening now?' }).click()
  await expect(page.getByText('Look at the frame of the function that is running now.')).toBeVisible()
  await expect(page.getByText(/AI-generated\. It can be wrong/)).toHaveCount(2)

  api.tutor.busy = true
  await page.getByRole('button', { name: 'Why did this change?' }).click()
  await expect(page.getByText(/The tutor is busy\. You can ask again in \d+ s\./)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Why did this change?' })).toBeDisabled()
})
