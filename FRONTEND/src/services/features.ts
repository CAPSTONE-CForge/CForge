// Backend-powered AI tutor, voice-over and visualization: what the server offers, and the fallbacks when it does not.
// The frontend only ever calls our own backend; the AI, speech and runner keys live in the backend's environment.
import type { FeatureService } from './interfaces'
import { NO_CAPABILITIES, type CapabilitiesDTO, type VisualizeResponse } from './api/types'
import { ServiceError, isServiceError } from './errors'
import type { RunResult } from '../engine/c/interpreter'

/** Only an explicit true turns a feature on. Any failure (an older server answers 404) leaves everything off. */
export async function loadCapabilities(f: FeatureService): Promise<CapabilitiesDTO> {
  try {
    const c = await f.capabilities()
    return { tutorAi: c?.tutorAi === true, voice: c?.voice === true, serverVisualization: c?.serverVisualization === true }
  } catch {
    return NO_CAPABILITIES
  }
}

/** A short message for a failed feature request. Never the server's own text: no raw errors or stack traces. */
export function featureMessage(e: unknown, what: string): string {
  if (isServiceError(e) && e.status === 429) return `${what} is busy. Try again in ${Number(e.details?.retryAfterSec ?? 60)} seconds.`
  if (isServiceError(e) && e.details?.timeout) return `${what} did not answer in time.`
  return `${what} is unavailable right now.`
}

// ---- voice-over: audio fetched once per narration text and speed; a 429 pauses server voice for its Retry-After
const audio = new Map<string, Promise<Blob | string>>()
const AUDIO_CACHE = 200
let voiceWaitUntil = 0
export function clearNarrationCache() { audio.clear(); voiceWaitUntil = 0 }

export function narrationAudio(f: FeatureService, text: string, speed: number, now = Date.now()): Promise<Blob | string> {
  if (now < voiceWaitUntil) return Promise.reject(new ServiceError('RATE_LIMITED', 'busy', 429, { retryAfterSec: Math.ceil((voiceWaitUntil - now) / 1000) }))
  const key = `${speed}|${text}`
  const hit = audio.get(key)
  if (hit) return hit
  const p = f.speak({ text, speed })
  audio.set(key, p)
  if (audio.size > AUDIO_CACHE) audio.delete(audio.keys().next().value!)
  // a failure is not cached: the next play of this step asks again
  p.catch((e) => {
    audio.delete(key)
    if (isServiceError(e) && e.status === 429) voiceWaitUntil = now + 1000 * Number(e.details?.retryAfterSec ?? 60)
  })
  return p
}

// ---- visualization: the server's steps use the built-in visualizer's own step format (Snapshot)
const validSteps = (r: VisualizeResponse) => Array.isArray(r?.steps) && r.steps.every((s) => typeof s?.line === 'number' && Array.isArray(s.frames))

/** Errors become compile errors when nothing ran, otherwise the runtime error. */
export function toRunResult(r: VisualizeResponse): RunResult {
  const errs = (r.errors ?? []).map((e) => ({ code: 'server', msg: String(e.message), line: Number(e.line) || 0, severity: 'error' as const }))
  const ran = r.steps.length > 0
  return { ok: !errs.length, compileErrors: ran ? [] : errs, runtimeError: ran ? errs[0] : undefined, warnings: [], output: r.output ?? '', snapshots: r.steps, truncated: false, leaks: 0, trace: [] }
}

/** The server's run, or a note explaining why the built-in interpreter is used instead. */
export async function serverRun(f: FeatureService, activityId: string, code: string, input?: string): Promise<{ run: RunResult } | { note: string }> {
  try {
    const r = await f.visualize({ activityId, code, ...(input ? { input } : {}) })
    if (!validSteps(r)) throw new Error('bad steps')
    return { run: toRunResult(r) }
  } catch (e) {
    return { note: `${featureMessage(e, 'The server visualizer')} The built-in visualizer ran your code instead.` }
  }
}
