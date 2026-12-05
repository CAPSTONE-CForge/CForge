// Admin area: the menu follows the role the server returns; a student gets "no access" and no admin request is sent;
// a disabled account is signed out with a short reason.
import { test, expect } from './fixtures'
import { memoryApiOf } from './memoryApi'
import { registerNewStudent } from './util'
import type { Page } from '@playwright/test'

/** A student with real history (scenario C: seven objectives applied, then a 2.2 mistake), then a signed-in admin. */
async function classWithAdmin(page: Page) {
  const api = memoryApiOf(page.context())
  await registerNewStudent(page, 'Ben Student')
  await api.seed('C')
  await page.goto('/#/settings')
  await page.getByRole('button', { name: 'Sign out' }).first().click()
  await registerNewStudent(page, 'Ada Admin')
  api.makeAdmin()
  await page.reload()
  await expect(page.getByRole('group', { name: 'Admin' })).toBeVisible()
  return api
}

test('a student who opens #/admin sees no access, no Admin menu, and no admin request is sent', async ({ page }) => {
  const admin: string[] = []
  page.on('request', (r) => { if (r.url().includes('/api/v1/admin')) admin.push(r.url()) })
  await registerNewStudent(page)
  await expect(page.getByRole('group', { name: 'Admin' })).toHaveCount(0)
  await page.goto('/#/admin')
  await expect(page.getByRole('heading', { name: "You don't have access to this page" })).toBeVisible()
  await page.getByRole('link', { name: 'Go to the Dashboard' }).click()
  await expect(page.getByRole('heading', { name: /Welcome, / })).toBeVisible()
  await page.goto('/#/admin/users')
  await expect(page.getByTestId('no-access')).toBeVisible()
  expect(admin).toEqual([])
})

test('an admin (set in the database) sees the Admin menu', async ({ page }) => {
  await registerNewStudent(page, 'Ada Admin')
  memoryApiOf(page.context()).makeAdmin()
  await page.reload()
  const group = page.getByRole('group', { name: 'Admin' })
  await expect(group.getByRole('link', { name: 'Admin dashboard' })).toBeVisible()
  await group.getByRole('link', { name: 'Admin dashboard' }).click()
  await expect(page.getByRole('heading', { name: 'Admin dashboard', level: 1 })).toBeVisible()
})

test('a disabled account is signed out at its next request and cannot sign in again', async ({ page }) => {
  await registerNewStudent(page, 'Dee Student')
  const api = memoryApiOf(page.context())
  const email = api.services.db.requireStudent().email
  api.disableCurrent()
  // a request while the app is open
  await page.goto('/#/settings')
  await page.getByRole('button', { name: 'Edit name' }).click()
  await page.getByLabel('Name', { exact: true }).fill('Dee S')
  await page.getByRole('button', { name: 'Save name' }).click()
  await expect(page.getByRole('tab', { name: 'Sign in', selected: true })).toBeVisible()
  await expect(page.getByTestId('account-disabled')).toHaveText('This account has been disabled. Contact your instructor.')
  // signing in again is refused with the same reason, shown once
  await page.reload()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByTestId('account-disabled')).toBeVisible()
  await expect(page.getByText('This account has been disabled. Contact your instructor.')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: /Welcome, / })).toHaveCount(0)
})

test('admin dashboard: tiles, the six status names, weakest sub-skills and lowest success, from the server', async ({ page }) => {
  await classWithAdmin(page)
  await page.goto('/#/admin')
  const tiles = page.getByTestId('admin-tiles')
  await expect(tiles).toContainText('Students1accounts with the student role') // the admin is not counted
  await expect(tiles).toContainText('Active in the last 7 days1')
  await expect(tiles).toContainText('Verified1 of 1')
  const mix = page.getByTestId('status-mix')
  for (const name of ['Not Assessed', 'Needs Development', 'Developing', 'Applying Independently', 'Demonstrated Competency', 'Needs Reinforcement']) await expect(mix.getByText(name, { exact: true })).toBeVisible()
  await expect(mix).toContainText('1 student × 23 objectives')
  await expect(page.getByTestId('weak-subskills').getByText(/1 student$/)).not.toHaveCount(0)
  await expect(page.getByTestId('lowest-success').getByRole('row')).not.toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
  if (process.env.SHOTS) {
    await page.screenshot({ path: 'docs/ui/admin/dashboard-1280.png', fullPage: true })
    await page.setViewportSize({ width: 375, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    await page.screenshot({ path: 'docs/ui/admin/dashboard-375.png', fullPage: true })
  }
})

test('admin dashboard: a server failure shows the reason and Try again, never raw text', async ({ page }) => {
  await registerNewStudent(page, 'Ada Admin')
  memoryApiOf(page.context()).makeAdmin()
  await page.route('**/api/v1/admin/summary', (r) => r.fulfill({ status: 502, contentType: 'text/html', body: '<html>Bad gateway</html>' }))
  await page.goto('/#/admin')
  await page.reload() // the app reads the new role
  await expect(page.getByRole('alert')).toContainText('The server did not answer. Try again.')
  await expect(page.getByText('Bad gateway')).toHaveCount(0)
  await page.unroute('**/api/v1/admin/summary')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('No students yet.')).toBeVisible()
})
