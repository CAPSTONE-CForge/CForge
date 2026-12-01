// The visualizer animates execution: the line marker moves, changed values roll over, calls push a frame, returns fold it
// away, and new pointer arrows draw themselves. With "reduce motion", the animations are off.
import { expect, test, type Page } from './fixtures'
import { registerNewStudent } from './util'

const CODE = `#include <stdio.h>
int square(int n) {
    int r = n * n;
    return r;
}
int main(void) {
    int x = 4;
    int *p = &x;
    *p = 5;
    int y = square(x);
    printf("%d", y);
    return 0;
}`

const next = (page: Page) => page.getByRole('button', { name: 'Next step' }).first().click()
const explanation = (page: Page) => page.getByTestId('step-explanation').locator('[data-facet="what"]')

async function open(page: Page) {
  await registerNewStudent(page, 'Motion Student')
  await page.goto('/#/labs/pointers/aim')
  await page.getByRole('button', { name: 'Edit the code freely' }).click()
  const editor = page.locator('.cm-content').first()
  await editor.click()
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Delete')
  await editor.fill(CODE)
  await page.getByRole('button', { name: 'Run experiment' }).click()
}
/** Step forward until the explanation says `what`. */
async function stepTo(page: Page, what: RegExp) {
  for (let i = 0; i < 15 && !what.test((await explanation(page).textContent()) ?? ''); i++) await next(page)
  await expect(explanation(page)).toContainText(what)
}

test('values, calls, returns and pointers animate as the program runs', async ({ page }) => {
  await open(page)
  const memory = page.locator('section[aria-label="Execution and memory"]')

  // a pointer is created: its arrow draws itself from p to x
  await stepTo(page, /creates the pointer p/)
  await expect(memory.locator('g[data-arrow="ok"] path.cf-arrow-draw')).toHaveCount(1)

  // *p = 5: x's box pulses, the old value 4 slides out and the new value 5 rises in
  await stepTo(page, /in the variable that p points to, x/)
  const changed = memory.locator('.cf-pulse')
  await expect(changed).toHaveCount(1)
  await expect(changed.locator('.cf-old-out')).toHaveText('4')
  await expect(changed.locator('.cf-val-in')).toHaveText('5')

  // the call pushes square()'s frame onto the stack, and its parameter arrives
  await stepTo(page, /main\(\) calls square\(\)/)
  await expect(memory.locator('[data-card].cf-frame-in', { hasText: 'square()' })).toHaveCount(1)
  await expect(memory.locator('.cf-var-in', { hasText: 'param' })).toHaveCount(1)

  // return r: the returned value pops up in the frame header
  await stepTo(page, /ends square\(\) and sends the value 25 back/)
  await expect(memory.locator('.cf-pop', { hasText: 'returns 25' })).toBeVisible()

  // back in main: the finished frame folds away, saying what it returned
  await next(page)
  await expect(memory.locator('.cf-frame-out')).toContainText('square() returned 25')
  await expect(memory.locator('.cf-frame-out')).toHaveCount(0, { timeout: 5_000 }) // removed once folded
})

test('the execution marker moves to the highlighted line', async ({ page }) => {
  await registerNewStudent(page, 'Motion Student')
  await page.goto('/#/labs/pointers/aim')
  await page.getByRole('button', { name: 'Run experiment' }).click()
  for (let i = 0; i < 3; i++) {
    await next(page)
    await page.waitForTimeout(500) // the marker glides (0.38 s)
    const { marker, line } = await page.evaluate(() => ({
      marker: document.querySelector('pre .cf-exec-marker')?.getBoundingClientRect().top,
      line: document.querySelector('pre .cf-line-hl')?.getBoundingClientRect().top,
    }))
    expect(marker).toBeDefined()
    expect(Math.abs(marker! - line!)).toBeLessThan(1)
  }
})

test('with "reduce motion", the visualizer does not animate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await stepTo(page, /in the variable that p points to, x/)
  const pulse = page.locator('.cf-pulse').first()
  const ms = await pulse.evaluate((e) => getComputedStyle(e).animationDuration.split(',').map((d) => parseFloat(d) * (d.trim().endsWith('ms') ? 1 : 1000)))
  for (const d of ms) expect(d).toBeLessThan(1)
  await expect(page.locator('.cf-old-out')).toBeHidden()
})
