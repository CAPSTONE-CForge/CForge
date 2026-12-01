// Password and profile (A9-A12): the in-memory test server, and how the API client maps the server's answers.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryServices } from './support/memoryServices'
import { createApiServices } from '../src/services/api'

describe('in-memory test server: edit name and change password', () => {
  const signedUp = async () => {
    const s = createMemoryServices()
    await s.auth.register({ displayName: 'Ana', email: 'ana@example.com', password: 'password123' })
    return s
  }
  it('renames the student (trimmed, 1 to 60 characters)', async () => {
    const s = await signedUp()
    expect((await s.auth.updateName('  Ana Cruz ')).displayName).toBe('Ana Cruz')
    expect((await s.auth.current())?.displayName).toBe('Ana Cruz')
    await expect(s.auth.updateName('   ')).rejects.toMatchObject({ code: 'VALIDATION', status: 422 })
    await expect(s.auth.updateName('x'.repeat(61))).rejects.toMatchObject({ code: 'VALIDATION' })
  })
  it('needs the current password; afterwards only the new one signs in', async () => {
    const s = await signedUp()
    await expect(s.auth.changePassword('wrong-one', 'newpass123')).rejects.toMatchObject({ code: 'WRONG_PASSWORD', status: 422 })
    await expect(s.auth.changePassword('password123', 'short')).rejects.toMatchObject({ code: 'VALIDATION' })
    await s.auth.changePassword('password123', 'newpass123')
    await s.auth.logout()
    await expect(s.auth.login({ email: 'ana@example.com', password: 'password123' })).rejects.toMatchObject({ status: 401 })
    expect((await s.auth.login({ email: 'ana@example.com', password: 'newpass123' })).student.email).toBe('ana@example.com')
  })
})

describe('API mode: password and profile', () => {
  afterEach(() => vi.unstubAllGlobals())
  const reply = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })))
  const err = (code: string) => ({ error: { code, message: `${code} from the server` } })
  const setup = () => {
    let token: string | null = 'jwt'
    const api = createApiServices('https://api.example', { get: () => token, set: (t) => { token = t } })
    return { api, token: () => token }
  }
  const sent = () => (vi.mocked(fetch).mock.calls[0] as [string, RequestInit])

  it('forgot password: 204 is sent, 429 is rate limited with Retry-After', async () => {
    reply(204)
    expect(await setup().api.auth.requestPasswordReset('a@example.com')).toEqual({ status: 'ok' })
    expect(sent()[0]).toBe('https://api.example/api/v1/auth/password/forgot')
    reply(429, err('RATE_LIMITED'), { 'Retry-After': '300' })
    expect(await setup().api.auth.requestPasswordReset('a@example.com')).toEqual({ status: 'rate_limited', retryAfterSec: 300 })
  })
  it('reset: the session the server returns signs this browser in with the new password', async () => {
    const session = { token: 'new-jwt', expiresAt: '2026-12-31T00:00:00.000Z', student: { id: 's1', displayName: 'Ana', email: 'a@example.com', createdAt: '2026-11-30T00:00:00Z', emailVerified: true } }
    reply(200, { status: 'ok', session })
    const a = setup()
    expect(await a.api.auth.resetPassword('t0k3n', 'newpass123')).toEqual({ status: 'ok', session })
    expect(a.token()).toBe('new-jwt')
  })
  it('reset: 204 (a server that returns no session) ends this browser\'s session; 410 expired; 400 invalid; other errors are not hidden', async () => {
    reply(204)
    const a = setup()
    expect(await a.api.auth.resetPassword('t0k3n', 'newpass123')).toEqual({ status: 'ok' })
    expect(a.token()).toBeNull()
    reply(410, err('BAD_REQUEST'))
    expect(await setup().api.auth.resetPassword('t', 'newpass123')).toEqual({ status: 'expired' })
    reply(400, err('BAD_REQUEST'))
    expect(await setup().api.auth.resetPassword('t', 'newpass123')).toEqual({ status: 'invalid' })
    reply(422, err('VALIDATION'))
    await expect(setup().api.auth.resetPassword('t', 'short')).rejects.toMatchObject({ code: 'VALIDATION' })
  })
  it('a wrong current password is 422 WRONG_PASSWORD and keeps the session', async () => {
    reply(422, err('WRONG_PASSWORD'))
    const a = setup()
    await expect(a.api.auth.changePassword('nope', 'newpass123')).rejects.toMatchObject({ code: 'WRONG_PASSWORD', status: 422 })
    expect(a.token()).toBe('jwt')
    expect(sent()[1].method).toBe('PUT')
  })
  it('edit name is PATCH /me and returns the student', async () => {
    reply(200, { id: 's1', displayName: 'Ana Cruz', email: 'a@example.com', createdAt: '2026-11-30T00:00:00Z', demo: null, emailVerified: true })
    expect((await setup().api.auth.updateName('Ana Cruz')).displayName).toBe('Ana Cruz')
    expect(sent()[0]).toBe('https://api.example/api/v1/me')
    expect(sent()[1].method).toBe('PATCH')
  })
})
