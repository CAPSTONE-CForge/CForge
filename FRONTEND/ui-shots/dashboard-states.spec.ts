// Dashboard in five student states, 1920/1366/820, light and dark -> docs/ui/<UI_LABEL>/
import { expect, test } from '../e2e/fixtures'
import type { Page } from '@playwright/test'
import { startCase, registerNewStudent } from '../e2e/util'

const label = process.env.UI_LABEL ?? 'v2-dashboard'
const SIZES = [{ w: 1920, h: 1080 }, { w: 1366, h: 768 }, { w: 820, h: 1180 }]
async function shoot(page: Page, name: string) {
  await page.goto('/#/')
  for (const mode of ['light', 'dark']) for (const s of SIZES) {
    await page.setViewportSize({ width: s.w, height: s.h })
    await page.evaluate((m) => document.documentElement.classList.toggle('dark', m === 'dark'), mode)
    await page.waitForTimeout(350)
    await page.screenshot({ path: `docs/ui/${label}/${name}-${mode}-${s.w}.png`, fullPage: true })
  }
  await page.setViewportSize({ width: 1366, height: 900 })
}

test('new student', async ({ page }) => { await registerNewStudent(page, 'New Student'); await shoot(page, '1-new') })
test('after the skill check (case A)', async ({ page }) => { await registerNewStudent(page, 'Student A'); await startCase(page, 'A'); await shoot(page, '2-after-skill-check') })
test('developing (case B)', async ({ page }) => { await registerNewStudent(page, 'Student B'); await startCase(page, 'B'); await shoot(page, '3-developing') })
test('remediation (case C)', async ({ page }) => {
  test.setTimeout(240_000)
  await registerNewStudent(page, 'Student C'); await startCase(page, 'C')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('diagnosis-reason')).toBeVisible()
  await shoot(page, '4a-remediation-found')
  await page.getByTestId('remediation-banner').getByRole('button').click()
  await expect(page.getByTestId('quickcheck-reason')).toBeVisible()
  await shoot(page, '4b-remediation-quick-check')
  await page.getByTestId('remediation-banner').getByRole('button').click()
  await expect(page.getByTestId('quickcheck-reason')).toBeVisible()
  await page.getByRole('group', { name: 'Available pieces' }).getByRole('button', { name: 'int', exact: true }).click()
  await page.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(page.getByText(/Weakness confirmed/)).toBeVisible()
  await page.goto('/#/')
  await page.getByTestId('remediation-banner').getByRole('button').click()
  await expect(page.getByTestId('skill-bar')).toContainText('Reinforcement')
  await shoot(page, '4c-remediation-reinforcing')
})
test('several demonstrated (case E)', async ({ page }) => { test.setTimeout(240_000); await registerNewStudent(page, 'Student E'); await startCase(page, 'E'); await shoot(page, '5-demonstrated') })
