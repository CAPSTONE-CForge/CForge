// Email verification in demo mode: no email can be sent, so there is nothing to verify.
import { describe, expect, it } from 'vitest'
import { createReferenceServices } from './support/reference-server'
import { MemoryStore } from '../src/services/storage'

describe('email verification (demo mode)', () => {
  it('a new sign-up counts as verified and is signed in', async () => {
    const s = createReferenceServices(new MemoryStore())
    const r = await s.auth.register({ displayName: 'Ana', email: 'ana@example.com', password: 'password123' })
    expect(r.status).toBe('verified')
    expect(r.session.student.emailVerified).toBe(true)
    expect((await s.auth.current())?.emailVerified).toBe(true)
    expect(await s.auth.getVerificationStatus()).toEqual({ verified: true })
  })

  it('older local accounts saved as unverified count as verified too', async () => {
    const s = createReferenceServices(new MemoryStore())
    await s.auth.register({ displayName: 'Ana', email: 'ana@example.com', password: 'password123' })
    s.db.saveAccounts(s.db.accounts().map((a) => ({ ...a, emailVerified: false })))
    expect((await s.auth.current())?.emailVerified).toBe(true)
  })

  it('the verification calls have nothing to do', async () => {
    const s = createReferenceServices(new MemoryStore())
    await s.auth.register({ displayName: 'Ana', email: 'ana@example.com', password: 'password123' })
    expect(await s.auth.verifyEmail('anything')).toEqual({ status: 'already_verified' })
    expect(await s.auth.resendVerification('ana@example.com')).toEqual({ status: 'ok' })
    await expect(s.auth.changePendingEmail('b@example.com')).rejects.toMatchObject({ code: 'ALREADY_VERIFIED', status: 409 })
  })
})
