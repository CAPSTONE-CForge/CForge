import { expect, test, type Page } from './fixtures'
import { registerNewStudent } from './util'

const nav = (page: Page) => page.getByRole('navigation', { name: 'Main navigation' })
const expand = (page: Page) => page.getByRole('button', { name: 'Expand sidebar' })
const collapse = (page: Page) => page.getByRole('button', { name: 'Collapse sidebar' })

test('an activity collapses the sidebar without changing the saved preference', async ({ page }) => {
  await registerNewStudent(page, 'Sidebar Student')
  const saved: string[] = []
  page.on('request', (r) => { if (r.method() === 'PUT' && r.url().includes('/me/settings')) saved.push(r.url()) })
  await expect(collapse(page)).toBeVisible()
  await page.goto('/#/activity/1.1-E2')
  await expect(expand(page)).toBeVisible()
  await expand(page).click() // temporary
  await expect(collapse(page)).toBeVisible()
  await page.goto('/#/activity/1.1-E1')
  await expect(expand(page)).toBeVisible()

  // collapsed: the icons have tooltips, and focus stays on a link when leaving widens the sidebar
  const path = nav(page).getByRole('link', { name: 'My Learning Path' })
  await path.focus()
  await expect(page.getByRole('tooltip')).toContainText('My Learning Path')
  await page.keyboard.press('Enter')
  await expect(collapse(page)).toBeVisible()
  await expect(path).toBeFocused()
  expect(saved).toEqual([])
})

test('a sidebar the student collapsed stays collapsed everywhere', async ({ page }) => {
  await registerNewStudent(page, 'Rail Student')
  await collapse(page).click()
  for (const route of ['/#/activity/1.1-E2', '/#/path', '/#/']) {
    await page.goto(route)
    await expect(expand(page)).toBeVisible()
  }
})
