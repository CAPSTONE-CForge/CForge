// A stand-in backend for browser tests in API mode: Playwright answers /api/v1/* itself, so no server or email is involved.
// Follows docs/API_CONTRACT.md for auth, verification, password and profile (A1-A12); protected data answers 403 EMAIL_NOT_VERIFIED until verified.
import type { BrowserContext, Route } from '@playwright/test'
import { buildCatalog, toActivityDTO } from '../src/content/catalog'
import { ACT } from '../src/content/bank'
import { grade } from '../src/engine/grading/evaluate'
import { DEFAULT_SETTINGS } from '../src/services/api/types'

type Account = { id: string; displayName: string; email: string; password: string; verified: boolean; createdAt: string }
type Link = { accountId: string; email: string; used: boolean; replaced: boolean; expiresAt: number }

/** `sessionOnReset`: by default A10 follows the contract (a session only for the browser that asked, proven by its
 *  request id); false never returns one, true always does (an older server). `sessionOnVerify`:
 *  simulates an older server whose A6 still returned a session; the contract now returns none (B6-12) and the client
 *  must ignore one if it comes. */
export async function fakeApi(context: BrowserContext, base: string, opts: { sessionOnVerify?: boolean; sessionOnReset?: boolean } = {}) {
  /** The AI tutor's state: `busy` answers 429 with Retry-After. */
  const tutor = { busy: false, retryAfterSec: 30 }
  /** `down`: the server cannot be reached (every request fails like a dropped connection). */
  const net = { down: false }
  const drafts = new Map<string, { activityId: string; code: string; updatedAt: string }>()
  const events: Record<string, unknown>[] = []
  const graded = new Map<string, unknown>() // clientRequestId → response (E1 idempotency)
  const accounts: Account[] = []
  const links = new Map<string, Link>()
  const sessions = new Map<string, string>()
  const resets = new Map<string, { accountId: string; used: boolean; expiresAt: number; requestId: string; sentAt: number; usedAt?: number }>()
  const sent: Record<string, number[]> = {}
  const calls: string[] = []
  let n = 0
  let catalog: unknown
  const student = (a: Account) => ({ id: a.id, displayName: a.displayName, email: a.email, createdAt: a.createdAt, demo: null, emailVerified: a.verified })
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

  const handler = async (route: Route) => {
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
      const requestId = `req${++n}x${Date.now()}`
      if (a) { for (const r of resets.values()) if (r.accountId === a.id && !r.usedAt) r.used = true; resets.set(`reset${++n}x${Date.now()}`, { accountId: a.id, used: false, expiresAt: Date.now() + 3600_000, requestId, sentAt: ++n }) }
      return send(200, { requestId }) // the same answer whether or not the account exists
    }
    if (key === 'POST /auth/password/reset-status') {
      const asked = [...resets.values()].find((r) => r.requestId === body.requestId)
      const done = !!asked && [...resets.values()].some((u) => u.accountId === asked.accountId && u.usedAt !== undefined && u.sentAt >= asked.sentAt)
      return send(200, { status: done ? 'reset' : 'pending' })
    }
    if (key === 'POST /auth/password/reset') {
      const r = resets.get(body.token)
      if (!r || r.used) return fail(400, 'BAD_REQUEST', 'This reset link is invalid.')
      if (Date.now() > r.expiresAt) return fail(410, 'BAD_REQUEST', 'This reset link has expired.')
      if ((body.newPassword ?? '').length < 8) return fail(422, 'VALIDATION', 'Use at least 8 characters.')
      r.used = true
      r.usedAt = Date.now()
      const a = accounts.find((x) => x.id === r.accountId)!
      a.password = body.newPassword
      for (const [t, id] of sessions) if (id === r.accountId) sessions.delete(t) // every older session ends
      const signIn = opts.sessionOnReset ?? body.requestId === r.requestId // only the browser that asked
      return signIn ? send(200, { status: 'ok', session: session(a) }) : send(200, { status: 'ok' })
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
    if (key === 'GET /content/catalog') return send(200, (catalog ??= buildCatalog()))
    if (key === 'GET /progress/events') return send(200, events.filter((e) => e.studentId === me.id))
    if (key === 'GET /progress/drafts') return send(200, [...drafts.values()])
    if (req.method() === 'PUT' && path.startsWith('/progress/drafts/')) {
      const activityId = decodeURIComponent(path.slice('/progress/drafts/'.length))
      const kept = drafts.get(activityId)
      if (kept && body.updatedAt && kept.updatedAt > body.updatedAt) return send(200, kept) // the newer draft wins
      const d = { activityId, code: body.code, updatedAt: body.updatedAt ?? new Date().toISOString() }
      drafts.set(activityId, d)
      return send(200, d)
    }
    if (key === 'POST /evaluations') {
      const r = body as unknown as { activityId: string; submission: never; context: string; clientRequestId?: string; clientSubmittedAt?: string }
      if (r.clientRequestId && graded.has(r.clientRequestId)) return send(200, graded.get(r.clientRequestId))
      const a = ACT[r.activityId]
      const submissionNo = events.filter((e) => e.type === 'attempt' && (e.payload as { activityId: string }).activityId === a.id).length + 1
      const evaluation = grade({ activity: a, submission: r.submission, context: r.context as never, submissionNo, id: `eval${++n}`, now: new Date().toISOString() })
      const event = {
        id: `ev${++n}`, studentId: me.id, ts: new Date().toISOString(), schemaVersion: 1, type: 'attempt',
        payload: {
          evaluationId: evaluation.id, activityId: a.id, objective: a.so, difficulty: a.diff, kind: a.kind, context: r.context, submissionNo,
          passed: evaluation.passed, compiled: evaluation.compiled, testsPassed: evaluation.tests.filter((t) => t.passed).length, testsTotal: evaluation.tests.length,
          checksPassed: evaluation.checks.filter((c) => c.passed).length, checksTotal: evaluation.checks.length,
          passedSkills: [], failedSkills: [], diagnosis: evaluation.diagnosis, assistance: { hintMax: 0, visualizerBeforePass: false, revealed: false },
          clientRequestId: r.clientRequestId, clientSubmittedAt: r.clientSubmittedAt,
        },
      }
      events.push(event)
      const res = { evaluation, event }
      if (r.clientRequestId) graded.set(r.clientRequestId, res)
      return send(201, res)
    }
    if (req.method() === 'GET' && path.startsWith('/content/activities/')) {
      const a = ACT[decodeURIComponent(path.slice('/content/activities/'.length))]
      return a ? send(200, toActivityDTO(a)) : fail(404, 'NOT_FOUND', 'Unknown activity.')
    }
    if (key === 'POST /tutor/hints' || key === 'POST /tutor/ask') {
      if (tutor.busy) return fail(429, 'RATE_LIMITED', 'Too many tutor requests.', { retryAfterSec: tutor.retryAfterSec }, { 'Retry-After': String(tutor.retryAfterSec) })
      const kind = key === 'POST /tutor/ask' ? 'tutor' : 'hint'
      const event = { id: `ev${++n}`, studentId: me.id, ts: new Date().toISOString(), schemaVersion: 1, type: 'assist', payload: { activityId: body.activityId, kind, ...(kind === 'hint' ? { level: body.level } : {}), source: 'student' } }
      if (key === 'POST /tutor/ask') return send(200, { text: 'Look at the frame of the function that is running now.', simulated: false, source: 'ai', event })
      return send(200, { hint: { level: body.level, title: 'Where to look', text: 'Read the line where the function is called.', source: 'ai' }, event })
    }
    if (key === 'GET /me/settings') return send(200, { ...DEFAULT_SETTINGS, theme: 'dark' })
    return fail(404, 'NOT_FOUND', `No fake route for ${key}.`)
  }
  await context.route(`${base}/api/v1/**`, handler)

  return {
    /** Serve another browser context (another device: its own storage, no session) from this same server. */
    attach: (other: BrowserContext) => other.route(`${base}/api/v1/**`, handler),
    /** Every session of this email ends (expired on the server). */
    expireSessions: (email: string) => { const id = byEmail(email).id; for (const [t, a] of sessions) if (a === id) sessions.delete(t) },
    calls,
    tutor,
    net,
    drafts,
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
    /** A reset link for this email that no browser asked for here (as if asked on another device). */
    issueResetLink: (email: string) => {
      const a = byEmail(email)
      const token = `reset${++n}x${Date.now()}`
      resets.set(token, { accountId: a.id, used: false, expiresAt: Date.now() + 3600_000, requestId: `elsewhere${n}`, sentAt: ++n })
      return `/#/reset-password?token=${token}`
    },
    expireResetLinks: (email: string) => { for (const r of resets.values()) if (r.accountId === byEmail(email).id) r.expiresAt = 0 },
    expireLinks: (email: string) => { for (const l of links.values()) if (l.accountId === byEmail(email).id) l.expiresAt = 0 },
    /** Pretend five emails went out in the last ten minutes. */
    fillHour: (email: string) => { const now = Date.now(); sent[byEmail(email).id] = [0, 1, 2, 3, 4].map((i) => now - 600_000 + i * 70_000) },
  }
}
