// Client store: UI state plus cached server state. Everything persistent goes through the services;
// the learner model is always recomputed from the event log by the pure adaptive engine.
import { useSyncExternalStore } from 'react'
import type {
  CatalogDTO,
  ClientEventInput,
  EvaluationDTO,
  ItemResponse,
  LoginRequest,
  ProgressEventDTO,
  RegisterRequest,
  SettingsDTO,
  StudentDTO,
  Submission,
  VerifyResult,
} from '../services/api/types'
import { DEFAULT_SETTINGS, THRESHOLDS } from '../services/api/types'
import type { Labs, Services } from '../services/interfaces'
import { createServices } from '../services'
import { isServiceError } from '../services/errors'
import { announceVerified } from './verifyWatch'
import { activityAccess, buildModel, indexContent, type Decision, type EngineContent, type LearnerModel } from '../adaptive'

export type AppState = {
  // unverified: signed in, but nothing else loads until the email is verified (the Verify page is all the app shows)
  phase: 'booting' | 'signed_out' | 'unverified' | 'loading' | 'ready' | 'error'
  /** When the sign-up email was sent (this session), so the Verify page can show the resend countdown at once. */
  verifySentAt?: number
  /** Shown on the sign-in page, e.g. after a link verified the email on a device that was not signed in. */
  authNote?: string
  error?: string
  mode: 'mock' | 'api'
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
}

let services: Services | undefined
let state: AppState = { phase: 'booting', mode: 'mock', student: null, catalog: null, content: null, labs: null, events: [], drafts: {}, settings: DEFAULT_SETTINGS, model: null, evaluations: {} }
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
    set({ mode: services.mode })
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
  const [catalog, events, drafts, settings, labs] = await Promise.all([s.content.catalog(), s.progress.events(), s.progress.drafts(), s.progress.settings(), s.content.labs()])
  set({
    phase: 'ready',
    catalog,
    content: indexContent(catalog),
    labs,
    events,
    drafts: Object.fromEntries(drafts.map((d) => [d.activityId, d.code])),
    settings: ownSettings(settings),
    evaluations: {},
  })
}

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
/** Demo mode sends no email, so it never asks; API mode needs an explicit true. */
const isVerified = (s: StudentDTO) => state.mode === 'mock' || s.emailVerified === true
async function enter(student: StudentDTO) {
  set({ authNote: undefined })
  const hold = () => set({ phase: 'unverified', student, events: [], drafts: {}, evaluations: {}, model: null })
  if (!isVerified(student)) return hold()
  try {
    await loadStudent(student)
  } catch (e) {
    if (isServiceError(e) && e.code === 'EMAIL_NOT_VERIFIED') return hold() // the server knows better than the cached flag
    throw e
  }
}
/** "I've verified my email": true once the server says so, and then the app loads. */
export async function checkVerified(): Promise<boolean> {
  const { verified } = await svc().auth.getVerificationStatus()
  if (!verified) return false
  announceVerified()
  const student = await svc().auth.current()
  if (student) await loadStudent({ ...student, emailVerified: true })
  return true
}
/** The emailed link (A6). Verified: sign in with the session the server returns, else keep this browser's session,
 *  else show the sign-in page. Returns 'signed_in' when the app is open, 'sign_in' when the student must sign in. */
export async function openVerifyLink(token: string): Promise<Exclude<VerifyResult['status'], 'verified'> | 'signed_in' | 'sign_in'> {
  const r = await svc().auth.verifyEmail(token)
  if (r.status !== 'verified') return r.status
  announceVerified()
  // the session A6 returns belongs to the student this link just verified, whatever flag it carries
  const student = r.session ? { ...r.session.student, emailVerified: true } : await svc().auth.current()
  if (!student) { set({ phase: 'signed_out', student: null, authNote: 'Email verified. Please sign in.' }); return 'sign_in' }
  await enter(student)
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
  await svc().auth.logout()
  set({ phase: 'signed_out', student: null, events: [], drafts: {}, evaluations: {}, model: null })
}

export async function updateName(displayName: string) {
  set({ student: await svc().auth.updateName(displayName) })
}

/** A reset ends every session of the student, so this browser signs out too and the sign-in page says why. */
export async function resetPassword(token: string, newPassword: string) {
  const r = await svc().auth.resetPassword(token, newPassword)
  if (r.status === 'ok') set({ phase: 'signed_out', student: null, events: [], drafts: {}, evaluations: {}, model: null, authNote: 'Password changed. Sign in with your new password.' })
  return r.status
}

function pushEvents(list: ProgressEventDTO[]) {
  if (list.length) set({ events: [...state.events, ...list] })
}
const newDecisions = (before: LearnerModel | null): Decision[] => (state.model?.decisions ?? []).slice(before?.decisions.length ?? 0)

export type SubmitOutcome = { evaluation: EvaluationDTO; decisions: Decision[]; remediationOpened: boolean }

/** Grade a submission. The context comes from the adaptive engine; the server records the attempt. */
export async function submit(activityId: string, submission: Submission): Promise<SubmitOutcome> {
  const m = state.model!
  const access = activityAccess(m, state.content!, activityId)
  if (!access.allowed || access.readOnly || !access.context) throw new Error(access.reason || 'This activity cannot be submitted right now.')
  const before = state.model
  const hadRemediation = !!m.remediation
  const { evaluation, event } = await svc().evaluation.evaluate({ activityId, submission, context: access.context, remediationId: m.remediation?.id })
  set({ evaluations: { ...state.evaluations, [activityId]: evaluation } })
  pushEvents([event])
  return { evaluation, decisions: newDecisions(before), remediationOpened: !hadRemediation && !!state.model?.remediation }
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

export async function openHint(activityId: string, level: 1 | 2 | 3, line?: number) {
  const r = await svc().tutor.hint({ activityId, level, evaluationId: state.evaluations[activityId]?.id, line })
  pushEvents([r.event])
  return r.hint
}

export async function markVisualizerUsed(activityId: string) {
  await appendEvents([{ type: 'assist', payload: { activityId, kind: 'visualizer', source: 'student' } }])
}

const draftTimers = new Map<string, ReturnType<typeof setTimeout>>()
export function saveDraft(activityId: string, code: string) {
  set({ drafts: { ...state.drafts, [activityId]: code } })
  clearTimeout(draftTimers.get(activityId))
  draftTimers.set(activityId, setTimeout(() => { void svc().progress.saveDraft(activityId, code).catch(() => undefined) }, 400))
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

/** Restore the exact new-student state (0/23, 0/345, all Not Assessed). */
export async function resetProgress() {
  await svc().progress.reset()
  set({ events: [], drafts: {}, evaluations: {} })
}
