// One click-through of the main flows on the in-memory test server, recording what each page does (not how it looks):
// where its links go, which statuses and numbers it shows, which buttons are disabled, and the feedback texts.
// Run with FLOWS_DIR=<folder>; run it on two builds and compare the flows-*.json files.
import { mkdirSync, writeFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { test } from '../e2e/fixtures'
import { seedScenario, solveCurrent } from '../e2e/util'

const dir = process.env.FLOWS_DIR ?? 'flows-out'
mkdirSync(dir, { recursive: true })

async function snap(page: Page, name: string, log: Record<string, unknown>, errors: string[]) {
  await page.waitForTimeout(600)
  await page.evaluate(() => document.fonts.ready)
  log[name] = await page.evaluate(() => {
    const main = document.querySelector('main') ?? document.body
    const txt = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim()
    const statuses: Record<string, number> = {}
    for (const e of main.querySelectorAll('[data-status]')) { const k = e.getAttribute('data-status')!; statuses[k] = (statuses[k] ?? 0) + 1 }
    return {
      url: location.hash,
      h1: txt(document.querySelector('h1')).slice(0, 90),
      statuses,
      links: [...new Set([...main.querySelectorAll('a[href^="#/"]')].map((a) => a.getAttribute('href')))].sort(),
      numbers: Object.fromEntries(['stat-objectives', 'stat-activities'].map((t) => [t, txt(document.querySelector(`[data-testid="${t}"]`))]).filter(([, v]) => v)),
      disabled: [...main.querySelectorAll('button:disabled')].map(txt).filter(Boolean).sort(),
      primary: [...main.querySelectorAll('.btn-primary')].map(txt),
    }
  })
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true })
  log[name + ':consoleErrors'] = errors.splice(0).length
}

const watch = (page: Page) => { const errors: string[] = []; page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) }); return errors }

test('new student: sign up, skill check, practice, analytics, settings, sign out and in', async ({ page }) => {
  const log: Record<string, unknown> = {}
  const errors = watch(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  const email = `flows${Date.now()}@example.com`
  await page.goto('/#/login')
  await page.getByRole('tab', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Flow Student')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page.getByRole('heading', { name: /Welcome, Flow Student/ })).toBeVisible()
  await snap(page, 'a1-dashboard-new', log, errors)
  await page.goto('/#/diagnostic')
  await snap(page, 'a2-diagnostic-intro', log, errors)
  await page.getByRole('button', { name: 'Begin' }).click()
  await snap(page, 'a3-diagnostic-first-item', log, errors)
  await page.goto('/#/path')
  await snap(page, 'a4-path-new', log, errors)
  await page.goto('/#/activity/1.1-M3')
  await page.locator('.cm-content').fill('#include <stdio.h>\nint area(int w, int h);\nint main(void) {\n    printf("%d %d\\n", area(6, 3));\n    return 0;\n}\nint area(int w, int h) {\n    return w * h;\n}')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('feedback')).toBeVisible()
  log['a5-failed-check'] = {
    banner: await page.getByTestId('feedback-banner').textContent(),
    reasonShown: await page.getByTestId('diagnosis-reason').count(),
    reason: await page.getByTestId('diagnosis-reason').allTextContents(),
    subSkills: (await page.getByTestId('by-subskill').textContent())?.replace(/\s+/g, ' '),
    footer: (await page.getByTestId('check-skill').locator('xpath=..').textContent())?.replace(/\s+/g, ' '),
  }
  await snap(page, 'a5-activity-failed', log, errors)
  await solveCurrent(page)
  log['a6-passed'] = { banner: await page.getByTestId('feedback-banner').textContent(), feedback: (await page.getByTestId('feedback').textContent())?.replace(/\s+/g, ' ') }
  await snap(page, 'a6-activity-passed', log, errors)
  await page.goto('/#/')
  await snap(page, 'a7-dashboard-after-pass', log, errors)
  await page.goto('/#/analytics')
  await snap(page, 'a8-analytics', log, errors)
  await page.goto('/#/settings')
  await snap(page, 'a9-settings', log, errors)
  await page.getByRole('button', { name: 'Sign out' }).first().click()
  await expect(page.getByRole('tab', { name: 'Sign in' })).toBeVisible()
  await snap(page, 'a10-signed-out', log, errors)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByRole('button', { name: 'Sign in' }).last().click()
  await expect(page.getByRole('heading', { name: /Welcome/ })).toBeVisible()
  await snap(page, 'a11-signed-in-again', log, errors)
  writeFileSync(`${dir}/flows-a.json`, JSON.stringify(log, null, 2))
})

test('student with history (scenario C): every page', async ({ page }) => {
  const log: Record<string, unknown> = {}
  const errors = watch(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#/login')
  await page.getByRole('tab', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('History Student')
  await page.getByLabel('Email').fill(`history${Date.now()}@example.com`)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page.getByRole('heading', { name: /Welcome, History Student/ })).toBeVisible()
  await seedScenario(page, 'C')
  for (const [name, route] of [['c1-dashboard', '/#/'], ['c2-path', '/#/path'], ['c3-module-functions', '/#/module/functions'], ['c4-module-pointers', '/#/module/pointers'], ['c5-objective-2.2', '/#/so/2.2'], ['c6-integrated', '/#/integrated'], ['c7-labs', '/#/labs'], ['c8-analytics', '/#/analytics'], ['c9-settings', '/#/settings']]) {
    await page.goto(route)
    await snap(page, name, log, errors)
  }
  writeFileSync(`${dir}/flows-c.json`, JSON.stringify(log, null, 2))
})

test('guided pass (scenario B, then a hint)', async ({ page }) => {
  const log: Record<string, unknown> = {}
  const errors = watch(page)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#/login')
  await page.getByRole('tab', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Guided Student')
  await page.getByLabel('Email').fill(`guided${Date.now()}@example.com`)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.getByLabel('Confirm password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page.getByRole('heading', { name: /Welcome, Guided Student/ })).toBeVisible()
  // scenario B, then 1.4-E1 passed with a level 1 hint (the same steps as e2e/util seedMixedStudent on newer branches)
  await seedScenario(page, 'B', /#\/so\/1\.4$/)
  await page.goto('/#/activity/1.4-E1')
  await page.getByRole('button', { name: 'Tutor', exact: true }).click()
  await page.getByRole('button', { name: /Open level 1 hint/ }).click()
  await expect(page.getByRole('button', { name: /Open level 1 hint/ })).toHaveCount(0)
  await solveCurrent(page)
  log['b1-guided-pass'] = { banner: await page.getByTestId('feedback-banner').textContent(), feedback: (await page.getByTestId('feedback').textContent())?.replace(/\s+/g, ' ') }
  await snap(page, 'b1-activity-guided', log, errors)
  await page.goto('/#/')
  await snap(page, 'b2-dashboard', log, errors)
  writeFileSync(`${dir}/flows-b.json`, JSON.stringify(log, null, 2))
})
