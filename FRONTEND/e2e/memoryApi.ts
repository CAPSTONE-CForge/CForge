// The backend for browser tests: Playwright answers /api/v1/* with the in-memory test server (tests/support), so the
// app runs exactly as against the real backend, with real grading and the real adaptive engine, and no server to start.
// One server per browser context. e2e/fakeApi.ts is the other stand-in, for email verification and failure cases.
import type { BrowserContext, Route } from '@playwright/test'
import { THRESHOLDS } from '../src/services/api/types'
import { isServiceError } from '../src/services/errors'
import { buildModel, indexContent } from '../src/adaptive'
import { createMemoryServices } from '../tests/support/memoryServices'
import { hashPassword, uuid } from '../tests/support/memoryDb'
import { seedScenario, type ScenarioId } from '../tests/support/scenarios'

export type MemoryApi = Awaited<ReturnType<typeof memoryApi>>
const byContext = new WeakMap<BrowserContext, MemoryApi>()
/** The in-memory server answering this context (installed by e2e/fixtures.ts). */
export const memoryApiOf = (context: BrowserContext) => {
  const api = byContext.get(context)
  if (!api) throw new Error('No in-memory server on this context: import test from e2e/fixtures.')
  return api
}

/** Answered without a signed-in student. */
/** A request body, as the contract defines it for each route (the services check it). */
// oxlint-disable-next-line typescript/no-explicit-any
type Body = any

const PUBLIC = new Set(['POST /auth/register', 'POST /auth/login', 'POST /auth/verify-email', 'POST /auth/password/forgot', 'POST /auth/password/reset'])

export async function memoryApi(context: BrowserContext, base: string) {
  const s = createMemoryServices()

  /** REST → service call. Returns [status, body]; undefined body answers 204. */
  async function dispatch(method: string, path: string, body: Body, query: URLSearchParams): Promise<[number, unknown]> {
    const key = `${method} ${path}`
    const tail = (prefix: string) => (path.startsWith(prefix) ? decodeURIComponent(path.slice(prefix.length)) : undefined)
    switch (key) {
      case 'POST /auth/register': return [201, await s.auth.register(body)]
      case 'POST /auth/login': return [200, await s.auth.login(body)]
      case 'POST /auth/logout': return [204, await s.auth.logout()]
      case 'GET /auth/me': return [200, await s.auth.current()]
      case 'GET /auth/verification-status': return [200, await s.auth.getVerificationStatus()]
      case 'POST /auth/verification/resend': await s.auth.resendVerification(body.email); return [204, undefined]
      case 'POST /auth/verify-email': return [409, { error: { code: 'ALREADY_VERIFIED', message: 'Your email is already verified.' } }]
      case 'PUT /auth/pending-email': await s.auth.changePendingEmail(body.email); return [204, undefined]
      case 'POST /auth/password/forgot': return [204, undefined] // the same answer whether or not the account exists
      case 'POST /auth/password/reset': return [400, { error: { code: 'BAD_REQUEST', message: 'This reset link is invalid.' } }]
      case 'PATCH /me': return [200, await s.auth.updateName(body.displayName)]
      case 'PUT /auth/password': await s.auth.changePassword(body.currentPassword, body.newPassword); return [204, undefined]
      case 'GET /me/settings': return [200, await s.progress.settings()]
      case 'PUT /me/settings': return [200, await s.progress.saveSettings(body)]
      case 'GET /content/catalog': return [200, await s.content.catalog()]
      case 'GET /progress/events': return [200, await s.progress.events()]
      case 'POST /progress/events': return [200, await s.progress.append(body.events)]
      case 'GET /progress/drafts': return [200, await s.progress.drafts()]
      case 'DELETE /progress': await s.progress.reset(); return [204, undefined]
      case 'POST /evaluations': return [201, await s.evaluation.evaluate(body)]
      case 'POST /evaluations/items': return [200, await s.evaluation.evaluateItem(body)]
      case 'POST /tutor/hints': return [200, await s.tutor.hint(body)]
      case 'POST /tutor/ask': return [200, await s.tutor.ask(body)]
      case 'GET /capabilities': return [200, await s.features.capabilities()]
      case 'GET /formal/session': return [200, await s.formal.session()]
      case 'POST /formal/session/start': return [200, await s.formal.start()]
      case 'GET /formal/tasks': return [200, await s.formal.tasks()]
      case 'POST /formal/submissions': return [200, await s.formal.submit(body)]
      case 'POST /formal/session/finish': await s.formal.finish(); return [200, { finished: true }]
    }
    // admin area (contract, Admin area): the service checks the role and writes the audit log
    const flag = (k: string) => (query.has(k) ? query.get(k) === 'true' : undefined)
    const num = (k: string) => (query.has(k) ? Number(query.get(k)) : undefined)
    if (key === 'GET /admin/summary') return [200, await s.admin.summary()]
    if (key === 'GET /admin/users') return [200, await s.admin.users({ q: query.get('q') ?? undefined, role: (query.get('role') ?? undefined) as 'student' | 'admin' | undefined, verified: flag('verified'), disabled: flag('disabled'), page: num('page'), pageSize: num('pageSize') })]
    if (key === 'GET /admin/audit') return [200, await s.admin.audit({ targetId: query.get('targetId') ?? undefined, page: num('page'), pageSize: num('pageSize') })]
    const admin = /^\/admin\/users\/([^/]+)(\/.*)?$/.exec(path)
    if (admin) {
      const [id, rest = ''] = [decodeURIComponent(admin[1]), admin[2]]
      switch (`${method} ${rest}`) {
        case 'GET ': return [200, await s.admin.user(id)]
        case 'DELETE ': await s.admin.deleteUser(id, body.confirmEmail ?? ''); return [204, undefined]
        case 'POST /verification/resend': await s.admin.resendVerification(id); return [204, undefined]
        case 'POST /password-reset': await s.admin.sendPasswordReset(id); return [204, undefined]
        case 'PUT /disabled': return [200, await s.admin.setDisabled(id, body.disabled)]
        case 'PUT /role': return [200, await s.admin.setRole(id, body.role)]
      }
    }
    const activity = method === 'GET' ? tail('/content/activities/') : undefined
    if (activity) return [200, await s.content.activity(activity)]
    const draft = method === 'PUT' ? tail('/progress/drafts/') : undefined
    if (draft) return [200, await s.progress.saveDraft(draft, body.code, body.updatedAt)]
    return [404, { error: { code: 'NOT_FOUND', message: `No route for ${key}.` } }]
  }

  await context.route(`${base}/api/v1/**`, async (route: Route) => {
    const req = route.request()
    const method = req.method()
    const url = new URL(req.url())
    const path = url.pathname.replace(/^\/api\/v1/, '')
    const send = (status: number, json?: unknown) =>
      route.fulfill({ status, headers: { 'Content-Type': 'application/json' }, body: json === undefined ? '' : JSON.stringify(json) })
    const token = (req.headers().authorization ?? '').replace(/^Bearer /, '')
    if (!PUBLIC.has(`${method} ${path}`) && (!token || token !== s.db.session()?.token)) return send(401, { error: { code: 'UNAUTHORIZED', message: 'Please sign in again.' } })
    try {
      const [status, json] = await dispatch(method, path, req.postData() ? req.postDataJSON() : {}, url.searchParams)
      return send(json === undefined ? 204 : status, json)
    } catch (e) {
      if (isServiceError(e)) return send(e.status, { error: { code: e.code, message: e.message, details: e.details } })
      return send(500, { error: { code: 'INTERNAL', message: e instanceof Error ? e.message : String(e) } })
    }
  })

  const api = {
    services: s,
    /** Build a test scenario's history for the signed-in student, server side. Returns the route to open. */
    /** Authorize a formal session for the signed-in student (stands in for the researchers' SQL function). */
    authorizeFormal(o?: Parameters<typeof s.formal.authorize>[1]) { return s.formal.authorize(s.db.requireStudent().id, o) },
    /** Make the signed-in user an admin (stands in for setting the first admin in the database). */
    makeAdmin() {
      const id = s.db.requireStudent().id
      s.db.saveAccounts(s.db.accounts().map((a) => (a.id === id ? { ...a, role: 'admin' as const } : a)))
    },
    /** Disable the signed-in user's account directly in the database (as another admin would). */
    disableCurrent() {
      const id = s.db.requireStudent().id
      s.db.saveAccounts(s.db.accounts().map((a) => (a.id === id ? { ...a, disabled: true } : a)))
    },
    /** Add an account without signing it in. */
    async addAccount(displayName: string, email: string, role: 'student' | 'admin' = 'student') {
      const salt = uuid()
      const acc = { id: uuid(), displayName, email, createdAt: new Date().toISOString(), emailVerified: true, role, salt, passwordHash: await hashPassword('password123', salt) }
      s.db.saveAccounts([...s.db.accounts(), acc])
      return acc.id
    },
    async seed(id: ScenarioId) {
      const content = indexContent(await s.content.catalog())
      return seedScenario({ s, content, model: async () => buildModel(await s.progress.events(), content, THRESHOLDS) }, id)
    },
  }
  byContext.set(context, api)
  return api
}
