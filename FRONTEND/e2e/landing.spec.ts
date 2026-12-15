import { expect, test } from './fixtures'

// The public front page at #/: its links lead to the sign-in form; signed-in students never see it.
test('the front page leads to sign-in and sign-up, and a signed-in student goes past it', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /Learn C by watching it run/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'What CForge does' })).toBeVisible()
  await expect(page.getByRole('tab')).toHaveCount(0) // no form on the front page

  // Log in (top right) opens the form on Sign in
  await page.getByRole('banner').getByRole('link', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/#\/login$/)
  await expect(page.getByRole('tab', { name: 'Sign in' })).toHaveAttribute('aria-selected', 'true')
  // the brand leads back to the front page
  await page.getByRole('link', { name: 'CForge home' }).click()
  await expect(page.getByRole('heading', { level: 1, name: /Learn C by watching it run/ })).toBeVisible()

  // Get started opens the form on Create account; the new account lands on the Dashboard at #/
  await page.getByRole('link', { name: 'Get started' }).click()
  await expect(page).toHaveURL(/#\/register$/)
  await expect(page.getByRole('tab', { name: 'Create account' })).toHaveAttribute('aria-selected', 'true')
  await page.getByLabel('Name').fill('Lena Student')
  await page.getByLabel('Email').fill(`lena${Date.now()}@example.com`)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page.getByRole('heading', { name: /Welcome, Lena Student/ })).toBeVisible()
  await expect(page).toHaveURL(/#\/$/)

  // signed in, the sign-in address goes to the Dashboard
  await page.goto('/#/login')
  await expect(page.getByRole('heading', { name: /Welcome, Lena Student/ })).toBeVisible()
  await expect(page).toHaveURL(/#\/$/)

  // signing out shows the sign-in form, not the front page
  await page.getByRole('button', { name: 'Account menu' }).filter({ visible: true }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('tab', { name: 'Sign in' })).toBeVisible()
  await expect(page).toHaveURL(/#\/login$/)

  // signed out, a deep link still asks to sign in first
  await page.goto('/#/analytics')
  await expect(page.getByRole('tab', { name: 'Sign in' })).toBeVisible()
})
