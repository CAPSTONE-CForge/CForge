// FR-VIS-08 / FR-VO-08: leaving an activity sends the steps viewed and the playback presses of that visit with
// activity_left, and the server accepts it.
import type { Route } from '@playwright/test'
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

// Signing out ends the open activity or laboratory visit while the session is still valid: its record is accepted at
// once (not refused with 401 and left for a later `recovered` send), every visit is sent once, and nothing is sent again
// after signing back in. (In development, React's StrictMode opens and ends one extra, empty visit on mount.)
for (const [route, type, name] of [['/#/activity/1.1-E2', 'activity_left', 'activity'], ['/#/labs/functions/body', 'lab_left', 'laboratory']] as const) {
  test(`signing out sends the open ${name} visit record before the session ends, once`, async ({ page }) => {
    test.setTimeout(90_000)
    await registerNewStudent(page, `Sign Out ${name} Student`)
    await page.goto('/#/settings')
    const email = (await page.locator('dt:text-is("Email") + dd').textContent())!.trim()
    const log: string[] = []
    const sent: { visitId: string; status: number; recovered: boolean }[] = []
    page.on('request', (r) => { if (r.url().endsWith('/auth/logout')) log.push('logout') })
    page.on('response', (r) => {
      if (!leftRequest(r.request(), type)) return
      const p = JSON.parse(r.request().postData()!).events[0].payload
      sent.push({ visitId: p.visitId, status: r.status(), recovered: !!p.recovered })
    })
    page.on('request', (r) => { if (leftRequest(r, type)) log.push(JSON.parse(r.postData()!).events[0].payload.visitId) })
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('cforge.visits.pending') ?? '{}')).length)).toBe(1)
    const openVisit = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('cforge.visits.pending')!))[0])

    await page.getByRole('button', { name: 'Account menu' }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible()
    await expect.poll(() => sent.filter((x) => x.visitId === openVisit)).toEqual([{ visitId: openVisit, status: 200, recovered: false }])
    expect(log.indexOf(openVisit)).toBeLessThan(log.indexOf('logout')) // sent while still signed in
    expect(await page.evaluate(() => localStorage.getItem('cforge.visits.pending'))).toBeNull()

    // back in: the visit is not sent again (no recovered copy), and no visit was ever sent twice or refused
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password', { exact: true }).fill('password123')
    await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()
    await page.goto(route)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.goto('/#/dashboard')
    await expect.poll(() => sent.length).toBeGreaterThan(1)
    expect(sent.filter((x) => x.visitId === openVisit)).toHaveLength(1)
    expect(sent.filter((x) => x.recovered)).toEqual([])
    expect(sent.every((x) => x.status === 200)).toBe(true)
    expect(new Set(sent.map((x) => x.visitId)).size).toBe(sent.length)
  })
}

test('signing out does not wait for a server that never answers; the visit record is recovered later, stored once', async ({ page, memoryApi }) => {
  test.setTimeout(90_000)
  await registerNewStudent(page, 'Silent Server Student')
  await page.goto('/#/settings')
  const email = (await page.locator('dt:text-is("Email") + dd').textContent())!.trim()
  await page.goto('/#/activity/1.1-E2')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('cforge.visits.pending') ?? '{}')).length)).toBe(1)
  const openVisit = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('cforge.visits.pending')!))[0])

  // the server takes the visit record and never answers
  const held: Route[] = []
  await page.route('**/api/v1/progress/events', (route) => leftRequest(route.request()) && route.request().postData()!.includes(openVisit) ? void held.push(route) : route.fallback())
  const started = Date.now()
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('tab', { name: 'Create account' })).toBeVisible({ timeout: 15_000 })
  const waited = Date.now() - started
  expect(held).toHaveLength(1)
  expect(waited).toBeLessThan(12_000) // bounded (VISIT_SEND_WAIT_MS is 5 s), not indefinite
  // the copy is kept for recovery while the request is unanswered
  expect(await page.evaluate((v) => !!JSON.parse(localStorage.getItem('cforge.visits.pending') ?? '{}')[v], openVisit)).toBe(true)

  // the transmission is then interrupted
  await held[0].abort('timedout')
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  expect(await page.evaluate((v) => !!JSON.parse(localStorage.getItem('cforge.visits.pending') ?? '{}')[v], openVisit)).toBe(true)

  // back in: the saved copy is sent once, marked recovered, and the server holds exactly one record of the visit
  const recovered = page.waitForResponse((r) => leftRequest(r.request()) && r.request().postData()!.includes(openVisit))
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('password123')
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()
  const r = await recovered
  expect(r.status()).toBe(200)
  expect(JSON.parse(r.request().postData()!).events[0].payload.recovered).toBe(true)
  // its saved copy is gone (signing in reopened the activity: that new visit has its own copy)
  await expect.poll(() => page.evaluate((v) => !!JSON.parse(localStorage.getItem('cforge.visits.pending') ?? '{}')[v], openVisit)).toBe(false)
  const stored = (await memoryApi.services.progress.events()).filter((e) => e.type === 'activity_left' && (e.payload as { visitId?: string }).visitId === openVisit)
  expect(stored).toHaveLength(1)
})
