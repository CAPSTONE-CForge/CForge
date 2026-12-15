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
    await page.goto('/#/login')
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

  const askForReset = async (page: Page, email: string) => {
    await page.goto('/#/forgot-password')
    await page.getByLabel('Email').fill(email)
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  }
  const choose = async (page: Page, password: string) => {
    await page.getByLabel('New password', { exact: true }).fill(password)
    await page.getByLabel('Confirm new password').fill(password)
    await page.getByRole('button', { name: 'Save new password' }).click()
  }
  const dashboard = (page: Page, name: string, timeout?: number) => expect(page.getByRole('heading', { name: new RegExp(`Welcome, ${name}`) })).toBeVisible({ timeout })

  test('same tab: the link sets a new password and signs the student in, straight to the Dashboard', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    api.add('mia@example.com', 'Mia Student', true)
    await page.goto('/#/login')
    await page.getByRole('tab', { name: 'Sign in' }).click()
    await page.getByRole('button', { name: 'Forgot password?' }).click()
    await page.getByLabel('Email').fill('mia@example.com')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByText(/If an account uses mia@example.com, we sent it a link/)).toBeVisible()
    await expect(page.getByText(/this page continues by itself once your password is changed/)).toBeVisible()

    await page.goto(api.resetLinkFor('mia@example.com'))
    await page.getByLabel('New password', { exact: true }).fill('fresh-pass1')
    await page.getByLabel('Confirm new password').fill('fresh-pass2')
    await page.getByRole('button', { name: 'Save new password' }).click()
    await expect(page.getByText('Enter the same password again.')).toBeVisible()
    await page.getByLabel('Confirm new password').fill('fresh-pass1')
    await page.getByRole('button', { name: 'Save new password' }).click()

    await dashboard(page, 'Mia Student')
    await expect(page.getByText('Password changed. You are signed in.')).toBeVisible()
    expect(new URL(page.url()).hash).toBe('#/')

    // the new password is the one that works from now on
    await page.goto('/#/settings')
    await page.getByRole('button', { name: 'Sign out' }).first().click()
    await signIn(page, 'mia@example.com', 'fresh-pass1')
    await expect(page.getByRole('button', { name: 'Account menu' })).toContainText('Mia Student') // signed in with the new password
  })

  test('same browser, link opened in a new tab: the waiting tab goes to the Dashboard, the link tab only confirms', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    api.add('dev@example.com', 'Dev Student', true)
    await askForReset(page, 'dev@example.com')
    const other = await context.newPage() // the email client opens the link in a new tab
    await other.goto(api.resetLinkFor('dev@example.com'))
    await choose(other, 'fresh-pass1')
    await expect(other.getByRole('heading', { name: 'Password Changed Successfully!' })).toBeVisible()
    await expect(other.getByText('Go back to the CForge tab where you asked for the reset: you are signed in there and your dashboard is open.')).toBeVisible()
    await dashboard(page, 'Dev Student', 3000) // well before the next 5 s poll: the tabs told each other
    await expect(page.getByText('Password changed. You are signed in.')).toBeVisible()
    await expect(other.getByRole('heading', { name: /Welcome, / })).toHaveCount(0) // no second Dashboard
  })

  test('same browser, waiting tab closed: the link tab continues to the Dashboard itself', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    api.add('ida@example.com', 'Ida Student', true)
    await askForReset(page, 'ida@example.com')
    const link = api.resetLinkFor('ida@example.com')
    const other = await context.newPage()
    await page.close()
    await other.goto(link)
    await choose(other, 'fresh-pass1')
    await dashboard(other, 'Ida Student')
  })

  test('cross-device: asked on the PC, reset on the phone: the phone signs nobody in, the PC opens sign-in by itself with the email filled in', async ({ page, context, browser }) => {
    const api = await fakeApi(context, API)
    api.add('pia@example.com', 'Pia Student', true)
    await askForReset(page, 'pia@example.com') // the PC waits
    const phoneContext = await browser.newContext({ baseURL: API })
    await api.attach(phoneContext)
    const phone = await phoneContext.newPage()
    await phone.goto(api.resetLinkFor('pia@example.com'))
    await choose(phone, 'fresh-pass1')
    await expect(phone.getByRole('heading', { name: 'Password Changed Successfully!' })).toBeVisible()
    await expect(phone.getByText(/Please return to the computer where you asked for the reset: it will ask you to sign in with your new password./)).toBeVisible()
    await expect(phone.getByRole('heading', { name: /Welcome, / })).toHaveCount(0)

    // the PC notices by itself (polling), and is not signed in: the reset link proves nothing about who asked
    await expect(page.getByText('Your password was changed. Sign in with your new password.')).toBeVisible({ timeout: 12_000 })
    await expect(page.getByRole('tab', { name: 'Sign in' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByLabel('Email')).toHaveValue('pia@example.com')
    expect(api.calls).toContain('POST /auth/password/reset-status')
    await page.getByLabel('Password', { exact: true }).fill('fresh-pass1')
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
    await dashboard(page, 'Pia Student')

    await phone.goto('/#/login')
    await expect(phone.getByRole('tab', { name: 'Create account' })).toBeVisible() // the phone was never signed in
    await phoneContext.close()
  })

  test('an older server that always returns a session still signs in the browser that opened the link', async ({ page, context }) => {
    const api = await fakeApi(context, API, { sessionOnReset: true })
    api.add('noa@example.com', 'Noa Student', true)
    await page.goto(api.issueResetLink('noa@example.com')) // never asked in this browser
    await choose(page, 'fresh-pass1')
    await dashboard(page, 'Noa Student')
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
    await expect(page.getByText(/If an account uses nobody@example.com/)).toBeVisible() // the open request is picked up again
    await page.getByRole('button', { name: 'Use a different email' }).click()
    await page.getByLabel('Email').fill('noa@example.com')
    await page.getByRole('button', { name: 'Send reset link' }).click()
    await expect(page.getByText(/If an account uses noa@example.com/)).toBeVisible()
    const link = api.resetLinkFor('noa@example.com')
    api.expireResetLinks('noa@example.com')
    await page.goto(link)
    await choose(page, 'fresh-pass1')
    await expect(page.getByRole('heading', { name: 'Link expired' })).toBeVisible()
    await page.getByRole('button', { name: 'Ask for a new link' }).click()
    await expect(page.getByRole('heading', { name: 'Reset your password' })).toBeVisible()

    await page.goto('/#/reset-password?token=garbled')
    await choose(page, 'fresh-pass1')
    await expect(page.getByRole('heading', { name: 'Link not valid' })).toBeVisible()
  })

  test('a signed-in student changes the name and password against the server', async ({ page, context }) => {
    const api = await fakeApi(context, API)
    api.add('kai@example.com', 'Kai Student', true)
    await page.goto('/#/login')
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
