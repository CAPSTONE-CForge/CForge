// Connectivity (item 12): Check My Skill while offline is kept on the device and checked once the connection is back.
import { expect, test } from './fixtures'
import { testBackend } from './testBackend'
import { ACT } from '../src/content/bank'
import { correctSubmission } from '../tests/support/replay'
import { registerNewStudent } from './util'

const API = 'http://localhost:5180' // the API-mode dev server (playwright.config.ts)
test.use({ baseURL: API })

test('offline: the submission waits on the device, then is checked once when the connection is back', async ({ page, context }) => {
  const api = await testBackend(context, API)
  api.add('ola@example.com', 'Ola Student', true)
  const sub = correctSubmission(ACT['1.1-E2'])
  if (sub.kind !== 'code') throw new Error('1.1-E2 should be a code activity')
  await api.saveDraft('ola@example.com', '1.1-E2', sub.code) // the student's earlier work
  await page.goto('/')
  await page.getByRole('tab', { name: 'Sign in' }).click()
  await page.getByLabel('Email').fill('ola@example.com')
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: /Welcome, Ola Student/ })).toBeVisible()
  await page.goto('/#/activity/1.1-E2')
  await expect(page.getByTestId('check-skill')).toBeEnabled()

  api.net.down = true
  await context.setOffline(true)
  await page.getByTestId('check-skill').click()
  await expect(page.getByText('Saved on this device', { exact: true })).toBeVisible()
  await expect(page.getByTestId('connection-bar')).toContainText('You are offline. Your code is saved on this device. 1 submission will be checked when the connection is back.')

  api.net.down = false
  await context.setOffline(false)
  await expect(page.getByText('Your saved submission was checked')).toBeVisible()
  await expect(page.getByText('1 of 1 passed. Open the activity to see the feedback.')).toBeVisible()
  await expect(page.getByTestId('connection-bar')).toHaveCount(0)
  expect(api.calls.filter((c) => c === 'POST /evaluations')).toHaveLength(1)
})

test('no server at start: the connection screen offers Retry, which opens the app once the server answers', async ({ page, api }) => {
  await registerNewStudent(page, 'Rey Student')
  api.net.down = true
  await page.reload()
  await expect(page.getByText('Can’t connect to the CForge server. Check your connection and try again.')).toBeVisible()
  api.net.down = false
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByRole('heading', { name: /Welcome, Rey Student/ })).toBeVisible()
})
