import { expect, test } from '@playwright/test'
import { verifyFromDemoInbox } from './util'

async function signUp(page: import('@playwright/test').Page, name: string) {
  await page.goto('/')
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(`${name.replace(/\W/g, '').toLowerCase()}${Date.now()}@example.com`)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
}

test('register → verify page → demo inbox link → email verified → Continue → dashboard', async ({ page }) => {
  await signUp(page, 'Vera Student')
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
  await expect(page.getByTestId('verify-email')).toContainText('@example.com')
  await expect(page.getByText('Demo inbox (no real email is sent)')).toBeVisible()
  // not verified yet: the check says so and the page stays
  await page.getByRole('button', { name: 'I’ve verified my email' }).click()
  await expect(page.getByText('Your email is not verified yet.')).toBeVisible()
  await verifyFromDemoInbox(page)
  await expect(page.getByRole('heading', { name: /Welcome, Vera Student/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /skill check/i }).first()).toBeVisible()
})

test('while unverified, protected pages show the Verify page; sign out still works', async ({ page }) => {
  await signUp(page, 'Una Student')
  for (const r of ['/#/', '/#/module/functions', '/#/labs', '/#/activity/1.1-E1', '/#/diagnostic', '/#/analytics', '/#/settings']) {
    await page.goto(r)
    await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
    await expect(page.getByRole('navigation')).toHaveCount(0) // no app shell, no data
  }
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible()
  await page.goto('/#/verify-email?token=garbled')
  await expect(page.getByRole('heading', { name: 'Link not valid' })).toBeVisible()
})
