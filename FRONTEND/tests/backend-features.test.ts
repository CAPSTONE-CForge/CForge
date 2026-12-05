// Backend-powered tutor, voice-over and visualization: success, each fallback, 429 and timeout.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiClient } from '../src/services/api/client'
import { createApiServices, TUTOR_TIMEOUT_MS, VISUALIZE_TIMEOUT_MS, VOICE_TIMEOUT_MS } from '../src/services/api/index'
import { ServiceError } from '../src/services/errors'
import { clearNarrationCache, featureMessage, loadCapabilities, narrationAudio, serverRun } from '../src/services/features'
import type { FeatureService } from '../src/services/interfaces'
import type { Snapshot } from '../src/engine/c/interpreter'

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
const api = () => createApiServices('http://api.test', { get: () => 'tok', set: () => {} })
const step: Snapshot = { step: 0, line: 3, fn: 'main', narration: ['x is 1'], frames: [], globals: [], heap: [], out: '', kind: 'stmt' }
const fake = (o: Partial<FeatureService>): FeatureService => ({ capabilities: async () => ({ tutorAi: false, voice: false, serverVisualization: false }), speak: async () => new Blob(['a']), visualize: async () => ({ steps: [], errors: [], output: '' }), ...o })
const fetchMock = vi.fn()
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); clearNarrationCache() })
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('capabilities', () => {
  it('reads GET /api/v1/capabilities; only an explicit true turns a feature on', async () => {
    fetchMock.mockResolvedValue(json(200, { tutorAi: true, voice: 'yes', serverVisualization: false }))
    expect(await loadCapabilities(api().features)).toEqual({ tutorAi: true, voice: false, serverVisualization: false })
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/api/v1/capabilities')
  })
  it('an older server (404), a 5xx or no network leaves everything off and never throws', async () => {
    for (const r of [json(404, { error: { code: 'NOT_FOUND', message: 'x' } }), json(500, {}), Promise.reject(new TypeError('offline'))]) {
      fetchMock.mockReturnValueOnce(r)
      expect(await loadCapabilities(api().features)).toEqual({ tutorAi: false, voice: false, serverVisualization: false })
    }
  })
})

describe('tutor (existing T2, reused)', () => {
  it('posts to /tutor/ask with a 20 s timeout and keeps the source label', async () => {
    fetchMock.mockResolvedValue(json(200, { text: 'Look at the frame.', simulated: false, source: 'ai' }))
    const r = await api().tutor.ask({ activityId: '1.1-E2', question: 'now' })
    expect(r.source).toBe('ai')
    expect(TUTOR_TIMEOUT_MS).toBe(20_000)
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(Object.keys(body).sort()).toEqual(['activityId', 'question']) // no solution or tests: the browser has none
  })
})

describe('voice-over', () => {
  it('returns audio as a Blob (or the URL the server gives), with a 15 s timeout', async () => {
    fetchMock.mockResolvedValueOnce(new Response(new Blob(['ID3']), { status: 200, headers: { 'Content-Type': 'audio/mpeg' } }))
    expect(await api().features.speak({ text: 'Hi.', speed: 1 })).toBeInstanceOf(Blob)
    fetchMock.mockResolvedValueOnce(json(200, { url: 'https://cdn.example/a.mp3' }))
    expect(await api().features.speak({ text: 'Hi.' })).toBe('https://cdn.example/a.mp3')
    expect(VOICE_TIMEOUT_MS).toBe(15_000)
    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/api/v1/voice/speak')
  })
  it('fetches the same narration once; a failure is not cached', async () => {
    const speak = vi.fn().mockRejectedValueOnce(new ServiceError('INTERNAL', 'stack trace here', 502)).mockResolvedValue(new Blob(['a']))
    const f = fake({ speak })
    await expect(narrationAudio(f, 'x = 1.', 1)).rejects.toBeInstanceOf(ServiceError)
    await narrationAudio(f, 'x = 1.', 1)
    await narrationAudio(f, 'x = 1.', 1)
    expect(speak).toHaveBeenCalledTimes(2)
  })
  it('429 waits for Retry-After before asking the server again', async () => {
    const speak = vi.fn().mockRejectedValue(new ServiceError('RATE_LIMITED', 'busy', 429, { retryAfterSec: 30 }))
    const f = fake({ speak })
    await expect(narrationAudio(f, 'a.', 1, 1000)).rejects.toMatchObject({ status: 429 })
    await new Promise((r) => setTimeout(r))
    await expect(narrationAudio(f, 'b.', 1, 11_000)).rejects.toMatchObject({ status: 429, details: { retryAfterSec: 20 } })
    expect(speak).toHaveBeenCalledTimes(1)
  })
})

describe('visualization', () => {
  it('uses the server steps in the visualizer format, with a 15 s timeout', async () => {
    fetchMock.mockResolvedValue(json(200, { steps: [step], errors: [], output: '1\n' }))
    const r = await serverRun(api().features, '1.1-E2', 'int main(void) { return 0; }')
    expect('run' in r && r.run.snapshots[0].line).toBe(3)
    expect('run' in r && r.run.output).toBe('1\n')
    expect(VISUALIZE_TIMEOUT_MS).toBe(15_000)
  })
  it('errors: compile errors when nothing ran, the runtime error otherwise', async () => {
    const compile = await serverRun(fake({ visualize: async () => ({ steps: [], errors: [{ line: 2, message: 'expected ;' }], output: '' }) }), 'a', '')
    expect('run' in compile && compile.run.compileErrors[0]).toMatchObject({ line: 2, msg: 'expected ;' })
    const runtime = await serverRun(fake({ visualize: async () => ({ steps: [step], errors: [{ line: 3, message: 'null pointer' }], output: '' }) }), 'a', '')
    expect('run' in runtime && runtime.run.runtimeError?.msg).toBe('null pointer')
  })
  it('5xx, 429, timeout and malformed steps fall back with a short note, never the server text', async () => {
    const cases: [unknown, RegExp][] = [
      [new ServiceError('INTERNAL', 'java.lang.NullPointerException at X', 500), /unavailable right now/],
      [new ServiceError('RATE_LIMITED', 'x', 429, { retryAfterSec: 12 }), /Try again in 12 seconds/],
      [new ServiceError('INTERNAL', 'x', 0, { timeout: true }), /did not answer in time/],
    ]
    for (const [e, msg] of cases) {
      const r = await serverRun(fake({ visualize: async () => { throw e } }), 'a', '')
      expect('note' in r && r.note).toMatch(msg)
      expect('note' in r && r.note).not.toMatch(/NullPointer|java/)
    }
    const bad = await serverRun(fake({ visualize: async () => ({ steps: [{ nope: 1 }], errors: [], output: '' }) as never }), 'a', '')
    expect('note' in bad).toBe(true)
  })
})

describe('the API client never shows raw server text for unreadable answers', () => {
  it('an HTML error page from a proxy fails with the status only', async () => {
    fetchMock.mockResolvedValue(new Response('<html>502 Bad Gateway nginx</html>', { status: 502 }))
    const e = await new ApiClient('http://api.test', { get: () => null, set: () => {} }).request<never>('GET', '/x').catch((x: ServiceError) => x)
    expect(e).toBeInstanceOf(ServiceError)
    expect(e.message).not.toMatch(/nginx|html/)
    expect(featureMessage(e, 'The server voice')).toBe('The server voice is unavailable right now.')
  })
  it('a timeout cancels the request and says so', async () => {
    vi.useFakeTimers()
    fetchMock.mockImplementation((_u: string, init: RequestInit) => new Promise((_r, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))))
    const p = api().features.visualize({ activityId: 'a', code: '' }).catch((x) => x)
    await vi.advanceTimersByTimeAsync(VISUALIZE_TIMEOUT_MS)
    expect(featureMessage(await p, 'The server visualizer')).toMatch(/did not answer in time/)
  })
})
