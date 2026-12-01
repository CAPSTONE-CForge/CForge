// The memory visualizer draws an arrow from every pointer to the box at the address it holds.
import { expect, test, type Page } from './fixtures'
import { registerNewStudent } from './util'

const arrows = (page: Page, state: 'ok' | 'invalid' = 'ok') => page.getByTestId('pointer-arrows').locator(`g[data-arrow="${state}"]`)
/** The address each arrow points to, as numbers. */
const targets = (page: Page) => page.getByTestId('pointer-arrows').locator('g[data-arrow]').evaluateAll((gs) => gs.map((g) => Number(g.getAttribute('data-to'))))
const addrOf = (page: Page, text: string) => page.locator('[data-addr]', { hasText: new RegExp(`^${text}$`) }).first().getAttribute('data-addr').then(Number)
const back = async (page: Page, n: number) => { for (let i = 0; i < n; i++) await page.getByRole('button', { name: 'Previous step' }).first().click() }

test('pointer arithmetic: p and q each get an arrow to their own array element', async ({ page }) => {
  await registerNewStudent(page, 'Arrow Student')
  await page.goto('/#/labs/pointers/arith')
  await page.getByRole('button', { name: 'Run experiment' }).click()
  await page.getByRole('button', { name: 'Last step' }).first().click()
  await back(page, 2) // q = p + 2 has run; the program has not finished
  await expect(arrows(page)).toHaveCount(2)
  expect((await targets(page)).sort()).toEqual([await addrOf(page, '10'), await addrOf(page, '30')].sort()) // a[0] and a[2]
})

test('a pointer to a freed heap block is drawn dashed in red', async ({ page }) => {
  await registerNewStudent(page, 'Arrow Student')
  await page.goto('/#/labs/pointers/heap')
  await page.getByRole('button', { name: 'Run experiment' }).click()
  await page.getByRole('button', { name: 'Last step' }).first().click()
  await back(page, 2) // just after free(a)
  await expect(arrows(page, 'invalid')).toHaveCount(1)
  await expect(arrows(page)).toHaveCount(0)
})

test('a linked list in the heap and pointer parameters: every pointer has its arrow', async ({ page }) => {
  await registerNewStudent(page, 'Arrow Student')
  await page.goto('/#/labs/pointers/aim')
  await page.getByRole('button', { name: 'Edit the code freely' }).click()
  const code = `#include <stdio.h>
#include <stdlib.h>
struct Node { int value; struct Node *next; };
void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
int main(void) {
    int x = 1, y = 2;
    struct Node *head = malloc(sizeof(struct Node));
    head->value = 10;
    head->next = malloc(sizeof(struct Node));
    head->next->value = 20;
    head->next->next = NULL;
    swap(&x, &y);
    free(head->next);
    free(head);
    return 0;
}`
  const editor = page.locator('.cm-content').first()
  await editor.click()
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Delete')
  await editor.fill(code)
  await page.getByRole('button', { name: 'Run experiment' }).click()
  // step until swap() is running
  const swapFrame = page.getByTestId('active-frame').filter({ hasText: 'swap()' })
  for (let i = 0; i < 30 && !(await swapFrame.count()); i++) await page.getByRole('button', { name: 'Next step' }).first().click()
  await expect(swapFrame).toHaveCount(1)
  // head -> node 1, node 1's next -> node 2, a -> x, b -> y
  await expect(arrows(page)).toHaveCount(4)
  const to = await targets(page)
  const nodes = await page.locator('[data-agg][data-type="struct Node"]').evaluateAll((ns) => ns.map((n) => Number(n.getAttribute('data-addr'))))
  expect(nodes).toHaveLength(2)
  for (const n of nodes) expect(to).toContain(n)
})
