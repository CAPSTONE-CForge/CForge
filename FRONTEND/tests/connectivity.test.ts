// Connectivity (item 12): work done while the server cannot be reached is kept on the device and sent later,
// and a resent evaluation is recorded once (contract E1 idempotency, P4 newest-wins drafts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildCatalog } from '../src/content/catalog'
import { DEFAULT_SETTINGS } from '../src/services/api/types'
import { createReferenceServices } from './support/reference-server'
import { MemoryStore } from '../src/services/storage'
import { correctSubmission } from './helpers'

type Reply = { status: number; body?: unknown }
const err = (status: number, code: string, message = `${code} from the server`) => ({ status, body: { error: { code, message } } })
const student = { id: 's1', displayName: 'Ana', email: 'ana@example.com', createdAt: '2026-11-30T00:00:00Z', emailVerified: true }

/** A server that can be switched off; records every request with its body. */
function server(extra: Record<string, (body: Record<string, unknown>) => Reply> = {}) {
  const net = { down: false, calls: [] as { key: string; body: Record<string, unknown> }[] }
  const routes: Record<string, (body: Record<string, unknown>) => Reply> = {
    'POST /auth/login': () => ({ status: 200, body: { token: 'jwt', expiresAt: '2026-12-30T00:00:00Z', student } }),
    'GET /auth/me': () => ({ status: 200, body: student }),
    'GET /content/catalog': () => ({ status: 200, body: buildCatalog() }),
    'GET /progress/events': () => ({ status: 200, body: [] }),
    'GET /progress/drafts': () => ({ status: 200, body: [] }),
    'GET /me/settings': () => ({ status: 200, body: DEFAULT_SETTINGS }),
    ...extra,
  }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (net.down) throw new TypeError('Failed to fetch')
    const key = `${init?.method ?? 'GET'} ${url.replace(/^.*\/api\/v1/, '')}`
    const body = init?.body ? JSON.parse(String(init.body)) : {}
    net.calls.push({ key, body })
    const route = routes[key] ?? (key.startsWith('PUT /progress/drafts/') ? () => ({ status: 200, body: { activityId: key.split('/').pop(), ...body } }) : undefined)
    const r = route ? route(body) : err(404, 'NOT_FOUND')
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json' } })
  }))
  return net
}

const attempt = (clientRequestId: unknown) => ({
  status: 201,
  body: {
    evaluation: { id: 'ev1', activityId: '1.1-E2', passed: true },
    event: {
      id: 'a1', studentId: 's1', ts: '2026-11-30T01:00:00.000Z', schemaVersion: 1, type: 'attempt',
      payload: { evaluationId: 'ev1', activityId: '1.1-E2', objective: '1.1', difficulty: 'easy', kind: 'code', context: 'practice', submissionNo: 1, passed: true, compiled: true, testsPassed: 1, testsTotal: 1, checksPassed: 0, checksTotal: 0, passedSkills: [], failedSkills: [], diagnosis: { status: 'none', subSkill: null, objective: null, signal: null, reason: '', evidence: {}, candidates: [] }, assistance: { hintMax: 0, visualizerBeforePass: false, revealed: false }, clientRequestId },
    },
  },
})

describe('API mode: work kept on this device', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example')
    const et = new EventTarget()
    vi.stubGlobal('addEventListener', et.addEventListener.bind(et))
    vi.stubGlobal('dispatchEvent', et.dispatchEvent.bind(et))
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })
  const signedIn = async () => {
    const s = await import('../src/state/store')
    await s.boot()
    await s.login({ email: 'ana@example.com', password: 'password123' })
    expect(s.getState().phase).toBe('ready')
    return s
  }

  it('starting with no connection shows the connection error; Retry signs back in once the server answers', async () => {
    const net = server()
    const s = await signedIn()
    net.down = true
    await s.retryBoot() // e.g. the page reloaded while offline: the saved session is kept, not signed out
    expect(s.getState()).toMatchObject({ phase: 'error', offline: true })
    net.down = false
    await s.retryBoot()
    expect(s.getState()).toMatchObject({ phase: 'ready', offline: undefined })
  })

  it('a draft typed while offline is kept, then sent with the time it was typed', async () => {
    const net = server()
    const s = await signedIn()
    net.down = true
    s.saveDraft('1.1-E2', 'int square(int n);')
    expect(s.getState().outbox).toEqual({ drafts: 1, submissions: 0 })
    net.down = false
    await s.syncOutbox()
    const put = net.calls.find((c) => c.key === 'PUT /progress/drafts/1.1-E2')!
    expect(put.body.code).toBe('int square(int n);')
    expect(typeof put.body.updatedAt).toBe('string')
    expect(s.getState().outbox).toEqual({ drafts: 0, submissions: 0 })
  })

  it('Check My Skill while offline is queued, then graded once with the same request id', async () => {
    let seen: unknown
    const net = server({ 'POST /evaluations': (b) => { seen = b.clientRequestId; return attempt(b.clientRequestId) } })
    const s = await signedIn()
    net.down = true
    expect(await s.submitOrQueue('1.1-E2', { kind: 'code', code: 'x' })).toEqual({ queued: true })
    expect(s.getState().outbox.submissions).toBe(1)
    expect(await s.syncOutbox()).toEqual({ checked: 0, passed: 0, refused: [] }) // still offline: nothing lost
    expect(s.getState().outbox.submissions).toBe(1)
    net.down = false
    expect(await s.syncOutbox()).toEqual({ checked: 1, passed: 1, refused: [] })
    expect(typeof seen).toBe('string')
    const sent = net.calls.filter((c) => c.key === 'POST /evaluations')
    expect(sent).toHaveLength(1)
    expect(typeof sent[0].body.clientSubmittedAt).toBe('string')
    expect(s.getState().outbox.submissions).toBe(0)
    expect(s.getState().model!.passedActivities.has('1.1-E2')).toBe(true)
  })

  it('a queued submission the server refuses by now is dropped, with the reason', async () => {
    const net = server({ 'POST /evaluations': () => err(403, 'FORBIDDEN', 'Complete the quick check first.') })
    const s = await signedIn()
    net.down = true
    await s.submitOrQueue('1.1-E2', { kind: 'code', code: 'x' })
    net.down = false
    expect(await s.syncOutbox()).toEqual({ checked: 0, passed: 0, refused: [{ activityId: '1.1-E2', reason: 'Complete the quick check first.' }] })
    expect(s.getState().outbox.submissions).toBe(0)
  })

  it('a server error is not queued: the student sees it', async () => {
    server({ 'POST /evaluations': () => err(500, 'INTERNAL') })
    const s = await signedIn()
    await expect(s.submitOrQueue('1.1-E2', { kind: 'code', code: 'x' })).rejects.toMatchObject({ status: 500 })
    expect(s.getState().outbox.submissions).toBe(0)
  })
})

describe('the reference server follows the same contract', () => {
  const signedUp = async () => {
    const s = createReferenceServices(new MemoryStore())
    await s.auth.register({ displayName: 'Ana', email: 'ana@example.com', password: 'password123' })
    return s
  }
  it('E1: the same clientRequestId is graded and recorded once', async () => {
    const s = await signedUp()
    const req = { activityId: '1.1-E2', submission: correctSubmission('1.1-E2'), context: 'practice' as const, clientRequestId: 'r-1', clientSubmittedAt: '2026-11-30T00:00:00.000Z' }
    const a = await s.evaluation.evaluate(req)
    const b = await s.evaluation.evaluate(req)
    expect(b.event.id).toBe(a.event.id)
    expect((await s.progress.events()).filter((e) => e.type === 'attempt')).toHaveLength(1)
    expect(a.event.type === 'attempt' && a.event.payload.clientSubmittedAt).toBe('2026-11-30T00:00:00.000Z')
  })
  it('P4: an older draft does not replace a newer one', async () => {
    const s = await signedUp()
    await s.progress.saveDraft('1.1-E2', 'newer', '2026-11-30T10:00:00.000Z')
    expect((await s.progress.saveDraft('1.1-E2', 'older', '2026-11-30T09:00:00.000Z')).code).toBe('newer')
    expect((await s.progress.drafts()).find((d) => d.activityId === '1.1-E2')?.code).toBe('newer')
  })
})
