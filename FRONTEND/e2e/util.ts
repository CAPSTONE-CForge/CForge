import { expect, type Page } from '@playwright/test'

export async function registerNewStudent(page: Page, name = 'Ana Student') {
  await page.goto('/')
  await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(`${name.replace(/\W/g, '').toLowerCase()}${Date.now()}@example.com`)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page.getByRole('heading', { name: new RegExp(`Welcome, ${name}`) })).toBeVisible()
}
