// API mode, with fetch mocked (no backend): how the client and the store handle email verification answers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApiServices } from '../src/services/api'
import { buildCatalog } from '../src/content/catalog'
import { DEFAULT_SETTINGS } from '../src/services/api/types'

type Reply = { status: number; body?: unknown; headers?: Record<string, string> }
const json = (r: Reply) => new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json', ...r.headers } })
const err = (status: number, code: string, details?: Record<string, unknown>) => ({ status, body: { error: { code, message: `${code} from the server`, details } } })

/** fetch answers by "METHOD /path" (path after /api/v1); unknown routes are 404. Records every call. */
function server(routes: Record<string, Reply | (() => Reply)>) {
  const calls: string[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? 'GET'} ${url.replace(/^.*\/api\/v1/, '')}`
    calls.push(key)
    const r = routes[key]
    return json(r ? (typeof r === 'function' ? r() : r) : err(404, 'NOT_FOUND'))
  }))
  return calls
}
const tokens = () => { let t: string | null = 'jwt'; return { get: () => t, set: (v: string | null) => { t = v } } }
const api = () => createApiServices('https://api.example', tokens())

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('API mode: resend and change-email limits (429)', () => {
  it('reads Retry-After from the header', async () => {
    server({ 'POST /auth/verification/resend': { ...err(429, 'RATE_LIMITED'), headers: { 'Retry-After': '42' } } })
    expect(await api().auth.resendVerification('a@example.com')).toEqual({ status: 'rate_limited', retryAfterSec: 42 })
  })
  it('falls back to error.details.retryAfterSec when the header is not readable', async () => {
    server({ 'PUT /auth/pending-email': err(429, 'RATE_LIMITED', { retryAfterSec: 1800 }) })
    expect(await api().auth.changePendingEmail('b@example.com')).toEqual({ status: 'rate_limited', retryAfterSec: 1800 })
  })
  it('falls back to 60 s when neither is there', async () => {
    server({ 'POST /auth/verification/resend': err(429, 'RATE_LIMITED') })
    expect(await api().auth.resendVerification('a@example.com')).toEqual({ status: 'rate_limited', retryAfterSec: 60 })
  })
  it('204 means sent; other errors are not hidden', async () => {
    server({ 'POST /auth/verification/resend': { status: 204 }, 'PUT /auth/pending-email': err(409, 'EMAIL_IN_USE') })
    expect(await api().auth.resendVerification('a@example.com')).toEqual({ status: 'ok' })
    await expect(api().auth.changePendingEmail('taken@example.com')).rejects.toMatchObject({ code: 'EMAIL_IN_USE', status: 409 })
  })
})

describe('API mode: the link (A6)', () => {
  const verify = async (r: Reply) => { server({ 'POST /auth/verify-email': r }); return (await api().auth.verifyEmail('t0k3n')).status }
  it('maps 200, 400, 409 and 410', async () => {
    expect(await verify({ status: 200, body: { status: 'verified' } })).toBe('verified')
    expect(await verify(err(400, 'BAD_REQUEST'))).toBe('invalid')
    expect(await verify(err(409, 'ALREADY_VERIFIED'))).toBe('already_verified')
    expect(await verify(err(410, 'BAD_REQUEST'))).toBe('expired')
  })
  it('sends the token in the body; a server error is not turned into a link state', async () => {
    const calls = server({ 'POST /auth/verify-email': err(500, 'INTERNAL') })
    await expect(api().auth.verifyEmail('t0k3n')).rejects.toMatchObject({ status: 500 })
    expect(calls).toEqual(['POST /auth/verify-email'])
  })
})

describe('API mode: 403 EMAIL_NOT_VERIFIED sends the student to the Verify page', () => {
  const student = (emailVerified?: boolean) => ({ id: 's1', displayName: 'Ana', email: 'ana@example.com', createdAt: '2026-11-29T00:00:00Z', demo: null, ...(emailVerified === undefined ? {} : { emailVerified }) })
  const session = (emailVerified?: boolean) => ({ token: 'jwt', expiresAt: '2026-12-29T00:00:00Z', student: student(emailVerified) })
  const data = () => ({
    'GET /content/catalog': { status: 200, body: buildCatalog() },
    'GET /progress/events': { status: 200, body: [] },
    'GET /progress/drafts': { status: 200, body: [] },
    'GET /me/settings': { status: 200, body: DEFAULT_SETTINGS },
  })
  // a fresh store in API mode per test; the page events go through a plain EventTarget (the tests run in Node)
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example')
    const et = new EventTarget()
    vi.stubGlobal('addEventListener', et.addEventListener.bind(et))
    vi.stubGlobal('dispatchEvent', et.dispatchEvent.bind(et))
  })
  const store = async () => { const s = await import('../src/state/store'); await s.boot(); return s }

  it('a missing emailVerified counts as not verified in API mode, and no data is fetched', async () => {
    const calls = server({ ...data(), 'POST /auth/login': { status: 200, body: session() } })
    const s = await store()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    expect(s.getState().phase).toBe('unverified')
    expect(calls).toEqual(['POST /auth/login'])
  })

  it('a 403 while loading the app (the cached flag said verified) ends on the Verify page, not an error', async () => {
    server({ ...data(), 'POST /auth/login': { status: 200, body: session(true) }, 'GET /content/catalog': err(403, 'EMAIL_NOT_VERIFIED') })
    const s = await store()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    expect(s.getState().phase).toBe('unverified')
    expect(s.getState().model).toBeNull()
  })

  it('a 403 in the middle of a session switches to the Verify page', async () => {
    let verified = true
    server({ ...data(), 'POST /auth/login': { status: 200, body: session(true) }, 'GET /progress/events': () => (verified ? { status: 200, body: [] } : err(403, 'EMAIL_NOT_VERIFIED')) })
    const s = await store()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    expect(s.getState().phase).toBe('ready')
    verified = false
    await expect(s.svc().progress.events()).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED', status: 403 })
    expect(s.getState().phase).toBe('unverified')
  })

  it('other 403s (e.g. a locked activity) do not', async () => {
    server({ ...data(), 'POST /auth/login': { status: 200, body: session(true) }, 'POST /evaluations': err(403, 'FORBIDDEN') })
    const s = await store()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    await expect(s.svc().evaluation.evaluate({ activityId: '1.1-E1', submission: { kind: 'code', code: '' } } as never)).rejects.toMatchObject({ status: 403 })
    expect(s.getState().phase).toBe('ready')
  })

  // ---- the emailed link (A6): verifies the address, authenticates nobody (B6-12)
  const auth = () => (vi.mocked(fetch).mock.calls as [string, RequestInit?][]).map(([u, i]) => `${u.replace(/^.*\/api\/v1/, '')} ${new Headers(i?.headers).get('Authorization') ?? '-'}`)

  it('another device (the phone, not signed in): the link verifies, signs nobody in, and ignores a session a server might still send', async () => {
    const calls = server({ ...data(), 'POST /auth/verify-email': { status: 200, body: { status: 'verified', session: { ...session(true), token: 'from-link' } } } })
    const s = await store()
    expect(s.getState().phase).toBe('signed_out')
    expect(await s.openVerifyLink('t0k3n')).toBe('verified')
    expect(s.getState().phase).toBe('signed_out')
    expect(s.getState().student).toBeNull()
    expect(calls).not.toContain('GET /content/catalog')
    expect(auth().some((c) => c.includes('from-link'))).toBe(false)
  })

  it('the registering browser opens the link itself: it continues with its own pending session', async () => {
    let verified = false
    server({
      ...data(),
      'POST /auth/login': { status: 200, body: session() },
      'GET /auth/me': () => ({ status: 200, body: student(verified) }),
      'GET /auth/verification-status': () => ({ status: 200, body: { verified } }),
      'POST /auth/verify-email': () => { verified = true; return { status: 200, body: { status: 'verified' } } },
    })
    const s = await store()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    expect(s.getState().phase).toBe('unverified')
    expect(await s.openVerifyLink('t0k3n')).toBe('signed_in')
    expect(s.getState().phase).toBe('ready')
    expect(auth()).toContain('/content/catalog Bearer jwt') // the registration session, not a new one
  })

  it('same browser with the registration tab still open: the link tab only confirms; the registration tab continues', async () => {
    let verified = false
    const calls = server({
      ...data(),
      'POST /auth/login': { status: 200, body: session() },
      'GET /auth/me': () => ({ status: 200, body: student(verified) }),
      'GET /auth/verification-status': () => ({ status: 200, body: { verified } }),
      'POST /auth/verify-email': () => { verified = true; return { status: 200, body: { status: 'verified' } } },
    })
    const s = await store()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    const { watchVerification } = await import('../src/state/verifyWatch')
    const registrationTab = vi.fn(async () => true) // stands in for the other tab's checkVerified
    const stop = watchVerification(registrationTab, 60_000)
    expect(await s.openVerifyLink('t0k3n')).toBe('continued_in_other_tab')
    await vi.waitFor(() => expect(registrationTab).toHaveBeenCalled())
    expect(s.getState().phase).toBe('unverified') // this (link) tab opened no Dashboard of its own
    expect(calls).not.toContain('GET /content/catalog')
    stop()
  })

  it('a pending session of a different account in this browser is not signed in by the link of another account', async () => {
    server({
      ...data(),
      'POST /auth/login': { status: 200, body: session() },
      'GET /auth/verification-status': { status: 200, body: { verified: false } },
      'POST /auth/verify-email': { status: 200, body: { status: 'verified' } },
    })
    const s = await store()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    expect(await s.openVerifyLink('t0k3n')).toBe('verified')
    expect(s.getState().phase).toBe('unverified')
  })

  it('the registering browser, verified on the phone: its own session opens the app without signing in again', async () => {
    let verified = false
    const calls = server({
      ...data(),
      'POST /auth/login': { status: 200, body: session() },
      'GET /auth/me': () => ({ status: 200, body: student(verified) }),
      'GET /auth/verification-status': () => ({ status: 200, body: { verified } }),
    })
    const s = await store()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    expect(await s.checkVerified()).toBe(false)
    verified = true // the link was opened on another device
    expect(await s.checkVerified()).toBe(true)
    expect(s.getState().phase).toBe('ready')
    expect(calls.filter((c) => c === 'POST /auth/login')).toHaveLength(1) // no second sign-in
    expect(auth()).toContain('/content/catalog Bearer jwt')
  })

  it('the registration session expired while waiting: polling stops and the sign-in page explains', async () => {
    server({ ...data(), 'POST /auth/login': { status: 200, body: session() }, 'GET /auth/verification-status': err(401, 'UNAUTHORIZED') })
    const s = await store()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    expect(await s.checkVerified()).toBe(true) // ends the watch
    expect(s.getState().phase).toBe('signed_out')
    expect(s.getState().authNote).toMatch(/session on this browser has ended/)
  })

  it('a temporary connection failure while waiting changes nothing; the next check succeeds', async () => {
    let up = false
    server({ ...data(), 'POST /auth/login': { status: 200, body: session() }, 'GET /auth/me': { status: 200, body: student(true) }, 'GET /auth/verification-status': () => (up ? { status: 200, body: { verified: true } } : err(503, 'INTERNAL')) })
    const s = await store()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    await expect(s.checkVerified()).rejects.toMatchObject({ status: 503 })
    expect(s.getState().phase).toBe('unverified')
    up = true
    expect(await s.checkVerified()).toBe(true)
    expect(s.getState().phase).toBe('ready')
  })

  it('expired, invalid and used links change nothing', async () => {
    const replies: Reply[] = [err(410, 'BAD_REQUEST'), err(400, 'BAD_REQUEST'), err(409, 'ALREADY_VERIFIED')]
    server({ ...data(), 'POST /auth/verify-email': () => replies.shift()! })
    const s = await store()
    for (const want of ['expired', 'invalid', 'already_verified']) {
      expect(await s.openVerifyLink('t0k3n')).toBe(want)
      expect(s.getState().phase).toBe('signed_out')
    }
  })
})
