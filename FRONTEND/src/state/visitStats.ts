// Visualizer and voice-over records for one visit of an activity or a laboratory experiment (SRS FR-VIS-08 "record the
// steps viewed", FR-VO-08 "record playback events"; decision D29: per-visit counts). Counted in the browser while the
// student works and sent once, when the visit ends, so a long run does not produce an event per step. Client-reported
// engagement indicators, never competency evidence (data dictionary).
//
// Against loss (D29): while a visit is open, its record is kept in this browser's storage. If the page is closed, reloaded
// or crashes before the record reaches the server, it is sent on the next page load (`recovered: true`). Against
// duplicates: every visit has an id; the server stores one record per visit id, so sending twice is harmless.
import type { PlaybackStats, ViewerStats } from '../services/api/types'
import { isServiceError } from '../services/errors'

type Counts = { run?: readonly unknown[]; runs: number; steps: Set<number>; stepsTotal: number; maxStep: number; play: number; pause: number; replay: number; narratedSteps: number; speechErrors: number }
const counts = new Map<string, Counts>()
const countsOf = (key: string): Counts => {
  let v = counts.get(key)
  if (!v) counts.set(key, (v = { runs: 0, steps: new Set(), stepsTotal: 0, maxStep: 0, play: 0, pause: 0, replay: 0, narratedSteps: 0, speechErrors: 0 }))
  return v
}

/** A new run of the student's program (its snapshots): the steps viewed are counted again for it. The same run noted
 *  twice (React may run an effect twice) counts once. */
export function noteRun(key: string, snapshots: readonly unknown[]) {
  const v = countsOf(key)
  if (v.run === snapshots) return
  v.run = snapshots
  v.runs++
  v.steps = new Set()
  v.stepsTotal = snapshots.length
  v.maxStep = 0
  changed()
}

/** A step shown in the visualizer (0-based). */
export function noteStep(key: string, step: number) {
  const v = countsOf(key)
  if (v.steps.has(step)) return
  v.steps.add(step)
  v.maxStep = Math.max(v.maxStep, step)
  changed()
}

export type PlaybackKind = 'play' | 'pause' | 'replay' | 'narratedStep' | 'speechError'
export function notePlayback(key: string, kind: PlaybackKind) {
  const v = countsOf(key)
  if (kind === 'narratedStep') v.narratedSteps++
  else if (kind === 'speechError') v.speechErrors++
  else v[kind]++
  changed()
}

function statsOf(key: string): { viewer?: ViewerStats; playback?: PlaybackStats } {
  const v = counts.get(key)
  if (!v) return {}
  const out: { viewer?: ViewerStats; playback?: PlaybackStats } = {}
  if (v.runs) out.viewer = { runs: v.runs, stepsViewed: v.steps.size, stepsTotal: v.stepsTotal, maxStep: v.maxStep + 1 }
  if (v.play || v.pause || v.replay || v.narratedSteps || v.speechErrors) out.playback = { play: v.play, pause: v.pause, replay: v.replay, narratedSteps: v.narratedSteps, speechErrors: v.speechErrors }
  return out
}

/** What this visit recorded (nothing if the visualizer was never used), and a fresh start for the next visit. */
export function takeVisitStats(key: string): { viewer?: ViewerStats; playback?: PlaybackStats } {
  const out = statsOf(key)
  counts.delete(key)
  return out
}

// ---- visits: id, saved copy, sending

export type VisitEvent = { type: 'activity_left' | 'lab_left'; payload: Record<string, unknown> }
type Send = (events: VisitEvent[]) => Promise<unknown>
type Open = { studentId: string; visitId: string; type: VisitEvent['type']; key: string; base: Record<string, unknown>; activeMs: () => number }
type Saved = VisitEvent & { studentId: string; savedAt: number }

const STORAGE = 'cforge.visits.pending'
/** Saved records older than this are dropped instead of sent (the visit can no longer be placed in time reliably). */
const MAX_AGE_MS = 7 * 24 * 3600_000
const open = new Map<string, Open>()
const sending = new Set<string>()

const load = (): Record<string, Saved> => {
  try { return JSON.parse(localStorage.getItem(STORAGE) || '{}') as Record<string, Saved> } catch { return {} }
}
const store = (m: Record<string, Saved>) => {
  try { if (Object.keys(m).length) localStorage.setItem(STORAGE, JSON.stringify(m)); else localStorage.removeItem(STORAGE) } catch { /* storage unavailable: the record is only sent on leaving */ }
}
const snapshot = (o: Open): VisitEvent => ({ type: o.type, payload: { ...o.base, visitId: o.visitId, activeMs: Math.max(0, Math.round(o.activeMs())), ...statsOf(o.key) } })

let saveTimer: ReturnType<typeof setTimeout> | undefined
function changed() {
  if (!open.size || saveTimer) return
  saveTimer = setTimeout(() => { saveTimer = undefined; saveOpenVisits() }, 500)
}

/** Saves the current record of every open visit (also called when the page is hidden). */
export function saveOpenVisits() {
  if (!open.size) return
  const m = load()
  for (const o of open.values()) m[o.visitId] = { ...snapshot(o), studentId: o.studentId, savedAt: Date.now() }
  store(m)
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)))

/** Starts a visit: returns its id. `base`: the activity (or laboratory experiment) the record is about. */
export function beginVisit(v: { studentId: string; type: VisitEvent['type']; key: string; base: Record<string, unknown>; activeMs: () => number }): string {
  const visitId = newId()
  counts.delete(v.key) // a new visit counts from zero
  open.set(visitId, { ...v, visitId })
  saveOpenVisits()
  return visitId
}

const forget = (visitId: string) => { const m = load(); delete m[visitId]; store(m) }

async function deliver(visitId: string, event: VisitEvent, send: Send) {
  sending.add(visitId)
  try {
    await send([event])
    forget(visitId)
  } catch (e) {
    // refused by the server (for example, a record type this deployment cannot store yet): retrying will not help
    if (isServiceError(e) && e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status)) forget(visitId)
    // otherwise (offline, server unavailable, signed out) the saved copy is sent on a later page load
  } finally {
    sending.delete(visitId)
  }
}

/** Ends a visit: its final record is saved, then sent. Calling it twice for the same visit sends once. */
export function endVisit(visitId: string, send: Send): Promise<void> {
  const o = open.get(visitId)
  if (!o) return Promise.resolve()
  const event = snapshot(o)
  counts.delete(o.key)
  open.delete(visitId)
  const m = load()
  m[visitId] = { ...event, studentId: o.studentId, savedAt: Date.now() }
  store(m)
  return deliver(visitId, event, send)
}

/** How long signing out waits for open visit records to reach the server. */
export const VISIT_SEND_WAIT_MS = 5_000

/** Ends every open visit and sends its record. Called before signing out, while the session can still authenticate it;
 *  the page's own later endVisit then finds nothing open and sends nothing. A failed send keeps the saved copy.
 *  Waits at most `waitMs`: a server that never answers must not stop the student signing out. The request is not
 *  cancelled (it may still land); until it succeeds the saved copy stays and is recovered later, and the server
 *  stores one record per visit id, so a late arrival and a recovered copy cannot both be stored. */
export async function endOpenVisits(send: Send, waitMs = VISIT_SEND_WAIT_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([
    Promise.all([...open.keys()].map((id) => endVisit(id, send))),
    new Promise<void>((done) => { timer = setTimeout(done, waitMs) }),
  ])
  clearTimeout(timer)
}

/** Sends this student's saved records of earlier visits that never reached the server (marked `recovered`). Records
 *  of another account on this browser are kept for that account; records older than a week are dropped. */
export async function flushSavedVisits(studentId: string, send: Send): Promise<void> {
  const m = load()
  let dropped = false
  const now = Date.now()
  const due: [string, Saved][] = []
  for (const [id, r] of Object.entries(m)) {
    if (now - r.savedAt > MAX_AGE_MS) { delete m[id]; dropped = true; continue }
    if (r.studentId === studentId && !open.has(id) && !sending.has(id)) due.push([id, r])
  }
  if (dropped) store(m)
  for (const [id, r] of due) await deliver(id, { type: r.type, payload: { ...r.payload, recovered: true } }, send)
}
