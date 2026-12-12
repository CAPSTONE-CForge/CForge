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
  // The prepared arithmetic experiment declares int a[4] = {10, 20, 30, 40}.
  const cells = page.getByTestId('indexed-memory-cell')
  await expect(cells).toHaveCount(4)
  const addresses: string[] = []
  for (const [i, value] of [10, 20, 30, 40].entries()) {
    const cell = cells.nth(i)
    await expect(cell).toContainText('[' + i + ']')
    const box = cell.locator('[data-addr]')
    await expect(box).toHaveText(String(value))
    const address = cell.getByTestId('memory-cell-address')
    await expect(address).toHaveText(/^0x[0-9a-f]+$/i)
    const label = (await address.textContent())!
    expect(Number(label)).toBe(Number(await box.getAttribute('data-addr')))
    addresses.push(label)
  }
  expect(new Set(addresses).size).toBe(4)
})

test('a pointer to a freed heap block is drawn dashed in red', async ({ page }) => {
  await registerNewStudent(page, 'Arrow Student')
  await page.goto('/#/labs/pointers/heap')
  await page.getByRole('button', { name: 'Run experiment' }).click()
  await page.getByRole('button', { name: 'Last step' }).first().click()
  await back(page, 2) // just after free(a)
  await expect(arrows(page, 'invalid')).toHaveCount(1)
  await expect(arrows(page)).toHaveCount(0)
  await expect(page.locator('[data-heap-state="freed"]')).toHaveCount(1)
  await expect(page.getByTestId('heap-summary')).toContainText('Live blocks: 0')
  await expect(page.getByTestId('heap-summary')).toContainText('Live bytes: 0')
  await expect(page.locator('[data-pointer-state="freed"]').first()).toContainText('freed')
  await back(page, 1)
  await expect(page.locator('[data-heap-state="allocated"]')).toHaveCount(1)
  await expect(page.getByTestId('heap-summary')).toContainText('Live blocks: 1')
})

test('a linked list in the heap and pointer parameters: every pointer has its arrow', async ({ page }) => {
  await registerNewStudent(page, 'Arrow Student')
  // a student's own program runs in the activity workspace (laboratories run only their prepared programs, FR-PG-02)
  await page.goto('/#/activity/1.1-M2')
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
  await page.locator('.cm-content').first().fill(code)
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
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
  const member = page.getByTestId('indexed-memory-cell').filter({ has: page.locator('[data-ptr][data-pstate="ok"]') })
  await expect(member).toHaveCount(1)
  await expect(member.locator('[data-ptr]')).toContainText(/0x[0-9a-f]+/i)
  await expect(member.getByTestId('memory-cell-address')).toHaveText(/^0x[0-9a-f]+$/i)
  await expect(member.getByTestId('pointer-state')).toContainText('Points to')
  await expect(page.getByTestId('heap-summary')).toContainText('Live blocks: 2')
})

test('pointer arrow target remains aligned after workspace zoom changes', async ({ page }) => {
  await registerNewStudent(page, 'Zoom Student')
  await page.goto('/#/activity/1.1-M2')
  await page.locator('.cm-content').first().fill('int main(void) {\n  int x = 10;\n  int *p = &x;\n  *p = 20;\n  return 0;\n}')
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  for (let i = 0; i < 10 && !(await arrows(page).count()); i++) await page.getByRole('button', { name: 'Next step' }).first().click()
  await expect(arrows(page)).toHaveCount(1)
  const offset = () => page.evaluate(() => {
    const arrow = document.querySelector('[data-testid="pointer-arrows"] g[data-arrow="ok"]')
    const ring = arrow?.querySelector('rect')?.getBoundingClientRect()
    const target = document.querySelector('[data-addr="' + arrow?.getAttribute('data-to') + '"]')?.getBoundingClientRect()
    if (!ring || !target) return 999
    return Math.max(Math.abs((ring.left + ring.right - target.left - target.right) / 2), Math.abs((ring.top + ring.bottom - target.top - target.bottom) / 2))
  })
  await expect.poll(offset).toBeLessThan(4)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect.poll(offset).toBeLessThan(4)
  await page.getByRole('button', { name: 'Zoom out' }).click()
  await page.getByRole('button', { name: 'Zoom out' }).click()
  await expect.poll(offset).toBeLessThan(4)
})
