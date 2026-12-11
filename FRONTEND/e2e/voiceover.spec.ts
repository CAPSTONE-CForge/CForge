// Voice-over and playback: nothing is read until Play. While playing, each step's explanation is read to the end before the
// next step (the highlighted line, the step and the explanation stay put meanwhile). Pause holds the voice and the step
// together; Play continues the same sentence.
import { expect, test, type Page } from './fixtures'
import { registerNewStudent } from './util'

/** What the screen showed: the highlighted code line, the step counter and the explanation's first part. */
type Screen = { line: number; step: string; what: string }
type Spoken = { text: string; start: number; end?: number; interrupted?: boolean; failed?: boolean; atStart: Screen; atEnd?: Screen }
type Log = { spoken: Spoken[]; events: string[] }

/** A speech engine with no real voice: a sentence takes 200 ms + 9 ms a character; pause() and resume() hold and continue it.
 *  With `failAt`, the engine reports a failure (not a cancellation) on that sentence, counted from 1. */
async function fakeSpeech(
  page: Page,
  failAt = 0,
  manual = false
) {
  await page.addInitScript(({ failAt, manual }) => {
    const log: Log = { spoken: [], events: [] }
    ;(window as unknown as { __speech: Log }).__speech = log
    const screen = (): Screen => {
      const hl = document.querySelector('.cf-line-hl')
      return {
        line: hl ? Number([...document.querySelectorAll('.cm-lineNumbers .cm-gutterElement')].find((g) => Math.abs(g.getBoundingClientRect().top - hl.getBoundingClientRect().top) < 3)?.textContent ?? 0) : 0,
        step: document.querySelector('[data-testid="step-count"]')?.textContent ?? '',
        what: document.querySelector('[data-facet="what"] dd')?.textContent ?? '',
      }
    }
    type Cur = { u: SpeechSynthesisUtterance; rec: Spoken; left: number; since: number; timer?: ReturnType<typeof setTimeout> }
    let cur: Cur | null = null
    let paused = false
    let canceled: SpeechSynthesisUtterance | null = null
    const finish = (c: Cur) => {
  if (cur !== c) return

  clearTimeout(c.timer)
  c.rec.end = performance.now()
  c.rec.atEnd = screen()
  cur = null

  c.u.onend?.(
    new Event('end') as SpeechSynthesisEvent
  )
}

const run = (c: Cur) => {
  c.since = performance.now()

  if (manual) return

  c.timer = setTimeout(() => finish(c), c.left)
}
Object.assign(window, {
  __speechControl: {
    progress() {
      if (!cur) return

      cur.u.onboundary?.(
        Object.assign(new Event('boundary'), {
          charIndex: 1
        }) as SpeechSynthesisEvent
      )
    },

    finishStep() {
      let count = 0

      while (cur && count++ < 30) {
        finish(cur)
      }
    },

    staleEnd() {
      canceled?.onend?.(
        new Event('end') as SpeechSynthesisEvent
      )
    }
  }
})
    const synth = {
      get speaking() { return !!cur },
      get paused() { return paused },
      pending: false,
      speak(u: SpeechSynthesisUtterance) {
        const rec: Spoken = { text: u.text, start: performance.now(), atStart: screen() }
        log.spoken.push(rec)
        cur = { u, rec, left: 200 + u.text.length * 9, since: 0 }
        if (log.spoken.length === failAt) {
          const c = cur
          setTimeout(() => { if (cur !== c) return; cur = null; rec.failed = true; c.u.onerror?.(Object.assign(new Event('error'), { error: 'synthesis-failed' }) as SpeechSynthesisErrorEvent) }, 100)
          return
        }
        if (!paused) run(cur)
      },
      cancel() {
        if (!cur) return
        const c = cur
        canceled = c.u
        clearTimeout(c.timer)
        cur = null
        c.rec.interrupted = true
        c.u.onerror?.(new Event('error') as SpeechSynthesisErrorEvent)
      },
      pause() {
        if (paused) return
        paused = true
        log.events.push('pause')
        if (cur) { clearTimeout(cur.timer); cur.left -= performance.now() - cur.since }
      },
      resume() {
        if (!paused) return
        paused = false
        log.events.push('resume')
        if (cur) run(cur)
      },
      getVoices: () => [], addEventListener() {}, removeEventListener() {},
    }
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true })
    ;(window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
      text: string; rate = 1; onend: unknown = null; onerror: unknown = null; onboundary: unknown = null
      constructor(text: string) { this.text = text }
    }
  }, { failAt, manual })
}
const speech = (page: Page) => page.evaluate(() => (window as unknown as { __speech: Log }).__speech)
const stepText = (page: Page) => page.getByTestId('step-count').first()

async function openLab(page: Page) {
  await registerNewStudent(page, 'Voice Student')
  await page.goto('/#/labs/params/value')
  await expect(page.getByRole('heading', { name: 'Copies stay in the function' })).toBeVisible()
  await page.getByRole('button', { name: 'Run experiment' }).click()
  await page.getByRole('button', { name: 'Voiceover' }).first().click() // voice on
}

test('Run does not speak; Play reads each step to the end before the next one', async ({ page }) => {
  test.setTimeout(90_000)
  await fakeSpeech(page)
  await openLab(page)

  // after Run & Visualize: paused at step 1, and silent; stepping by hand is silent too
  await page.waitForTimeout(1500)
  await expect(stepText(page)).toHaveText(/^Step 1 of/)
  await page.getByRole('button', { name: 'Next step' }).first().click()
  await page.getByRole('button', { name: 'Previous step' }).first().click()
  await page.waitForTimeout(800)
  expect((await speech(page)).spoken).toHaveLength(0)

  await page.getByRole('button', { name: 'Play' }).first().click()
  await expect(stepText(page)).toHaveText(/^Step 4 of/, { timeout: 60_000 })
  const { spoken } = await speech(page)
  for (const step of ['Step 1 of', 'Step 2 of', 'Step 3 of']) {
    const said = spoken.filter((s) => s.atStart.step.startsWith(step))
    expect(said.length, step).toBeGreaterThan(1) // read sentence by sentence
    // the explanation on screen is what was read, from its first sentence, and every sentence was read to its end
    expect(said[0].text.length).toBeGreaterThan(10)
    expect(said[0].atStart.what.startsWith(said[0].text.replace(/\.$/, '').slice(0, 30))).toBe(true)
    for (const s of said) {
      expect(s.interrupted, `"${s.text}" was cut off`).toBeFalsy()
      // the code line, the step and the explanation did not move while it was read
      expect(s.atEnd, `"${s.text}"`).toEqual(s.atStart)
      expect(s.atStart.line).toBeGreaterThan(0)
    }
    // the next step began only after this step's last sentence ended
    const next = spoken[spoken.indexOf(said[said.length - 1]) + 1]
    expect(next.start).toBeGreaterThanOrEqual(said[said.length - 1].end!)
  }
})

test('Pause holds the voice and the step together; Play continues the same sentence', async ({ page }) => {
  test.setTimeout(90_000)
  await fakeSpeech(page)
  await openLab(page)
  await page.getByRole('button', { name: 'Play' }).first().click()
  await expect.poll(async () => (await speech(page)).spoken.length).toBeGreaterThan(1) // into the explanation

  await page.getByRole('button', { name: 'Pause' }).first().click()
  const atPause = await speech(page)
  const sentence = atPause.spoken.length
  const step = await stepText(page).textContent()
  expect(atPause.events).toEqual(['pause'])
  expect(atPause.spoken.at(-1)!.end).toBeUndefined() // stopped mid-sentence

  // held: no step change and no further speech
  await page.waitForTimeout(3000)
  await expect(stepText(page)).toHaveText(step!)
  const held = await speech(page)
  expect(held.spoken).toHaveLength(sentence)
  expect(held.spoken.at(-1)!.end).toBeUndefined()

  // Play: the same sentence continues (resumed, not started again), and the explanation goes on from there
  await page.getByRole('button', { name: 'Play' }).first().click()
  await expect.poll(async () => (await speech(page)).spoken[sentence - 1].end).toBeDefined()
  const after = await speech(page)
  expect(after.events).toEqual(['pause', 'resume'])
  expect(after.spoken[sentence - 1].interrupted).toBeFalsy()
  expect(after.spoken.filter((s) => s.text === after.spoken[0].text && s.atStart.step === after.spoken[0].atStart.step)).toHaveLength(1)
  await expect(stepText(page)).not.toHaveText(step!, { timeout: 30_000 }) // then playback moves on
})

test('a speech failure stops playback on that step and says so; Play tries again', async ({ page }) => {
  test.setTimeout(90_000)
  await fakeSpeech(page, 2) // the second sentence fails
  await openLab(page)
  await page.getByRole('button', { name: 'Play' }).first().click()
  await expect(page.getByTestId('voice-failed')).toBeVisible()
  await expect(page.getByTestId('voice-failed')).toContainText('could not read this step aloud')
  const step = await stepText(page).textContent()
  // stopped, not skipped: no move to the next step and nothing more is read
  await expect(page.getByRole('button', { name: 'Play' }).first()).toBeVisible()
  await page.waitForTimeout(3000)
  await expect(stepText(page)).toHaveText(step!)
  const after = await speech(page)
  expect(after.spoken).toHaveLength(2)
  expect(after.spoken[1].failed).toBe(true)
  // Play: the notice goes and the explanation is read again
  await page.getByRole('button', { name: 'Play' }).first().click()
  await expect(page.getByTestId('voice-failed')).toHaveCount(0)
  await expect.poll(async () => (await speech(page)).spoken.length).toBeGreaterThan(2)
})

test('Medium activities read a short narration: one or two sentences, at most 30 words, only after Play', async ({ page }) => {
  test.setTimeout(90_000)
  await fakeSpeech(page)
  await registerNewStudent(page, 'Medium Voice Student')
  await page.goto('/#/activity/1.1-M2')
  await page.locator('.cm-content').first().fill('#include <stdio.h>\nvoid bump(int *p) {\n    *p = *p + 1;\n}\nint main(void) {\n    int x = 4;\n    int *q = &x;\n    bump(q);\n    printf("%d", x);\n    return 0;\n}')
  await page.getByRole('button', { name: 'Visualize', exact: true }).click()
  await page.getByRole('button', { name: 'Voiceover' }).first().click() // voice on
  await page.waitForTimeout(1000)
  expect((await speech(page)).spoken).toHaveLength(0) // nothing is read before Play
  const written = await page.getByTestId('step-explanation').textContent()
  await page.getByRole('button', { name: 'Play' }).first().click()
  await expect(stepText(page)).toHaveText(/^Step 5 of/, { timeout: 60_000 })
  const { spoken } = await speech(page)
  const byStep = new Map<string, typeof spoken>()
  for (const s of spoken) byStep.set(s.atStart.step, [...(byStep.get(s.atStart.step) ?? []), s])
  expect(byStep.size).toBeGreaterThanOrEqual(4)
  for (const [step, said] of byStep) {
    if (!/^Step [1-4] of/.test(step)) continue
    const words = said.map((s) => s.text).join(' ').split(/\s+/).filter(Boolean).length
    expect(said.length, step).toBeLessThanOrEqual(2)
    expect(words, step).toBeLessThanOrEqual(30)
    for (const s of said) {
      expect(s.interrupted, `"${s.text}" was cut off`).toBeFalsy()
      expect(s.atEnd, `"${s.text}"`).toEqual(s.atStart) // the step did not move while it was read
    }
  }
  // the written explanation stays the detailed one
  const first = byStep.get([...byStep.keys()][0])!.map((s) => s.text).join(' ')
  expect((written ?? '').length).toBeGreaterThan(first.length)
  // a step that changes memory names the change
  expect(spoken.some((s) => /q now points to x/.test(s.text))).toBe(true)
})

async function controlSpeech(
  page: Page,
  action: 'progress' | 'finishStep' | 'staleEnd'
) {
  await page.evaluate((action) => {
    const controls = (
      window as unknown as {
        __speechControl: Record<string, () => void>
      }
    ).__speechControl

    controls[action]()
  }, action)
}

test('Slow narration does not advance until completion',
  async ({ page }) => {
    test.setTimeout(90_000)

    await fakeSpeech(page, 0, true)
    await openLab(page)
    await page.clock.install()

    await page.getByRole('button', {
      name: 'Play'
    }).first().click()

    await expect.poll(async () =>
      (await speech(page)).spoken.length
    ).toBe(1)

    const step = await stepText(page).textContent()

    await page.clock.fastForward(45_000)
    await expect(stepText(page)).toHaveText(step!)

    await controlSpeech(page, 'progress')

    await page.clock.fastForward(45_000)
    await expect(stepText(page)).toHaveText(step!)

    await expect(
      page.getByTestId('voice-failed')
    ).toHaveCount(0)

    await controlSpeech(page, 'finishStep')
    await page.clock.runFor(1000)

    await expect(stepText(page)).toHaveText(
      /^Step 2 of/
    )
  }
)

test('Stalled narration stops without skipping the step',
  async ({ page }) => {
    test.setTimeout(90_000)

    await fakeSpeech(page, 0, true)
    await openLab(page)
    await page.clock.install()

    await page.getByRole('button', {
      name: 'Play'
    }).first().click()

    await expect.poll(async () =>
      (await speech(page)).spoken.length
    ).toBe(1)

    const step = await stepText(page).textContent()

    await page.clock.fastForward(65_000)

    await expect(
      page.getByTestId('voice-failed')
    ).toBeVisible()

    await expect(stepText(page)).toHaveText(step!)

    await page.getByRole('button', {
      name: 'Play'
    }).first().click()

    await expect(
      page.getByTestId('voice-failed')
    ).toHaveCount(0)

    await expect.poll(async () =>
      (await speech(page)).spoken.length
    ).toBeGreaterThan(1)

    await expect(stepText(page)).toHaveText(step!)
  }
)

test('Replay ignores completion from canceled narration',
  async ({ page }) => {
    test.setTimeout(90_000)

    await fakeSpeech(page, 0, true)
    await openLab(page)

    await page.getByRole('button', {
      name: 'Play'
    }).first().click()

    await expect.poll(async () =>
      (await speech(page)).spoken.length
    ).toBe(1)

    await page.getByRole('button', {
      name: 'Replay'
    }).first().click()

    await expect.poll(async () =>
      (await speech(page)).spoken.length
    ).toBe(2)

    await controlSpeech(page, 'staleEnd')
    await page.waitForTimeout(1000)

    await expect(stepText(page)).toHaveText(
      /^Step 1 of/
    )

    expect(
      (await speech(page)).spoken
    ).toHaveLength(2)

    await controlSpeech(page, 'finishStep')

    await expect(stepText(page)).toHaveText(
      /^Step 2 of/
    )
  }
)
