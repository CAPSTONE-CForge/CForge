import { expect, type Page } from '@playwright/test'
import { ACT } from '../src/content/bank/index'
import { correctSubmission } from '../tests/support/replay'
import type { ScenarioId } from '../tests/support/scenarios'
import { memoryApiOf } from './memoryApi'

export async function registerNewStudent(page: Page, name = 'Ana Student') {
  await page.goto('/#/login')
  await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible()
  await page.getByRole('tab', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(`${name.replace(/\W/g, '').toLowerCase()}${Date.now()}@example.com`)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  // the in-memory test server sends no email, so a new account goes straight to the Dashboard
  await expect(page.getByRole('heading', { name: new RegExp(`Welcome, ${name}`) })).toBeVisible()
}

/** Build a test scenario's history for the signed-in student (server side, by replaying real submissions), then open it. */
export async function seedScenario(page: Page, id: ScenarioId, route: RegExp = /#\/activity\/2\.2-E1$/) {
  const to = await memoryApiOf(page.context()).seed(id)
  await page.goto(`/#${to}`)
  await page.reload() // the app loads the new history
  await expect(page).toHaveURL(route)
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
  await expect(page.getByTestId('feedback')).toContainText(/Skill shown independently|Passed with help/)
}

/** A student with independent and guided passes and repeated mistakes: scenario B, then 1.4-E1 passed with a hint. */
export async function seedMixedStudent(page: Page) {
  await seedScenario(page, 'B', /#\/so\/1\.4$/)
  await page.goto('/#/activity/1.4-E1')
  await page.getByRole('button', { name: 'Tutor', exact: true }).click()
  await page.getByRole('button', { name: /Open level 1 hint/ }).click()
  await expect(page.getByRole('button', { name: /Open level 1 hint/ })).toHaveCount(0)
  await solveCurrent(page)
}
