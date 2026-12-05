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
  // no admin data and no admin page code (dev server: src/pages/admin/…; build: an Admin-… chunk)
  page.on('request', (r) => { if (/\/api\/v1\/admin|\/pages\/admin\/|\/Admin-[^/]*\.js/.test(r.url())) admin.push(r.url()) })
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

test('users: search, filters and paging come from the server; the activity log lists admin actions', async ({ page }) => {
  const api = await classWithAdmin(page)
  for (let i = 1; i <= 21; i++) await api.addAccount(`Zed Student ${String(i).padStart(2, '0')}`, `zed${i}@example.com`)
  await page.goto('/#/admin')
  await page.getByRole('group', { name: 'Admin' }).getByRole('link', { name: 'Users' }).click()
  const table = page.getByTestId('user-table')
  await expect(page.getByText('Showing 1–20 of 23 users')).toBeVisible()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.getByText('Showing 21–23 of 23 users')).toBeVisible()
  await page.getByLabel('Search users').fill('ben')
  await expect(table.getByRole('row')).toHaveCount(2) // header and Ben
  await expect(table).toContainText('Ben Student')
  await expect(table).toContainText('7 of 23 at Applying or higher')
  await page.getByLabel('Search users').fill('')
  await page.getByLabel('Role').selectOption('admin')
  await expect(table.getByRole('row')).toHaveCount(2)
  await expect(table).toContainText('Ada Admin')
  await page.getByLabel('Search users').fill('nobody')
  await page.getByRole('button', { name: 'Clear search and filters' }).click()
  await expect(page.getByText('Showing 1–20 of 23 users')).toBeVisible()
  await page.getByRole('tab', { name: 'Activity log' }).click()
  await expect(page.getByText('No admin actions yet.')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
})

test('user detail: progress, attempts and hints; role change and disable need a confirm and are logged; own account is protected', async ({ page }) => {
  await classWithAdmin(page)
  await page.goto('/#/admin/users')
  await page.getByLabel('Search users').fill('ben')
  await page.getByRole('link', { name: 'Ben Student' }).click()
  await expect(page.getByRole('heading', { name: 'Ben Student', level: 1 })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Progress per module' })).toContainText('Applying Independently')
  await expect(page.getByTestId('recent-attempts')).toContainText('Send the Address')
  await expect(page.getByTestId('hints-used')).toHaveText('0')
  await expect(page.locator('body')).not.toContainText('password123')

  // Make admin: Cancel changes nothing; the named button does it
  await page.getByTestId('action-role').click()
  await expect(page.getByRole('dialog')).toContainText('Make Ben Student an admin?')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByTestId('action-role')).toHaveText('Make admin')
  await page.getByTestId('action-role').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Make admin' }).click()
  await expect(page.getByTestId('action-role')).toHaveText('Remove admin role')
  await expect(page.getByRole('heading', { name: 'Ben Student', level: 1 })).toBeVisible()

  // Disable, then enable
  await page.getByTestId('action-disable').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Disable account' }).click()
  await expect(page.getByTestId('action-disable')).toHaveText('Enable account')
  await page.getByTestId('action-disable').click()
  await expect(page.getByTestId('action-disable')).toHaveText('Disable account')

  await page.getByTestId('action-reset').click()
  await expect(page.getByText('A password reset link was sent to')).toBeVisible()
  const log = page.getByTestId('audit-log')
  await expect(log.getByRole('listitem')).toHaveCount(4)
  await expect(log.getByRole('listitem').nth(0)).toContainText('Ada Admin sent Ben Student a password reset link')
  await expect(log).toContainText('Ada Admin changed the role of Ben Student from Student to Admin')
  await expect(log).toContainText('Ada Admin disabled the account of Ben Student')
  await expect(log).not.toContainText(/token|https?:/)

  // the admin's own account: disable and demote are off, with the reason
  await page.goto('/#/admin/users')
  await page.getByLabel('Search users').fill('ada')
  await page.getByRole('link', { name: 'Ada Admin' }).click()
  await expect(page.getByTestId('action-disable')).toBeDisabled()
  await expect(page.getByText("You can't disable your own account.")).toBeVisible()
  await expect(page.getByTestId('action-role')).toBeDisabled()
  await expect(page.getByText("You can't remove your own admin role.")).toBeVisible()
  await expect(page.getByTestId('action-delete')).toBeDisabled()
  if (process.env.SHOTS) {
    await page.goto('/#/admin/users')
    await page.getByLabel('Search users').fill('ben')
    await page.getByRole('link', { name: 'Ben Student' }).click()
    await expect(page.getByTestId('recent-attempts')).toBeVisible()
    await page.screenshot({ path: 'docs/ui/admin/user-1280.png', fullPage: true })
    await page.setViewportSize({ width: 375, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
    await page.screenshot({ path: 'docs/ui/admin/user-375.png', fullPage: true })
  }
})

test('hard delete needs the user\'s email typed exactly; the user is gone and the log keeps the entry', async ({ page }) => {
  const api = await classWithAdmin(page)
  await api.addAccount('Cy Student', 'cy@example.com')
  await page.goto('/#/admin/users')
  await page.getByLabel('Search users').fill('cy')
  await page.getByRole('link', { name: 'Cy Student' }).click()
  await page.getByTestId('action-delete').click()
  const dialog = page.getByRole('dialog', { name: 'Delete account' })
  const confirm = dialog.getByRole('button', { name: 'Delete account' })
  await expect(confirm).toBeDisabled()
  await dialog.getByLabel('Type cy@example.com to confirm').fill('cy@example.co')
  await expect(confirm).toBeDisabled()
  await dialog.getByLabel('Type cy@example.com to confirm').fill('cy@example.com')
  await confirm.click()
  await expect(page.getByRole('heading', { name: 'Users', level: 1 })).toBeVisible()
  await page.getByRole('tab', { name: 'Activity log' }).click()
  await expect(page.getByTestId('audit-log')).toContainText('Ada Admin deleted the account of Cy Student')
  await page.getByRole('tab', { name: 'Users' }).click()
  await page.getByLabel('Search users').fill('cy')
  await expect(page.getByText('No users match this search and these filters.')).toBeVisible()
  if (process.env.SHOTS) {
    await page.getByRole('button', { name: 'Clear search and filters' }).click()
    await expect(page.getByTestId('user-table')).toBeVisible()
    await page.screenshot({ path: 'docs/ui/admin/users-1280.png', fullPage: true })
    await page.setViewportSize({ width: 375, height: 800 })
    await page.screenshot({ path: 'docs/ui/admin/users-375.png', fullPage: true })
  }
})
