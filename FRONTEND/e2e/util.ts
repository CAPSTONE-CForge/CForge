import { expect, test, type Page } from '@playwright/test'
import { ACT } from '../src/content/bank/index'
import { correctSubmission } from '../tests/support/replay'
import type { CaseId } from '../tests/support/learner-cases'
import { apiFor } from './testBackend'

const backend = (page: Page) => apiFor(page.context(), test.info().project.use.baseURL!)

/** Sign up through the UI, then open the emailed verification link: the Dashboard opens. Returns the email. */
export async function registerNewStudent(page: Page, name = 'Ana Student') {
  const api = await backend(page)
  const email = `${name.replace(/\W/g, '').toLowerCase()}${Date.now()}@example.com`
  await page.goto('/')
  await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
  await page.goto(api.linkFor(email))
  await expect(page.getByRole('heading', { name: new RegExp(`Welcome, ${name}`) })).toBeVisible()
  api.current.email = email
  return email
}

/** Give the signed-in student the history of a scripted learner case (tests/support/learner-cases), then open where it ends. */
export async function startCase(page: Page, id: CaseId) {
  const api = await backend(page)
  const route = await api.seed(api.current.email, id)
  await page.goto(`/#${route}`)
  await page.reload() // the app loads the new history from the server
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
  return route
}

export const currentActivity = (page: Page) => decodeURIComponent(/#\/activity\/([^?]+)/.exec(page.url())![1])

/** Enter the correct answer for the activity on screen, through the UI, and check it. */
export async function solveCurrent(page: Page) {
  const id = currentActivity(page)
  const sub = correctSubmission(ACT[id])
  if (sub.kind === 'code') {
    await page.locator('.cm-content').fill(sub.code)
    await page.getByTestId('check-skill').click()
  } else if (sub.kind === 'trace') {
    await page.getByLabel(/Your predicted output/).fill(sub.lines.join('\n'))
    await page.getByTestId('check-skill').click()
  } else if (sub.kind === 'memory') {
    for (const [name, v] of Object.entries(sub.cells)) await page.getByLabel(new RegExp(`^value of ${name.replace(/[*[\]().]/g, '\\$&')} `)).fill(v)
    await page.getByRole('button', { name: 'Check My Skill' }).click()
  } else {
    const pieces = page.getByRole('group', { name: 'Available pieces' })
    for (const tok of sub.tokens) await pieces.getByRole('button', { name: tok, exact: true, disabled: false }).first().click()
    await page.getByRole('button', { name: 'Check My Skill' }).click()
  }
  await expect(page.getByTestId('feedback')).toContainText(/Skill shown independently|Passed with guidance/)
}
