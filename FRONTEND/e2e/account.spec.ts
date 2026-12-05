// Password and profile (item 3): confirm password, edit name, change password; forgot and reset (scripted server, fakeApi.ts).
import { expect, test, type Page } from './fixtures'
import { fakeApi } from './fakeApi'
import { registerNewStudent } from './util'

const API = 'http://localhost:5180' // the API-mode dev server (playwright.config.ts)

async function signIn(page: Page, email: string, password: string) {
  await page.getByRole('tab', { name: 'Sign in' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
}

test.describe('profile', () => {
  test('sign-up asks for the password twice', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('tab', { name: 'Create account' }).click()
    await page.getByLabel('Name').fill('Rio Student')
    await page.getByLabel('Email').fill(`rio${Date.now()}@example.com`)
    await page.getByLabel('Password', { exact: true }).fill('password123')
    await page.getByLabel('Confirm password').fill('password124')
    await page.getByRole('button', { name: 'Create my account' }).click()
    await expect(page.getByText('Enter the same password again.')).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible() // still on the form
    await expect(page.getByRole('button', { name: 'Forgot password?' })).toHaveCount(0) // offered on the Sign in tab only
  })

  test('edit the name and change the password in Settings, then sign in with the new password', async ({ page }) => {
    await registerNewStudent(page, 'Lia Student')
    await page.goto('/#/settings')
    const email = (await page.locator('dt:text-is("Email") + dd').textContent())!.trim()
    await page.getByRole('button', { name: 'Edit name' }).click()
    await page.getByLabel('Name', { exact: true }).fill('Lia Santos')
    await page.getByRole('button', { name: 'Save name' }).click()
    await expect(page.getByText('Name saved')).toBeVisible()
    await expect(page.locator('dt:text-is("Name") + dd')).toContainText('Lia Santos')

    await page.getByRole('button', { name: 'Change password' }).click()
    const form = page.getByRole('form', { name: 'Change password' })
    await form.getByLabel('Current password').fill('wrong-password')
    await form.getByLabel('New password', { exact: true }).fill('newpass123')
    await form.getByLabel('Confirm new password').fill('newpass123')
    await form.getByRole('button', { name: 'Save new password' }).click()
    await expect(form.getByText('Your current password is not correct.')).toBeVisible()
    await form.getByLabel('Current password').fill('password123')
    await form.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByText('Password changed')).toBeVisible()

    await page.getByRole('button', { name: 'Sign out' }).first().click()
    await signIn(page, email, 'password123')
    await expect(page.getByText('The email or password is not correct.')).toBeVisible()
    await page.getByLabel('Password', { exact: true }).fill('newpass123')
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('button', { name: 'Account menu' })).toContainText('Lia Santos') // signed in, with the new name
  })
})

test.describe('forgot and reset', () => {
  test.use({ baseURL: API })

  test('forgot password: the link sets a new password and signs the student in, straight to the Dashboard', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    api.add('mia@example.com', 'Mia Student', true)
    await page.goto('/')
    await page.getByRole('tab', { name: 'Sign in' }).click()
    await page.getByRole('button', { name: 'Forgot password?' }).click()
    await page.getByLabel('Email').fill('mia@example.com')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByText(/If an account uses mia@example.com, we sent it a link/)).toBeVisible()

    await page.goto(api.resetLinkFor('mia@example.com'))
    await page.getByLabel('New password', { exact: true }).fill('fresh-pass1')
    await page.getByLabel('Confirm new password').fill('fresh-pass2')
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByText('Enter the same password again.')).toBeVisible()
    await page.getByLabel('Confirm new password').fill('fresh-pass1')
    await page.getByRole('button', { name: 'Save new password' }).click()

    await expect(page.getByRole('heading', { name: /Welcome, Mia Student/ })).toBeVisible()
    await expect(page.getByText('Password changed. You are signed in.')).toBeVisible()
    expect(new URL(page.url()).hash).toBe('#/')

    // the new password is the one that works from now on
    await page.goto('/#/settings')
    await page.getByRole('button', { name: 'Sign out' }).first().click()
    await signIn(page, 'mia@example.com', 'fresh-pass1')
    await expect(page.getByRole('button', { name: 'Account menu' })).toContainText('Mia Student') // signed in with the new password
  })

  test('a server that returns no session after the reset: the sign-in page says the password changed', async ({ page, context }) => {
    const api = await fakeApi(context, API, { sessionOnReset: false })
    api.add('noa@example.com', 'Noa Student', true)
    await page.goto('/#/forgot-password')
    await page.getByLabel('Email').fill('noa@example.com')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByText(/we sent it a link/)).toBeVisible()
    await page.goto(api.resetLinkFor('noa@example.com'))
    await page.getByLabel('New password', { exact: true }).fill('fresh-pass1')
    await page.getByLabel('Confirm new password').fill('fresh-pass1')
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByText('Password changed. Sign in with your new password.')).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Sign in' })).toHaveAttribute('aria-selected', 'true')
  })

  test('an unknown email gets the same answer; used and expired links explain and offer a new one', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    api.add('noa@example.com', 'Noa Student', true)
    await page.goto('/#/forgot-password')
    await page.getByLabel('Email').fill('nobody@example.com')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByText(/If an account uses nobody@example.com, we sent it a link/)).toBeVisible()

    await page.getByRole('button', { name: 'Back to sign in' }).click()
    await page.getByRole('tab', { name: 'Sign in' }).click()
    await page.getByRole('button', { name: 'Forgot password?' }).click()
    await page.getByLabel('Email').fill('noa@example.com')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByText(/If an account uses noa@example.com/)).toBeVisible()
    const link = api.resetLinkFor('noa@example.com')
    api.expireResetLinks('noa@example.com')
    await page.goto(link)
    await page.getByLabel('New password', { exact: true }).fill('fresh-pass1')
    await page.getByLabel('Confirm new password').fill('fresh-pass1')
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByRole('heading', { name: 'Link expired' })).toBeVisible()
    await page.getByRole('button', { name: 'Ask for a new link' }).click()
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()

    await page.goto('/#/reset-password?token=garbled')
    await page.getByLabel('New password', { exact: true }).fill('fresh-pass1')
    await page.getByLabel('Confirm new password').fill('fresh-pass1')
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByRole('heading', { name: 'Link not valid' })).toBeVisible()
  })

  test('a signed-in student changes the name and password against the server', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    api.add('kai@example.com', 'Kai Student', true)
    await page.goto('/')
    await signIn(page, 'kai@example.com', 'password123')
    await page.goto('/#/settings')
    await page.getByRole('button', { name: 'Edit name' }).click()
    await page.getByLabel('Name', { exact: true }).fill('Kai Reyes')
    await page.getByRole('button', { name: 'Save name' }).click()
    await expect(page.locator('dt:text-is("Name") + dd')).toContainText('Kai Reyes')
    await page.getByRole('button', { name: 'Change password' }).click()
    const form = page.getByRole('form', { name: 'Change password' })
    await form.getByLabel('Current password').fill('nope-nope')
    await form.getByLabel('New password', { exact: true }).fill('newpass123')
    await form.getByLabel('Confirm new password').fill('newpass123')
    await form.getByRole('button', { name: 'Save new password' }).click()
    await expect(form.getByText('Your current password is not correct.')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible() // a wrong password does not sign the student out
    expect(api.calls).toContain('PATCH /me')
  })
})
