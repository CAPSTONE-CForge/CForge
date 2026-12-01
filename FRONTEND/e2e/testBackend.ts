// The browser tests' backend: Playwright answers /api/v1/* itself, so no server or email is involved. Test-only.
// Auth, verification, password and profile (A1-A12) are handled here, as docs/API_CONTRACT.md describes; protected data
// answers 403 EMAIL_NOT_VERIFIED until verified. Content, progress, evaluation and the tutor go to the reference server
// (tests/support/reference-server): the real grader, lock check and event log, in memory.
import type { BrowserContext, Route } from '@playwright/test'
import { ServiceError } from '../src/services/errors'
import { createReferenceServices } from '../tests/support/reference-server'
import { LEARNER_CASES, learnerFor, type CaseId } from '../tests/support/learner-cases'

type Account = { id: string; displayName: string; email: string; password: string; verified: boolean; createdAt: string }
type Link = { accountId: string; email: string; used: boolean; replaced: boolean; expiresAt: number }

/** `sessionOnVerify`: A6 returns a session (the new contract); false behaves like a server that does not. */
export async function testBackend(context: BrowserContext, base: string, opts: { sessionOnVerify?: boolean } = {}) {
  /** The tutor: `ai` answers as a language model would (source "ai"); `busy` answers 429 with Retry-After. */
  const tutor = { ai: false, busy: false, retryAfterSec: 30 }
  /** `down`: the server cannot be reached (every request fails like a dropped connection). */
  const net = { down: false }
  const ref = createReferenceServices()
  /** Make the reference server act for this account (same id, so its events and drafts are this student's). */
  const bind = (a: Account) => {
    const list = ref.db.accounts().filter((x) => x.id !== a.id)
    ref.db.saveAccounts([...list, { id: a.id, displayName: a.displayName, email: a.email, createdAt: a.createdAt, emailVerified: true, salt: '', passwordHash: '' }])
    ref.db.setSession({ token: 'reference', studentId: a.id, expiresAt: new Date(Date.now() + 864e5).toISOString() })
  }
  const accounts: Account[] = []
  const links = new Map<string, Link>()
  const sessions = new Map<string, string>()
  const resets = new Map<string, { accountId: string; used: boolean; expiresAt: number }>()
  const sent: Record<string, number[]> = {}
  const calls: string[] = []
  let n = 0
  const student = (a: Account) => ({ id: a.id, displayName: a.displayName, email: a.email, createdAt: a.createdAt, emailVerified: a.verified })
  const session = (a: Account) => {
    const token = `session-${++n}`
    sessions.set(token, a.id)
    return { token, expiresAt: new Date(Date.now() + 864e5).toISOString(), student: student(a) }
  }
  const issue = (a: Account) => {
    for (const l of links.values()) if (l.accountId === a.id && !l.used) l.replaced = true
    const token = `link${++n}x${Date.now()}`
    links.set(token, { accountId: a.id, email: a.email, used: false, replaced: false, expiresAt: Date.now() + 24 * 3600_000 })
    ;(sent[a.id] ??= []).push(Date.now())
    return token
  }
  /** 60 s after the last email, at most 5 an hour; `cooldown` false for a new address. */
  const limit = (a: Account, cooldown = true) => {
    const now = Date.now()
    const hour = (sent[a.id] ?? []).filter((t) => now - t < 3600_000)
    if (hour.length >= 5) return Math.ceil((hour[0] + 3600_000 - now) / 1000)
    const last = hour.at(-1)
    if (cooldown && last !== undefined && now - last < 60_000) return Math.ceil((last + 60_000 - now) / 1000)
    return 0
  }
  const add = (email: string, displayName = 'Ana Student', verified = false) => {
    const a: Account = { id: `s${++n}`, displayName, email: email.toLowerCase(), password: 'password123', verified, createdAt: new Date().toISOString() }
    accounts.push(a)
    return a
  }
  const byEmail = (email: string) => accounts.find((a) => a.email === email.toLowerCase())!

  await context.route(`${base}/api/v1/**`, async (route: Route) => {
    if (net.down) return route.abort('internetdisconnected')
    const req = route.request()
    const path = new URL(req.url()).pathname.replace(/^\/api\/v1/, '')
    const key = `${req.method()} ${path}`
    calls.push(key)
    const body = (req.postData() ? req.postDataJSON() : {}) as Record<string, string>
    const me = accounts.find((a) => a.id === sessions.get((req.headers().authorization ?? '').replace(/^Bearer /, '')))
    const send = (status: number, json?: unknown, headers: Record<string, string> = {}) =>
      route.fulfill({ status, headers: { 'Content-Type': 'application/json', ...headers }, body: json === undefined ? '' : JSON.stringify(json) })
    const fail = (status: number, code: string, message: string, details?: Record<string, unknown>, headers?: Record<string, string>) =>
      send(status, { error: { code, message, details } }, headers)
    const limited = (sec: number) => fail(429, 'RATE_LIMITED', 'Please wait before asking for another email.', { retryAfterSec: sec }, { 'Retry-After': String(sec) })

    if (key === 'POST /auth/register') {
      if (accounts.some((a) => a.email === body.email.toLowerCase())) return fail(409, 'CONFLICT', 'An account with this email already exists.')
      const a = add(body.email, body.displayName)
      issue(a)
      return send(201, { status: 'pending_verification', email: a.email, session: session(a) })
    }
    if (key === 'POST /auth/login') {
      const a = accounts.find((x) => x.email === body.email.toLowerCase() && x.password === body.password)
      return a ? send(200, session(a)) : fail(401, 'UNAUTHORIZED', 'The email or password is not correct.')
    }
    if (key === 'POST /auth/verify-email') {
      const l = links.get(body.token)
      if (!l || l.replaced) return fail(400, 'BAD_REQUEST', 'This verification link is invalid.')
      const a = accounts.find((x) => x.id === l.accountId)!
      if (l.used || a.verified) return fail(409, 'ALREADY_VERIFIED', 'Your email is already verified.')
      if (l.email !== a.email) return fail(400, 'BAD_REQUEST', 'This verification link is invalid.')
      if (Date.now() > l.expiresAt) return fail(410, 'BAD_REQUEST', 'This verification link has expired.')
      l.used = true
      a.verified = true
      return send(200, opts.sessionOnVerify ? { status: 'verified', session: session(a) } : { status: 'verified' })
    }
    if (key === 'POST /auth/password/forgot') {
      const a = accounts.find((x) => x.email === body.email.toLowerCase())
      if (a) { for (const r of resets.values()) if (r.accountId === a.id) r.used = true; resets.set(`reset${++n}x${Date.now()}`, { accountId: a.id, used: false, expiresAt: Date.now() + 3600_000 }) }
      return send(204) // the same answer whether or not the account exists
    }
    if (key === 'POST /auth/password/reset') {
      const r = resets.get(body.token)
      if (!r || r.used) return fail(400, 'BAD_REQUEST', 'This reset link is invalid.')
      if (Date.now() > r.expiresAt) return fail(410, 'BAD_REQUEST', 'This reset link has expired.')
      if ((body.newPassword ?? '').length < 8) return fail(422, 'VALIDATION', 'Use at least 8 characters.')
      r.used = true
      accounts.find((a) => a.id === r.accountId)!.password = body.newPassword
      for (const [t, id] of sessions) if (id === r.accountId) sessions.delete(t) // every session ends
      return send(204)
    }
    if (!me) return fail(401, 'UNAUTHORIZED', 'Please sign in again.')
    if (key === 'POST /auth/logout') { sessions.delete((req.headers().authorization ?? '').replace(/^Bearer /, '')); return send(204) }
    if (key === 'GET /auth/me') return send(200, student(me))
    if (key === 'GET /auth/verification-status') return send(200, { verified: me.verified })
    if (key === 'POST /auth/verification/resend') {
      if (me.verified) return send(204)
      const wait = limit(me)
      if (wait) return limited(wait)
      issue(me)
      return send(204)
    }
    if (key === 'PUT /auth/pending-email') {
      if (me.verified) return fail(409, 'ALREADY_VERIFIED', 'Your email is already verified.')
      const email = body.email.toLowerCase()
      if (accounts.some((a) => a.email === email && a !== me)) return fail(409, 'EMAIL_IN_USE', 'This email already belongs to another account. Use a different one, or sign in to that account.')
      const wait = limit(me, email === me.email)
      if (wait) return limited(wait)
      me.email = email
      issue(me)
      return send(204)
    }
    if (!me.verified) return fail(403, 'EMAIL_NOT_VERIFIED', 'Verify your email address before continuing.')
    if (key === 'PATCH /me') {
      const name = (body.displayName ?? '').trim()
      if (!name || name.length > 60) return fail(422, 'VALIDATION', 'Enter a name with 1 to 60 characters.')
      me.displayName = name
      return send(200, student(me))
    }
    if (key === 'PUT /auth/password') {
      if (body.currentPassword !== me.password) return fail(422, 'WRONG_PASSWORD', 'Your current password is not correct.')
      if ((body.newPassword ?? '').length < 8) return fail(422, 'VALIDATION', 'Use at least 8 characters.')
      me.password = body.newPassword
      return send(204)
    }
    // ---- everything else: the reference server, acting for this student
    bind(me)
    const call = async (fn: () => Promise<unknown>, status = 200) => {
      try {
        const r = await fn()
        return r === undefined ? send(204) : send(status, r)
      } catch (e) {
        if (e instanceof ServiceError) return fail(e.status, e.code, e.message, e.details)
        throw e
      }
    }
    const json = body as never
    const tail = (prefix: string) => decodeURIComponent(path.slice(prefix.length))
    if (key === 'GET /content/catalog') return call(() => ref.content.catalog())
    if (req.method() === 'GET' && path.startsWith('/content/activities/')) return call(() => ref.content.activity(tail('/content/activities/')))
    if (key === 'GET /progress/events') return call(() => ref.progress.events())
    if (key === 'POST /progress/events') return call(() => ref.progress.append((body as unknown as { events: never }).events), 201)
    if (key === 'GET /progress/drafts') return call(() => ref.progress.drafts())
    if (req.method() === 'PUT' && path.startsWith('/progress/drafts/')) return call(() => ref.progress.saveDraft(tail('/progress/drafts/'), body.code, body.updatedAt))
    if (key === 'DELETE /progress') return call(() => ref.progress.reset())
    if (key === 'GET /me/settings') return call(() => ref.progress.settings())
    if (key === 'PUT /me/settings') return call(() => ref.progress.saveSettings(json))
    if (key === 'POST /evaluations') return call(() => ref.evaluation.evaluate(json), 201)
    if (key === 'POST /evaluations/items') return call(() => ref.evaluation.evaluateItem(json), 201)
    if (key === 'POST /tutor/hints' || key === 'POST /tutor/ask') {
      if (tutor.busy) return fail(429, 'RATE_LIMITED', 'Too many tutor requests.', { retryAfterSec: tutor.retryAfterSec }, { 'Retry-After': String(tutor.retryAfterSec) })
      if (key === 'POST /tutor/ask') return call(async () => { const r = await ref.tutor.ask(json); return tutor.ai ? { ...r, text: 'Look at the frame of the function that is running now.', simulated: false, source: 'ai' } : r })
      return call(async () => { const r = await ref.tutor.hint(json); return tutor.ai ? { ...r, hint: { ...r.hint, text: 'Read the line where the function is called.', source: 'ai' } } : r })
    }
    return fail(404, 'NOT_FOUND', `No route for ${key}.`)
  })

  const api = {
    calls,
    tutor,
    net,
    /** The account the browser helpers signed up last (e2e/util.ts). */
    current: { email: '' },
    /** Replay a scripted learner case for this account on the server (tests/support/learner-cases); returns the route it ends on. */
    seed: async (email: string, id: CaseId) => { bind(byEmail(email)); return LEARNER_CASES[id].build(await learnerFor(ref)) },
    /** A draft saved earlier (e.g. on another device). */
    saveDraft: async (email: string, activityId: string, code: string) => { bind(byEmail(email)); await ref.progress.saveDraft(activityId, code) },
    /** An account created outside this browser (e.g. signed up on another device). */
    add,
    /** The newest unused link of this email, as the email would carry it. */
    linkFor: (email: string) => {
      const a = byEmail(email)
      const token = [...links].filter(([, l]) => l.accountId === a.id && !l.used && !l.replaced).at(-1)?.[0]
      if (!token) throw new Error(`No open link for ${email}`)
      return `/#/verify-email?token=${token}`
    },
    issueLink: (email: string) => `/#/verify-email?token=${issue(byEmail(email))}`,
    /** The student opens the link on another device: this browser hears nothing, only the server changes. */
    verifyElsewhere: (email: string) => { byEmail(email).verified = true },
    /** The newest unused password-reset link of this email (A9 must have been asked first). */
    resetLinkFor: (email: string) => {
      const id = byEmail(email).id
      const token = [...resets].filter(([, r]) => r.accountId === id && !r.used).at(-1)?.[0]
      if (!token) throw new Error(`No open reset link for ${email}`)
      return `/#/reset-password?token=${token}`
    },
    expireResetLinks: (email: string) => { for (const r of resets.values()) if (r.accountId === byEmail(email).id) r.expiresAt = 0 },
    expireLinks: (email: string) => { for (const l of links.values()) if (l.accountId === byEmail(email).id) l.expiresAt = 0 },
    /** Pretend five emails went out in the last ten minutes. */
    fillHour: (email: string) => { const now = Date.now(); sent[byEmail(email).id] = [0, 1, 2, 3, 4].map((i) => now - 600_000 + i * 70_000) },
  }
  installed.set(context, api)
  return api
}

export type TestBackend = Awaited<ReturnType<typeof testBackend>>
const installed = new WeakMap<BrowserContext, TestBackend>()
/** The test backend of this browser context, installed on first use. */
export async function apiFor(context: BrowserContext, base: string): Promise<TestBackend> {
  return installed.get(context) ?? testBackend(context, base)
}
