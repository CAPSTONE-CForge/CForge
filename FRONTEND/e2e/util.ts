import { expect, type Page } from '@playwright/test'
import { ACT } from '../src/content/bank/index'
import { correctSubmission } from '../src/demo/replay'

export async function registerNewStudent(page: Page, name = 'Ana Student') {
  await page.goto('/')
  await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(`${name.replace(/\W/g, '').toLowerCase()}${Date.now()}@example.com`)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await verifyFromDemoInbox(page)
  await expect(page.getByRole('heading', { name: new RegExp(`Welcome, ${name}`) })).toBeVisible()
}

/** A new account must verify its email first: open the link from the demo inbox, then continue to the dashboard. */
export async function verifyFromDemoInbox(page: Page) {
  await expect(page.getByRole('heading', { name: 'Verify your email address' })).toBeVisible()
  await page.getByRole('link', { name: 'Open the verification link' }).click()
  await expect(page.getByRole('heading', { name: 'Email verified' })).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
}

/** Launch a demo scenario from Settings (it replays real submissions) and wait for its activity. */
export async function launchDemo(page: Page, id: 'A' | 'B' | 'C' | 'D' | 'E', route: RegExp = /#\/activity\/2\.2-E1$/) {
  await page.goto('/#/settings')
  await page.getByTestId(`launch-demo-${id}`).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page).toHaveURL(route, { timeout: 90_000 })
  await expect(page.getByText('Demo data — simulated student', { exact: false }).first()).toBeVisible()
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
