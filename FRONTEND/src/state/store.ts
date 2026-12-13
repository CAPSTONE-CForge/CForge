// Client store: UI state plus cached server state. Everything persistent goes through the services;
// the learner model is always recomputed from the event log by the pure adaptive engine.
import { useSyncExternalStore } from 'react'
import type {
  CatalogDTO,
  ClientEventInput,
  EvaluationDTO,
  EvaluationRequest,
  FormalSessionDTO,
  FormalSubmitResult,
  ItemResponse,
  LoginRequest,
  ProgressEventDTO,
  RegisterRequest,
  SettingsDTO,
  StudentDTO,
  Submission,
  TutorAskRequest,
  VerifyResult,
} from '../services/api/types'
import { DEFAULT_SETTINGS, NO_CAPABILITIES, THRESHOLDS, type CapabilitiesDTO } from '../services/api/types'
import type { Labs, Services } from '../services/interfaces'
import { createServices } from '../services'
import { isServiceError } from '../services/errors'
import { announceVerified, handOffToWaitingTab } from './verifyWatch'
import { loadCapabilities } from '../services/features'
import { outbox, type OutboxData, type QueuedSubmission } from '../services/outbox'
import { uuid } from '../services/storage'
import { endOpenVisits } from './visitStats'
import { activityAccess, buildModel, indexContent, type Decision, type EngineContent, type LearnerModel } from '../adaptive'

export type AppState = {
  // unverified: signed in, but nothing else loads until the email is verified (the Verify page is all the app shows)
  phase: 'booting' | 'signed_out' | 'unverified' | 'loading' | 'ready' | 'error'
  /** When the sign-up email was sent (this session), so the Verify page can show the resend countdown at once. */
  verifySentAt?: number
  /** Shown on the sign-in page, e.g. after a link verified the email on a device that was not signed in. */
  authNote?: string
  /** Filled into the sign-in form, e.g. after the password was reset on another device. */
  authEmail?: string
  error?: string
  student: StudentDTO | null
  catalog: CatalogDTO | null
  content: EngineContent | null
  labs: Labs | null
  events: ProgressEventDTO[]
  drafts: Record<string, string>
  settings: SettingsDTO
  model: LearnerModel | null
  /** Last evaluation per activity in this session (for the tutor and the result view). */
  evaluations: Record<string, EvaluationDTO>
  /** Work kept on this device until the server has it (drafts typed offline, queued submissions). */
  outbox: { drafts: number; submissions: number }
  /** The student's open formal assessment session (FR-FAM), or null. While it is in progress the app shows only the
   *  assessment, and the server refuses every learning, tutor and AI request. */
  formal: FormalSessionDTO | null
  /** What the server offers (GET /capabilities after sign-in); all off until it answers, and on any failure. */
  capabilities: CapabilitiesDTO
  /** A short note when server voice-over failed (shown by the visualizer). */
  voiceNote?: string
}

let services: Services | undefined
let state: AppState = { phase: 'booting', student: null, catalog: null, content: null, labs: null, events: [], drafts: {}, settings: DEFAULT_SETTINGS, capabilities: NO_CAPABILITIES, model: null, evaluations: {}, outbox: { drafts: 0, submissions: 0 }, formal: null }
const subs = new Set<() => void>()

function emit() { subs.forEach((f) => f()) }
function set(patch: Partial<AppState>) {
  state = { ...state, ...patch }
  if (patch.events || patch.content || patch.settings) {
    state.model = state.content ? buildModel(state.events, state.content, THRESHOLDS) : null
  }
  emit()
}

export const getState = () => state
export function useApp<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, () => sel(state))
}
export function svc(): Services {
  if (!services) throw new Error('Services are not ready yet.')
  return services
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Start the app: create services, restore the session, load content and progress. */
export async function boot() {
  try {
    services ??= await createServices()
    const student = await services.auth.current()
    if (!student) { set({ phase: 'signed_out', student: null }); return }
    await enter(student)
  } catch (e) {
    set({ phase: 'error', error: message(e) })
  }
}

async function loadStudent(student: StudentDTO) {
  const s = svc()
  set({ phase: 'loading', student })
  const [catalog, events, drafts, settings, labs, formal, capabilities] = await Promise.all([s.content.catalog(), s.progress.events(), s.progress.drafts(), s.progress.settings(), s.content.labs(), formalSession(), loadCapabilities(s.features)])
  set({
    formal,
    capabilities,
    phase: 'ready',
    catalog,
    content: indexContent(catalog),
    labs,
    events,
    drafts: Object.fromEntries(drafts.map((d) => [d.activityId, d.code])),
    settings: ownSettings(settings),
    evaluations: {},
  })
  // drafts typed offline in an earlier visit, newer than the server's, are shown (and sent by syncOutbox)
  const o = box().read()
  const kept = Object.fromEntries(drafts.map((d) => [d.activityId, d.updatedAt]))
  const newer = Object.entries(o.drafts).filter(([id, d]) => !kept[id] || kept[id] < d.updatedAt)
  if (newer.length) set({ drafts: { ...state.drafts, ...Object.fromEntries(newer.map(([id, d]) => [id, d.code])) } })
  counted(o)
}

/** The open formal session; an unreachable formal endpoint never blocks the app (the server still enforces the rules). */
async function formalSession(): Promise<FormalSessionDTO | null> {
  try { return (await svc().formal.session()).session } catch { return null }
}
export async function refreshFormal() { set({ formal: await formalSession() }) }
export async function startFormal() { set({ formal: (await svc().formal.start()).session }) }
export async function submitFormal(taskId: string, submission: Submission, clientRequestId: string): Promise<FormalSubmitResult> {
  return svc().formal.submit({ taskId, submission, clientRequestId })
}
/** Ends the session; the learning environment opens again with the progress it had before (formal records stay apart). */
export async function finishFormal() {
  await svc().formal.finish()
  set({ formal: await formalSession() })
}
// a learning request refused because a session started elsewhere (another tab or device): show the assessment
globalThis.addEventListener?.('cforge:formal-active', () => { if (state.phase === 'ready') void refreshFormal() })

export async function register(req: RegisterRequest) {
  const r = await svc().auth.register(req)
  if (r.status === 'pending_verification') set({ verifySentAt: Date.now() })
  await enter(r.session.student)
}
export async function login(req: LoginRequest) {
  const session = await svc().auth.login(req)
  await enter(session.student)
}

// ---- email verification (the guard is for the student's sake only; the server must enforce it)
/** Only an explicit true from the server counts. */
const isVerified = (s: StudentDTO) => s.emailVerified === true
async function enter(student: StudentDTO) {
  set({ authNote: undefined, authEmail: undefined })
  const hold = () => set({ phase: 'unverified', student, events: [], drafts: {}, evaluations: {}, model: null })
  if (!isVerified(student)) return hold()
  try {
    await loadStudent(student)
  } catch (e) {
    if (isServiceError(e) && e.code === 'EMAIL_NOT_VERIFIED') return hold() // the server knows better than the cached flag
    throw e
  }
}
/** "I've verified my email": true once the server says so, and then the app loads, with this browser's own session
 *  (the one that registered). Also true, ending the watch, when that session has expired: the student signs in again. */
export async function checkVerified(): Promise<boolean> {
  let verified: boolean
  try {
    ({ verified } = await svc().auth.getVerificationStatus())
  } catch (e) {
    if (isServiceError(e) && e.status === 401) {
      // the registration session ended (expired or signed out elsewhere): never keep polling without a session
      set({ phase: 'signed_out', student: null, events: [], drafts: {}, evaluations: {}, model: null, authNote: 'Your sign-in session on this browser has ended. If you have verified your email, sign in to continue.' })
      return true
    }
    throw e
  }
  if (!verified) return false
  announceVerified()
  const student = await svc().auth.current()
  if (student) await loadStudent({ ...student, emailVerified: true })
  return true
}
/** The emailed link (A6). Opening it verifies the address and authenticates nobody (B6-12): the server returns no
 *  session. Only the browser that registered, which still holds its pending session, continues into the app, after
 *  the server confirms that this session's own account is now verified. Any other browser or device (for example the
 *  phone the email was read on) is told to return to the computer where the student registered.
 *  Returns:
 *  - 'continued_in_other_tab': same browser, and the registration tab is still open; that tab goes to the Dashboard
 *    and this tab only confirms, so the student does not end up with two Dashboards;
 *  - 'signed_in': this browser's own session continues in this tab (no registration tab open);
 *  - 'verified': the student must return to the device where they registered. */
export async function openVerifyLink(token: string): Promise<VerifyResult['status'] | 'signed_in' | 'sign_in' | 'continued_in_other_tab'> {
  const r = await svc().auth.verifyEmail(token)
  if (r.status !== 'verified') return r.status
  if (state.phase === 'unverified') {
    // is this browser's pending session the account just verified? (a failure here falls through to the checks below)
    const own = await svc().auth.getVerificationStatus().then((v) => v.verified, () => false)
    if (own && (await handOffToWaitingTab())) return 'continued_in_other_tab'
  }
  announceVerified() // this browser's other tabs (the registration tab among them) check their own session at once
  if (state.phase !== 'unverified') return 'verified'
  if (!(await checkVerified())) return 'verified' // this browser's pending session belongs to another account
  if (getState().phase === 'signed_out') { set({ authNote: 'Email verified. Your sign-in session on this browser has ended, so please sign in.' }); return 'sign_in' }
  return 'signed_in'
}
/** After a link was opened: load the app if this browser is signed in, else show the sign-in page. */
export async function continueAfterVerify() {
  const student = await svc().auth.current()
  if (!student) { set({ phase: 'signed_out', student: null }); return }
  await enter(student)
}
export async function changePendingEmail(email: string) {
  const r = await svc().auth.changePendingEmail(email)
  const student = await svc().auth.current()
  if (student) set({ student })
  return r
}
// the API answers 403 EMAIL_NOT_VERIFIED to protected requests from an unverified account
globalThis.addEventListener?.('cforge:email-not-verified', () => { if (state.student) set({ phase: 'unverified', model: null }) })
export async function logout() {
  await endOpenVisits(sendVisitEvents) // the open visit's record must reach the server before the session ends
  await svc().auth.logout()
  set({ phase: 'signed_out', student: null, events: [], drafts: {}, evaluations: {}, model: null, formal: null })
}

export async function updateName(displayName: string) {
  set({ student: await svc().auth.updateName(displayName) })
}

// ---- password reset, continued like email verification (same browser and cross-device)
// The browser that asks for a reset keeps the server's request id here (shared by its tabs). The waiting Forgot password
// page polls with it; the link, opened in this browser, sends it so the server signs this browser in. Opened on another
// device, the link signs nobody in: the student returns to the computer, whose page asks for the new password (signing
// the asking page in by itself would let anyone who asked for a reset of someone else's address into that account).
const RESET_KEY = 'cforge:v2:password-reset-request'
/** Reset links work for one hour (A9). */
export const RESET_LINK_MS = 3600_000
export type PendingReset = { email: string; at: number; requestId?: string }
const kv = () => { try { return globalThis.localStorage ?? null } catch { return null } }
/** This browser's open password reset request, if it is younger than the link's lifetime. */
export function pendingReset(): PendingReset | null {
  try {
    const p = JSON.parse(kv()?.getItem(RESET_KEY) ?? 'null') as PendingReset | null
    if (p && typeof p.email === 'string' && typeof p.at === 'number' && Date.now() - p.at < RESET_LINK_MS) return p
  } catch { /* unreadable: treated as none */ }
  forgetPendingReset()
  return null
}
export function forgetPendingReset() { try { kv()?.removeItem(RESET_KEY) } catch { /* storage blocked */ } }

/** A9. Remembers the request in this browser, so its tabs can continue once the link is used. */
export async function requestPasswordReset(email: string) {
  const r = await svc().auth.requestPasswordReset(email)
  if (r.status === 'ok') {
    const p: PendingReset = { email: email.trim().toLowerCase(), at: Date.now(), ...(r.requestId ? { requestId: r.requestId } : {}) }
    try { kv()?.setItem(RESET_KEY, JSON.stringify(p)) } catch { /* storage blocked: the page still waits while it is open */ }
  }
  return r
}

/** The waiting Forgot password page, after the link was used in another tab or on another device: this browser goes on
 *  with its own new session if the link was opened here ('signed_in'), otherwise the sign-in page opens with the email
 *  filled in ('sign_in'). */
async function continueAfterReset(email: string): Promise<'signed_in' | 'sign_in'> {
  forgetPendingReset()
  const student = await svc().auth.current()
  if (student) { await enter(student); return 'signed_in' }
  set({ phase: 'signed_out', student: null, events: [], drafts: {}, evaluations: {}, model: null, formal: null, authEmail: email, authNote: 'Your password was changed. Sign in with your new password.' })
  return 'sign_in'
}
/** Polled by the waiting Forgot password page (A13): null while the password is unchanged. */
export async function checkPasswordReset(p: PendingReset): Promise<'signed_in' | 'sign_in' | null> {
  if (!p.requestId) return null
  const { status } = await svc().auth.getPasswordResetStatus(p.requestId)
  return status === 'reset' ? continueAfterReset(p.email) : null
}

/** The emailed reset link (A10). A reset ends every older session of the student. Returns:
 *  - 'continued_in_other_tab': this browser asked for the reset and its Forgot password tab is still open; that tab goes
 *    to the Dashboard with the new session, and this tab only confirms (no second Dashboard);
 *  - 'signed_in': this browser asked for the reset; this tab continues to the Dashboard itself;
 *  - 'other_device': the link was opened elsewhere (for example on the phone the email was read on); nobody is signed in
 *    here, and the student returns to the computer where they asked, which asks for the new password. */
export async function resetPassword(token: string, newPassword: string): Promise<'signed_in' | 'continued_in_other_tab' | 'other_device' | 'invalid' | 'expired'> {
  const r = await svc().auth.resetPassword(token, newPassword, pendingReset()?.requestId)
  if (r.status !== 'ok') return r.status
  if (r.session) {
    // the new session is stored for the whole browser: the waiting tab checks A13, then signs in with it
    if (await handOffToWaitingTab(800, 'password-reset')) return 'continued_in_other_tab'
    forgetPendingReset()
    announceVerified('password-reset')
    await enter(r.session.student)
    return 'signed_in'
  }
  set({ phase: 'signed_out', student: null, events: [], drafts: {}, evaluations: {}, model: null, formal: null })
  return 'other_device'
}

function pushEvents(list: ProgressEventDTO[]) {
  if (list.length) set({ events: [...state.events, ...list] })
}
const newDecisions = (before: LearnerModel | null): Decision[] => (state.model?.decisions ?? []).slice(before?.decisions.length ?? 0)

/** `duplicate`: identical to an earlier submission on this activity, so it was counted once (not as new evidence). */
export type SubmitOutcome = { evaluation: EvaluationDTO; decisions: Decision[]; remediationOpened: boolean; duplicate: boolean }

/** The request for a submission. The context comes from the adaptive engine; the ids make a repeat safe (contract E1). */
function evaluationRequest(activityId: string, submission: Submission, activeMs?: number): QueuedSubmission {
  const m = state.model!
  const access = activityAccess(m, state.content!, activityId)
  if (!access.allowed || access.readOnly || !access.context) throw new Error(access.reason || 'This activity cannot be submitted right now.')
  return { activityId, submission, context: access.context, remediationId: m.remediation?.id, clientRequestId: uuid(), clientSubmittedAt: new Date().toISOString(), ...(activeMs === undefined ? {} : { activeMs }) }
}

async function grade(req: EvaluationRequest): Promise<SubmitOutcome> {
  const before = state.model
  const hadRemediation = !!state.model?.remediation
  const { evaluation, event } = await svc().evaluation.evaluate(req)
  set({ evaluations: { ...state.evaluations, [req.activityId]: evaluation } })
  pushEvents([event])
  return { evaluation, decisions: newDecisions(before), remediationOpened: !hadRemediation && !!state.model?.remediation, duplicate: event.type === 'attempt' && !!event.payload.duplicateOf }
}

/** Grade a submission; the server records the attempt. */
export async function submit(activityId: string, submission: Submission): Promise<SubmitOutcome> {
  return grade(evaluationRequest(activityId, submission))
}

/** Like submit, but a press the server cannot be reached for is kept on this device and sent by syncOutbox. */
export async function submitOrQueue(activityId: string, submission: Submission, activeMs?: number): Promise<SubmitOutcome | { queued: true }> {
  const req = evaluationRequest(activityId, submission, activeMs)
  try {
    return await grade(req)
  } catch (e) {
    if (!unreachable(e)) throw e
    // the request may have reached the server before the connection dropped: the same clientRequestId makes the resend safe
    counted(box().update((o) => { o.submissions.push(req) }))
    return { queued: true }
  }
}

// ---- work kept on this device while the server cannot be reached
const box = () => outbox(state.student!.id)
const counted = (o: OutboxData) => set({ outbox: { drafts: Object.keys(o.drafts).length, submissions: o.submissions.length } })
/** No answer at all (offline, connection dropped). An HTTP error is an answer. */
const unreachable = (e: unknown) => isServiceError(e) && e.status === 0 && !e.details?.timeout

export type SyncResult = { checked: number; passed: number; refused: { activityId: string; reason: string }[] }
let syncing = false
/** Sends the kept drafts, then the queued submissions, oldest first. Stops when the server cannot be reached; call again later. */
export async function syncOutbox(): Promise<SyncResult> {
  const out: SyncResult = { checked: 0, passed: 0, refused: [] }
  // during a formal session the server refuses learning requests: keep the work on this device until it ends
  if (state.phase !== 'ready' || !state.student || syncing || state.formal?.status === 'in_progress') return out
  syncing = true
  try {
    for (const [id, d] of Object.entries(box().read().drafts)) {
      try { await sendDraft(id, d.code, d.updatedAt) } catch (e) {
        if (unreachable(e)) throw e
        counted(box().update((o) => { delete o.drafts[id] })) // refused (e.g. an unknown activity): nothing to retry
      }
    }
    for (const q of box().read().submissions) {
      try {
        const r = await grade(q)
        out.checked++
        if (r.evaluation.passed) out.passed++
      } catch (e) {
        if (unreachable(e)) throw e
        out.refused.push({ activityId: q.activityId, reason: message(e) }) // e.g. the activity is locked by now
      }
      counted(box().update((o) => { o.submissions = o.submissions.filter((x) => x.clientRequestId !== q.clientRequestId) }))
    }
  } catch (e) {
    if (!unreachable(e)) throw e
  } finally {
    syncing = false
  }
  return out
}

export async function answerItem(itemId: string, response: ItemResponse, remediationId?: string) {
  const before = state.model
  const r = await svc().evaluation.evaluateItem({ itemId, response, remediationId })
  pushEvents([r.event])
  return { ...r, decisions: newDecisions(before) }
}

export async function appendEvents(events: ClientEventInput[]) {
  const before = state.model
  const list = await svc().progress.append(events)
  pushEvents(list)
  return newDecisions(before)
}

/** Visit records (D29) go through the usual event request, sent with keepalive so it survives the page closing. */
export const sendVisitEvents = (events: { type: string; payload: Record<string, unknown> }[]) => appendEvents(events as ClientEventInput[])

export async function openHint(activityId: string, level: 1 | 2 | 3, line?: number) {
  const r = await svc().tutor.hint({ activityId, level, evaluationId: state.evaluations[activityId]?.id, line })
  pushEvents([r.event])
  return r.hint
}

/** A tutor question (T2); the server records it as assistance and returns the event. */
export async function askTutor(req: TutorAskRequest) {
  const r = await svc().tutor.ask(req)
  if (r.event) pushEvents([r.event])
  return r
}

const noting = new Set<string>()
/** Narration or a concept reference used on an activity: recorded once per try, and it makes the try guided. */
export function noteVoice(voiceNote?: string) { if (state.voiceNote !== voiceNote) set({ voiceNote }) }
export function noteAssist(activityId: string, kind: 'narration' | 'reference') {
  const key = `${activityId}|${kind}`
  if (state.phase !== 'ready' || noting.has(key) || state.model?.pendingAssist[activityId]?.help.includes(kind)) return
  noting.add(key)
  void appendEvents([{ type: 'assist', payload: { activityId, kind, source: 'student' } }]).catch(() => undefined).finally(() => noting.delete(key))
}

export async function markVisualizerUsed(activityId: string) {
  await appendEvents([{ type: 'assist', payload: { activityId, kind: 'visualizer', source: 'student' } }])
}

const draftTimers = new Map<string, ReturnType<typeof setTimeout>>()
export function saveDraft(activityId: string, code: string) {
  set({ drafts: { ...state.drafts, [activityId]: code } })
  const updatedAt = new Date().toISOString()
  // kept on this device until the server has it, so nothing typed offline is lost
  if (state.student) counted(box().update((o) => { o.drafts[activityId] = { code, updatedAt } }))
  clearTimeout(draftTimers.get(activityId))
  draftTimers.set(activityId, setTimeout(() => { void sendDraft(activityId, code, updatedAt).catch(() => undefined) }, 400))
}

async function sendDraft(activityId: string, code: string, updatedAt: string) {
  await svc().progress.saveDraft(activityId, code, updatedAt)
  if (state.student) counted(box().update((o) => { if (o.drafts[activityId]?.updatedAt === updatedAt) delete o.drafts[activityId] }))
}

/** Settings saved before thresholds were fixed may still carry them: they are ignored and never sent back. */
function ownSettings(s: SettingsDTO): SettingsDTO {
  const { thresholds: _ignored, ...rest } = s as SettingsDTO & { thresholds?: unknown }
  return rest
}

export async function saveSettings(patch: Partial<SettingsDTO>) {
  const next = { ...state.settings, ...patch }
  set({ settings: next })
  await svc().progress.saveSettings(next)
}

/** Restore the exact new-student state (0/23, 0 of the published activities, all Not Assessed). */
export async function resetProgress() {
  await svc().progress.reset()
  // the server keeps a reset record (contract P5); the history before it is no longer shown
  set({ events: await svc().progress.events(), drafts: {}, evaluations: {} })
}
