// Email verification in demo mode: links, expiry, cooldown, hourly limit and email changes. Date is faked; nothing else is.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockServices, VERIFY } from '../src/services/mock'
import { MemoryStore } from '../src/services/mock/db'

const T0 = new Date('2026-11-29T08:00:00Z').getTime()
const at = (sec: number) => vi.setSystemTime(T0 + sec * 1000)

async function signUp(kv = new MemoryStore(), email = 'ana@example.com') {
  const s = createMockServices(kv)
  const r = await s.auth.register({ displayName: 'Ana', email, password: 'password123' })
  return { s, r, kv, token: () => s.auth.mockInbox()!.token }
}

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); at(0) })
afterEach(() => vi.useRealTimers())

describe('email verification (demo mode)', () => {
  it('a new account starts unverified and is signed in; a demo scenario starts verified', async () => {
    const { s, r } = await signUp()
    expect(r.status).toBe('pending_verification')
    expect(r.email).toBe('ana@example.com')
    expect((await s.auth.current())?.emailVerified).toBe(false)
    expect(await s.auth.getVerificationStatus()).toEqual({ verified: false })
    const demo = await createMockServices(new MemoryStore()).auth.register({ displayName: 'Demo', email: 'demo@cforge.demo', password: 'x'.repeat(12), demo: { scenario: 'A', title: 'A' } })
    expect(demo.status).toBe('verified')
  })

  it('older local accounts without the flag count as verified', async () => {
    const kv = new MemoryStore()
    const { s } = await signUp(kv)
    s.db.saveAccounts(s.db.accounts().map(({ emailVerified: _e, ...a }) => a))
    expect((await s.auth.current())?.emailVerified).toBe(true)
  })

  it('the link verifies once; using it again says already verified', async () => {
    const { s, token } = await signUp()
    const t = token()
    expect(await s.auth.verifyEmail(t)).toEqual({ status: 'verified' })
    expect(await s.auth.getVerificationStatus()).toEqual({ verified: true })
    expect(await s.auth.verifyEmail(t)).toEqual({ status: 'already_verified' })
    expect(s.auth.mockInbox()).toBeNull()
  })

  it('an unknown or garbled token is not valid', async () => {
    const { s } = await signUp()
    expect(await s.auth.verifyEmail('nope')).toEqual({ status: 'invalid' })
    expect(await s.auth.verifyEmail('')).toEqual({ status: 'invalid' })
  })

  it('a link expires after 24 hours', async () => {
    const { s, token } = await signUp()
    const t = token()
    at(VERIFY.tokenHours * 3600 + 1)
    expect(await s.auth.verifyEmail(t)).toEqual({ status: 'expired' })
    expect(await s.auth.getVerificationStatus()).toEqual({ verified: false })
  })

  it('resend waits 60 s after the last email, then replaces the old link', async () => {
    const { s, token } = await signUp()
    const first = token()
    at(10)
    expect(await s.auth.resendVerification('ana@example.com')).toEqual({ status: 'rate_limited', retryAfterSec: 50 })
    at(60)
    expect(await s.auth.resendVerification('ana@example.com')).toEqual({ status: 'ok' })
    expect(token()).not.toBe(first)
    expect(await s.auth.verifyEmail(first)).toEqual({ status: 'invalid' })
    expect(await s.auth.verifyEmail(token())).toEqual({ status: 'verified' })
  })

  it('at most 5 emails an hour (the sign-up email counts)', async () => {
    const { s } = await signUp()
    for (let i = 1; i <= 4; i++) { at(i * 61); expect(await s.auth.resendVerification('ana@example.com')).toEqual({ status: 'ok' }) }
    at(5 * 61)
    const r = await s.auth.resendVerification('ana@example.com')
    expect(r).toEqual({ status: 'rate_limited', retryAfterSec: 3600 - 5 * 61 })
    at(3600 + 1)
    expect(await s.auth.resendVerification('ana@example.com')).toEqual({ status: 'ok' })
  })

  it('a different email gets a new link; an email of another account is refused', async () => {
    const kv = new MemoryStore()
    await signUp(kv, 'taken@example.com')
    const { s, token } = await signUp(kv, 'ana@example.com')
    const old = token()
    await expect(s.auth.changePendingEmail('Taken@example.com')).rejects.toMatchObject({ code: 'EMAIL_IN_USE', status: 409 })
    await expect(s.auth.changePendingEmail('not-an-email')).rejects.toMatchObject({ status: 422 })
    at(61)
    expect(await s.auth.changePendingEmail('ana.new@example.com')).toEqual({ status: 'ok' })
    expect((await s.auth.current())?.email).toBe('ana.new@example.com')
    expect(s.auth.mockInbox()?.email).toBe('ana.new@example.com')
    expect(await s.auth.verifyEmail(old)).toEqual({ status: 'invalid' })
    expect(await s.auth.verifyEmail(token())).toEqual({ status: 'verified' })
    await expect(s.auth.changePendingEmail('other@example.com')).rejects.toMatchObject({ code: 'ALREADY_VERIFIED', status: 409 })
  })

  it('a typo fixed right after sign-up (inside the 60 s cooldown) still gets a working link', async () => {
    const { s, token } = await signUp()
    at(10)
    expect(await s.auth.changePendingEmail('ana.fixed@example.com')).toEqual({ status: 'ok' })
    expect(s.auth.mockInbox()?.email).toBe('ana.fixed@example.com')
    expect(await s.auth.verifyEmail(token())).toEqual({ status: 'verified' })
  })

  it('when the hourly limit is reached, changing the email is refused and changes nothing', async () => {
    const { s, token } = await signUp()
    for (let i = 1; i <= 4; i++) { at(i * 61); await s.auth.resendVerification('ana@example.com') }
    const before = token()
    at(5 * 61)
    expect((await s.auth.changePendingEmail('ana.new@example.com')).status).toBe('rate_limited')
    expect((await s.auth.current())?.email).toBe('ana@example.com')
    expect(token()).toBe(before)
    expect(await s.auth.verifyEmail(before)).toEqual({ status: 'verified' })
  })
})
