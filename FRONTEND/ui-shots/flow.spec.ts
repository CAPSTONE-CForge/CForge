// Screenshots of the flow screens (login, skill check, remediation) for before/after comparisons.
import { expect, test } from '../e2e/fixtures'
import type { Page } from '@playwright/test'
import { startCase, registerNewStudent, solveCurrent } from '../e2e/util'

const label = process.env.UI_LABEL ?? 'after'
const SHOTS = (process.env.UI_SHOTS ?? 'light:1366,dark:1366,light:820').split(',').map((x) => { const [mode, w] = x.split(':'); return { mode, w: +w } })
async function shoot(page: Page, name: string, full = true) {
  for (const s of SHOTS) {
    await page.setViewportSize({ width: s.w, height: 900 })
    await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), s.mode)
    await page.waitForTimeout(300)
    await page.screenshot({ path: `docs/ui/${label}/${name}-${s.mode}-${s.w}.png`, fullPage: full })
  }
  await page.setViewportSize({ width: 1366, height: 900 })
}

test('flow screens', async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto('/')
  await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible()
  await shoot(page, 'login')

  await registerNewStudent(page, 'Flow Student')
  await page.goto('/#/diagnostic')
  await page.waitForTimeout(400)
  await shoot(page, 'skillcheck-intro')
  const begin = page.getByRole('button', { name: 'Begin' })
  if (await begin.count()) { await begin.click(); await page.waitForTimeout(400); await shoot(page, 'skillcheck-item') }

  await startCase(page, 'C')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('diagnosis-reason')).toBeVisible()
  await shoot(page, 'remediation-1-suspect', false)
  await page.getByTestId('start-quick-check').click()
  await expect(page.getByTestId('quickcheck-reason')).toBeVisible()
  await shoot(page, 'remediation-2-quickcheck')
  await page.getByRole('group', { name: 'Available pieces' }).getByRole('button', { name: 'int', exact: true }).click()
  await page.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(page.getByText(/Weakness confirmed/)).toBeVisible()
  await shoot(page, 'remediation-3-confirmed')
  await page.goto('/#/')
  await shoot(page, 'remediation-4-dashboard')
  await page.goto('/#/activity/2.2-E1')
  await expect(page.getByText('Saved challenge (read-only)')).toBeVisible()
  await shoot(page, 'remediation-5-saved-challenge', false)
  const banner = page.getByTestId('remediation-banner')
  await banner.getByRole('button').click()
  await expect(page.getByTestId('skill-bar')).toContainText('Reinforcement')
  await shoot(page, 'remediation-6-reinforce', false)
  for (let i = 0; i < 4 && !(await banner.textContent())?.includes('ready to resume'); i++) {
    if (i > 0) await banner.getByRole('button').click()
    await solveCurrent(page)
  }
  await expect(banner).toContainText('ready to resume')
  await banner.getByRole('button', { name: 'Resume original challenge' }).click()
  await shoot(page, 'remediation-7-resume', false)
})
