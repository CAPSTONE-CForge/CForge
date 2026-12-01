// AI tutor over the API (item 13): `source` passes through, 429 carries Retry-After, and a slow answer times out.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TUTOR_TIMEOUT_MS, createApiServices } from '../src/services/api'
import { createReferenceServices } from './support/reference-server'
import { MemoryStore } from '../src/services/storage'

const api = () => createApiServices('https://api.example', { get: () => 'jwt', set: () => {} })
const ask = { activityId: '1.1-E2', question: 'now' as const }
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('API mode: AI tutor', () => {
  it('passes the source through', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { text: 'Look at the frame.', simulated: false, source: 'ai' })))
    expect(await api().tutor.ask(ask)).toEqual({ text: 'Look at the frame.', simulated: false, source: 'ai' })
  })
  it('429 is RATE_LIMITED with the Retry-After seconds', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(429, { error: { code: 'RATE_LIMITED', message: 'Too many tutor requests.' } }, { 'Retry-After': '30' })))
    await expect(api().tutor.ask(ask)).rejects.toMatchObject({ status: 429, details: { retryAfterSec: 30 } })
  })
  it(`gives up after ${TUTOR_TIMEOUT_MS / 1000} s and cancels the request`, async () => {
    vi.useFakeTimers()
    let signal: AbortSignal | undefined
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => {
      signal = init.signal ?? undefined
      return new Promise<Response>((_, reject) => signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))
    }))
    const p = api().tutor.hint({ activityId: '1.1-E2', level: 1 })
    const done = expect(p).rejects.toMatchObject({ status: 0, details: { timeout: true } })
    await vi.advanceTimersByTimeAsync(TUTOR_TIMEOUT_MS - 1)
    expect(signal?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await done
    expect(signal?.aborted).toBe(true)
  })
  it('other requests have no timeout', async () => {
    let init: RequestInit | undefined
    vi.stubGlobal('fetch', vi.fn(async (_u: string, i: RequestInit) => { init = i; return json(200, []) }))
    await api().progress.events()
    expect(init?.signal).toBeUndefined()
  })
})

describe('demo mode: the rule-based tutor marks its text as rules', () => {
  it('hint and answer carry source "rules"', async () => {
    const s = createReferenceServices(new MemoryStore())
    await s.auth.register({ displayName: 'Ana', email: 'ana@example.com', password: 'password123' })
    expect((await s.tutor.hint({ activityId: '1.1-E2', level: 1 })).hint.source).toBe('rules')
    expect((await s.tutor.ask(ask)).source).toBe('rules')
  })
})
