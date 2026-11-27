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
} from '../services/api/types'
import { DEFAULT_SETTINGS } from '../services/api/types'
import type { Labs, Services } from '../services/interfaces'
import { createServices } from '../services'
import { activityAccess, buildModel, indexContent, type Decision, type EngineContent, type LearnerModel } from '../adaptive'

export type AppState = {
  phase: 'booting' | 'signed_out' | 'loading' | 'ready' | 'error'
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
    state.model = state.content ? buildModel(state.events, state.content, state.settings.thresholds) : null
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
    await loadStudent(student)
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
    settings,
    evaluations: {},
  })
}

export async function register(req: RegisterRequest) {
  const session = await svc().auth.register(req)
  await loadStudent(session.student)
}
export async function login(req: LoginRequest) {
  const session = await svc().auth.login(req)
  await loadStudent(session.student)
}
export async function logout() {
  await svc().auth.logout()
  set({ phase: 'signed_out', student: null, events: [], drafts: {}, evaluations: {}, model: null })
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
