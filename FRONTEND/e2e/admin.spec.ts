// Admin area: the menu follows the role the server returns; a student gets "no access" and no admin request is sent;
// a disabled account is signed out with a short reason.
import { test, expect } from './fixtures'
import { memoryApiOf } from './memoryApi'
import { registerNewStudent } from './util'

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
