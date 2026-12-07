// The Verify page's auto-detect: polling every 5 s while visible, paused when hidden, 429 respected, and other tabs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { announceVerified, handOffToWaitingTab, watchVerification } from '../src/state/verifyWatch'
import { ServiceError } from '../src/services/errors'

/** A document whose visibility the test controls. */
function page() {
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as 'visible' | 'hidden' })
  vi.stubGlobal('document', doc)
  return (v: 'visible' | 'hidden') => { doc.visibilityState = v; doc.dispatchEvent(new Event('visibilitychange')) }
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('polling', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }))

  it('asks every 5 s while visible and stops once verified', async () => {
    page()
    const answers = [false, false, true]
    const check = vi.fn(async () => answers.shift()!)
    const stop = watchVerification(check)
    await vi.advanceTimersByTimeAsync(4999)
    expect(check).toHaveBeenCalledTimes(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(check).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(check).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(check).toHaveBeenCalledTimes(3) // verified: no more requests
    stop()
  })

  it('stops while the tab is hidden and checks again as soon as it is visible', async () => {
    const show = page()
    const check = vi.fn(async () => false)
    const stop = watchVerification(check)
    await vi.advanceTimersByTimeAsync(5000)
    expect(check).toHaveBeenCalledTimes(1)
    show('hidden')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(check).toHaveBeenCalledTimes(1)
    show('visible')
    await vi.advanceTimersByTimeAsync(0)
    expect(check).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(5000)
    expect(check).toHaveBeenCalledTimes(3)
    stop()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(check).toHaveBeenCalledTimes(3) // stopped when the page closes
  })

  it('a 429 waits for Retry-After, also when the tab comes back', async () => {
    const show = page()
    let calls = 0
    const check = vi.fn(async () => { if (++calls === 1) throw new ServiceError('RATE_LIMITED', 'Too many requests', 429, { retryAfterSec: 30 }); return false })
    const stop = watchVerification(check)
    await vi.advanceTimersByTimeAsync(5000)
    expect(check).toHaveBeenCalledTimes(1)
    show('hidden'); show('visible')
    await vi.advanceTimersByTimeAsync(29_000)
    expect(check).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1000)
    expect(check).toHaveBeenCalledTimes(2)
    stop()
  })
})

describe('other tabs', () => {
  it('a second tab checks at once when another tab announces the verification', async () => {
    page()
    const check = vi.fn(async () => true)
    const stop = watchVerification(check, 60_000) // the poll is far away: only the message can trigger it
    announceVerified() // as the tab that opened the link does
    await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(1))
    stop()
  })

  it('the link tab hands off to a waiting registration tab, which answers and checks at once even while hidden', async () => {
    const show = page()
    show('hidden') // the student is reading the link tab
    const check = vi.fn(async () => true)
    const stop = watchVerification(check, 60_000)
    expect(await handOffToWaitingTab()).toBe(true)
    await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(1))
    stop()
  })

  it('with no registration tab open, the handoff reports that nobody answered', async () => {
    page()
    expect(await handOffToWaitingTab(100)).toBe(false)
  })

  it('the password reset link and the verification link have separate signals: neither waiting tab answers the other', async () => {
    page()
    const verify = vi.fn(async () => true)
    const reset = vi.fn(async () => true)
    const stopVerify = watchVerification(verify, 60_000)
    const stopReset = watchVerification(reset, 60_000, 'password-reset')
    expect(await handOffToWaitingTab(800, 'password-reset')).toBe(true)
    await vi.waitFor(() => expect(reset).toHaveBeenCalledTimes(1))
    expect(verify).not.toHaveBeenCalled()
    stopReset()
    expect(await handOffToWaitingTab(200, 'password-reset')).toBe(false) // the reset tab is gone; the Verify tab stays quiet
    expect(verify).not.toHaveBeenCalled()
    stopVerify()
  })

  it('the storage event works as a fallback', async () => {
    page()
    const target = new EventTarget()
    vi.stubGlobal('addEventListener', target.addEventListener.bind(target))
    vi.stubGlobal('removeEventListener', target.removeEventListener.bind(target))
    const check = vi.fn(async () => true)
    const stop = watchVerification(check, 60_000)
    target.dispatchEvent(Object.assign(new Event('storage'), { key: 'cforge:v2:verified-at' }))
    await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(1))
    stop()
  })
})
