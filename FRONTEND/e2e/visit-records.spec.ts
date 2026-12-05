// FR-VIS-08 / FR-VO-08: leaving an activity sends the steps viewed and the playback presses of that visit with
// activity_left, and the server accepts it.
import { expect, test } from './fixtures'
import { registerNewStudent } from './util'

test('leaving an activity records the steps viewed and the playback presses', async ({ page }) => {
  test.setTimeout(90_000)
  await registerNewStudent(page, 'Visit Record Student')
  await page.goto('/#/activity/1.1-E1')
  // two wrong predictions open the visualizer on a trace activity
  for (const guess of ['1', '2']) {
    await page.getByLabel(/Your predicted output/).fill(guess)
    await page.getByTestId('check-skill').click()
  }
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await expect(page.getByTestId('step-count').first()).toHaveText(/^Step 1 of/)
  await page.getByRole('button', { name: 'Next step' }).first().click()
  await page.getByRole('button', { name: 'Next step' }).first().click()
  await page.getByRole('button', { name: 'Play' }).first().click()
  await page.getByRole('button', { name: 'Pause' }).first().click()

  const sent = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/progress/events') && (r.postData() ?? '').includes('activity_left'))
  const answered = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/progress/events') && (r.request().postData() ?? '').includes('activity_left'))
  await page.goto('/#/dashboard')
  const payload = JSON.parse((await sent).postData()!).events[0].payload
  expect(payload.activityId).toBe('1.1-E1')
  expect(payload.viewer).toMatchObject({ runs: 1, stepsViewed: 3, maxStep: 3 })
  expect(payload.viewer.stepsTotal).toBeGreaterThanOrEqual(3)
  expect(payload.playback).toMatchObject({ play: 1, pause: 1, replay: 0 })
  expect((await answered).status()).toBe(200)
})

const leftRequest = (r: { method(): string; url(): string; postData(): string | null }, type = 'activity_left') =>
  r.method() === 'POST' && r.url().includes('/progress/events') && (r.postData() ?? '').includes(`"${type}"`)

test('a visit record that could not be sent is sent on the next visit, once, marked recovered', async ({ page }) => {
  test.setTimeout(90_000)
  await registerNewStudent(page, 'Recovered Visit Student')
  await page.goto('/#/activity/1.1-M2')
  await page.locator('.cm-content').first().fill('#include <stdio.h>\nint main(void) {\n    int x = 4;\n    x = x + 1;\n    printf("%d", x);\n    return 0;\n}')
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await page.getByRole('button', { name: 'Next step' }).first().click()
  // the first attempt to send the leave record fails (offline, or the tab closed too early)
  let blocked = 0
  await page.route('**/api/v1/progress/events', (route) => (leftRequest(route.request()) && blocked++ === 0 ? route.abort() : route.fallback()))
  await page.goto('/#/dashboard')
  await expect.poll(() => blocked).toBe(1)
  const first = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cforge.visits.pending') ?? '{}')) as { payload: { visitId: string; viewer?: unknown } }[])
  expect(first).toHaveLength(1)
  // next visit: the saved record goes first, marked recovered, with the same visit id
  const recovered = page.waitForRequest((r) => leftRequest(r) && (r.postData() ?? '').includes('"recovered":true'))
  await page.goto('/#/activity/1.1-E2')
  const payload = JSON.parse((await recovered).postData()!).events[0].payload
  expect(payload).toMatchObject({ activityId: '1.1-M2', visitId: first[0].payload.visitId, recovered: true, viewer: { runs: 1, stepsViewed: 2 } })
  // delivered: only the visit now open (on 1.1-E2) is still saved
  await expect.poll(() => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cforge.visits.pending') ?? '{}')).map((r) => (r as { payload: { activityId: string } }).payload.activityId))).toEqual(['1.1-E2'])
})

test('a laboratory visit records its own engagement, not competency evidence', async ({ page }) => {
  test.setTimeout(90_000)
  await registerNewStudent(page, 'Lab Visit Student')
  await page.goto('/#/labs/functions/body')
  await expect(page.getByRole('heading', { level: 1, name: 'Fill in the function body' })).toBeVisible()
  await page.getByRole('button', { name: 'Run experiment' }).click()
  await page.getByRole('button', { name: 'Next step' }).first().click()
  await page.getByRole('button', { name: 'Play' }).first().click()
  await page.getByRole('button', { name: 'Pause' }).first().click()
  const sent = page.waitForRequest((r) => leftRequest(r, 'lab_left'))
  const answered = page.waitForResponse((r) => leftRequest(r.request(), 'lab_left'))
  await page.goto('/#/dashboard')
  const event = JSON.parse((await sent).postData()!).events[0]
  expect(event).toMatchObject({ type: 'lab_left', payload: { module: 'functions', experimentId: 'body', viewer: { runs: 1 }, playback: { play: 1, pause: 1 } } })
  expect(event.payload.visitId).toMatch(/^[0-9a-f-]{36}$/)
  expect((await answered).status()).toBe(200)
  // no assist event: a laboratory never makes a try guided or counts toward a skill
  expect(event.payload.activityId).toBeUndefined()
})
