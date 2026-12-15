import { expect, test } from './fixtures'
import { registerNewStudent, solveCurrent } from './util'
import { ACT } from '../src/content/bank/index'

test('workspace: skill bar without a score, submission feedback grouped by sub-skill', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/activity/1.1-E2')
  const bar = page.getByTestId('skill-bar')
  await expect(bar).toContainText('Missing Prototype: square')
  await expect(page.getByRole('button', { name: 'Use a hint (3)' })).toBeVisible()
  await expect(page.getByRole('button', { name: /independent or guided/ })).toHaveCount(0)
  await expect(bar).not.toContainText('/10')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('feedback')).toContainText('Not yet')
  await expect(page.getByTestId('diagnosis-reason')).toContainText('declares a function before calling it')
  await expect(page.getByTestId('feedback')).not.toContainText('quality criterion')
  await solveCurrent(page) // no help used: recorded as independent
  await expect(page.getByTestId('feedback')).toContainText('Skill shown independently')
})

test('Easy code task starts with a prediction; Run uses the standard input box', async ({ page }) => {
  await registerNewStudent(page, 'Predict Student')
  await page.goto('/#/activity/1.1-E2')
  await page.locator('.cm-content').fill(ACT['1.1-E2'].ref)
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await expect(page.getByTestId('predict-first')).toBeVisible()
  await page.getByLabel(/Before you run/).fill('49')
  await page.getByRole('button', { name: 'Run and compare' }).click()
  const consoleTool = page.getByRole('button', { name: 'Console', exact: true })
  await consoleTool.click()
  await expect(page.getByText('Your prediction matches what your code prints.')).toBeVisible()
  await page.getByLabel('Standard input for the next run').fill('5')
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Previous step' })).toBeVisible()
  await consoleTool.click()
  await expect(page.locator('pre').filter({ hasText: '25' }).first()).toBeVisible()
})

test('trace task: a wrong prediction never shows the expected output', async ({ page }) => {
  await registerNewStudent(page, 'Trace Student')
  await page.goto('/#/activity/1.1-E1')
  await page.getByLabel(/Your predicted output/).fill('7\n20')
  await page.getByTestId('check-skill').click()
  await expect(page.getByTestId('trace-marks')).toContainText('line 1: not what the program prints')
  await expect(page.getByTestId('feedback')).not.toContainText('21')
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await expect(page.getByTestId('viz-locked')).toContainText('unlocks after a correct prediction or two wrong tries')
})

test('a tutor question makes the try guided (proposal: independent means no AI explanations)', async ({ page }) => {
  await registerNewStudent(page, 'Asking Student')
  await page.goto('/#/activity/1.1-E2')
  await page.getByRole('button', { name: 'Tutor', exact: true }).click()
  await page.getByRole('button', { name: 'What is happening now?' }).click()
  await expect(page.getByText('Rule-based').or(page.getByText('AI-generated. It can be wrong')).first()).toBeVisible()
  await solveCurrent(page)
  await expect(page.getByTestId('feedback')).toContainText('Passed with help')
})

test('building view: Ctrl+Enter checks without editing the code, Reset confirms, the hint button opens the tutor', async ({ page }) => {
  await registerNewStudent(page, 'Keyboard Student')
  await page.goto('/#/activity/1.1-E2')
  await expect(page.locator('.cf-line-slot')).toContainText('prototype')
  const editor = page.locator('.cm-content')
  const lines = await page.locator('.cm-line').count()
  await editor.click()
  await page.keyboard.press('Control+Enter')
  await expect(page.getByTestId('feedback')).toBeVisible()
  expect(await page.locator('.cm-line').count()).toBe(lines)
  await editor.fill('int x;')
  await page.getByRole('button', { name: 'Reset your answer' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(editor).toContainText('int main')
  await page.getByRole('button', { name: /Use a hint \(3\)/ }).click()
  await expect(page.getByRole('button', { name: /Open level 1 hint/ })).toBeVisible()
})

test('visualize: the middle shows only the code, arrows and the controls step, Back to building returns', async ({ page }) => {
  await registerNewStudent(page, 'Stepping Student')
  await page.goto('/#/activity/1.1-E2')
  await page.locator('.cm-content').fill('#include <stdio.h>\nint main(void) {\n  int x = 0;\n  printf("%d", 1 / x);\n  return 0;\n}')
  const viz = page.getByRole('button', { name: 'Visualize', exact: true })
  await viz.click()
  await page.getByLabel(/Before you run/).fill('1')
  await page.getByRole('button', { name: 'Run and compare' }).click()
  await expect(page.getByTestId('answer-footer')).toBeHidden()
  await expect(page.getByTestId('step-count')).toContainText('Step 1 of')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('step-count')).toContainText('Step 2 of')
  const panel = page.locator('section[aria-label="Memory visualizer"]')
  await expect(panel).not.toContainText('Errors from your runs')
  await page.getByRole('button', { name: 'Last step' }).click()
  await expect(page.getByTestId('exec-line')).toContainText('stops here')
  await page.getByRole('button', { name: 'Back to building' }).click()
  await expect(page.getByTestId('answer-footer')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Back to building' })).toHaveCount(0)
  await page.getByRole('button', { name: /^Errors/ }).click()
  await page.getByRole('button', { name: 'Replay that run' }).first().click()
  await expect(page.getByTestId('exec-line')).toContainText('stops here')
})

// FR-VIS-01/04: output comes from each actual execution snapshot, not the completed run.
test('visualizer displays output for the current step', async ({ page }) => {
  await registerNewStudent(page)
  await page.goto('/#/activity/1.1-E2')
  await page.locator('.cm-content').fill([
    '#include <stdio.h>',
    'int main(void) {',
    '  printf("5\\n");',
    '  printf("10\\n");',
    '  return 0;',
    '}'
  ].join('\n'))
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await page.getByLabel(/Before you run/).fill('5\n10')
  await page.getByRole('button', { name: 'Run and compare' }).click()

  const output = page.getByTestId('visualizer-console')
  const count = page.getByTestId('step-count')
  await expect(page.getByTestId('workspace-playback').getByRole('slider')).toHaveAttribute('aria-valuetext', /^Step 1 of \d+, line \d+$/)
  await expect(output).toHaveText('(nothing printed yet)')
  await expect(count).toHaveText(/^Step 1 of \d+$/)
  const total = Number((await count.textContent())!.split(' of ')[1])
  const observed = []
  let before = ''
  for (let i = 1; i < total; i++) {
    await page.getByRole('button', { name: 'Next step', exact: true }).click()
    await expect(count).toHaveText('Step ' + (i + 1) + ' of ' + total)
    const text = (await output.textContent())?.trim() ?? ''
    observed.push(text)
    if (text !== '(nothing printed yet)' && text !== before) {
      await expect(output.locator('.cf-out-new')).toBeVisible()
      before = text
    }
  }
  expect(observed).toContain('5')
  await expect(output).toHaveText('5\n10')
  await page.getByRole('button', { name: 'First step', exact: true }).click()
  await expect(output).toHaveText('(nothing printed yet)')
  await page.getByRole('button', { name: 'Last step', exact: true }).click()
  await expect(output).toHaveText('5\n10')
})

test('task panel: short by default, Rules and About open by mouse and keyboard and stay as the student left them', async ({ page }) => {
  await registerNewStudent(page, 'Panel Student')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/#/activity/1.1-M3')
  const panel = page.getByRole('complementary', { name: 'Task' })
  await expect(panel.getByTestId('task-sample')).toHaveText('Input: 6 3 → Prints: 18')
  await expect(panel.getByTestId('task-steps').getByRole('listitem')).toHaveCount(4) // What to do: frontend steps, src/content/steps.ts
  await expect(panel.getByTestId('task-requirements').getByRole('listitem')).toHaveText(['Call area with both width and height.'])
  const rules = panel.getByRole('button', { name: 'Rules' })
  const about = panel.getByRole('button', { name: 'About this activity' })
  for (const b of [rules, about]) {
    await expect(b).toHaveAttribute('aria-expanded', 'false')
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  const given = panel.getByText('Keep the given code that is marked “given”.')
  await expect(given).toBeHidden()
  expect(await panel.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0) // no scrolling
  await rules.click()
  await expect(rules).toHaveAttribute('aria-expanded', 'true')
  await expect(given).toBeVisible()
  await expect(panel.getByText(/^\d+ test cases/)).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(about).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel.getByText('Tell a prototype, a definition and a call apart')).toBeVisible()
  await page.keyboard.press('Space')
  await expect(about).toHaveAttribute('aria-expanded', 'false')
  await page.reload()
  await expect(rules).toHaveAttribute('aria-expanded', 'true')
  await expect(about).toHaveAttribute('aria-expanded', 'false')
})

test('phone: a long back link is cut with an ellipsis inside its card, not mid-word', async ({ page }) => {
  await registerNewStudent(page, 'Back Link Student')
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('/#/activity/1.1-E2')
  const link = page.getByRole('link', { name: /^← SO 1\.1 · Function Declaration and Prototyping$/ })
  await expect(link).toBeVisible()
  const r = await link.evaluate((a) => {
    const over = [a, ...a.querySelectorAll('*')].find((e) => e.scrollWidth > e.clientWidth + 1)
    const card = a.closest('.cf-panel')!.getBoundingClientRect()
    const s = over && getComputedStyle(over)
    return { over: !!over, display: s?.display, textOverflow: s?.textOverflow, whiteSpace: s?.whiteSpace, right: over?.getBoundingClientRect().right ?? 0, cardRight: card.right }
  })
  expect(r.over).toBe(true) // the title is longer than the phone row
  expect(r).toMatchObject({ textOverflow: 'ellipsis', whiteSpace: 'nowrap' })
  expect(r.display).not.toMatch(/flex/) // text-overflow has no effect on a flex container (the text was cut mid-word)
  expect(r.right).toBeLessThanOrEqual(r.cardRight)
})
