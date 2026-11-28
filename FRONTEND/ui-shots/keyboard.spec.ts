// Keyboard check: the lock note's "Why?" popover opens with Enter, closes with Esc, and returns focus.
import { expect, test } from '@playwright/test'
import { registerNewStudent } from '../e2e/util'
test('Why? popover by keyboard', async ({ page }) => {
  await registerNewStudent(page, 'Keys Student')
  await page.goto('/#/module/functions')
  const why = page.getByRole('button', { name: 'Why is SO 1.2 locked?' })
  await why.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toContainText('SO 1.1')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(why).toBeFocused()
  console.log('KEYBOARD OK; distinct names:', await page.getByRole('button', { name: /^Why is SO/ }).count())
})
