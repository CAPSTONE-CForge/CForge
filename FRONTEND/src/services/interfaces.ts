// Service interfaces. Components and the store depend only on these — never on localStorage or fetch.
// Each has a Mock… implementation (services/mock) and an Api… implementation (services/api),
// chosen by VITE_API_MODE in services/index.ts.
import type {
  ActivityDTO,
  CatalogDTO,
  ClientEventInput,
  DraftDTO,
  EvaluationRequest,
  EvaluationResponse,
  HintRequest,
  HintResponse,
  ItemEvaluationRequest,
  ItemEvaluationResponse,
  LoginRequest,
  ProgressEventDTO,
  RegisterRequest,
  SessionDTO,
  SettingsDTO,
  StudentDTO,
  TutorAnswerDTO,
  TutorAskRequest,
} from './api/types'
import type { LABS } from '../content/labs'

export type Labs = typeof LABS

export interface AuthService {
  register(req: RegisterRequest): Promise<SessionDTO>
  login(req: LoginRequest): Promise<SessionDTO>
  logout(): Promise<void>
  /** The signed-in student, or null. */
  current(): Promise<StudentDTO | null>
}

export interface ContentService {
  catalog(): Promise<CatalogDTO>
  activity(id: string): Promise<ActivityDTO>
  /** Laboratory experiments. Bundled with the frontend in both modes (their code is generated in the browser). */
  labs(): Promise<Labs>
}

export interface ProgressService {
  events(): Promise<ProgressEventDTO[]>
  /** Append client-originated events (assist, lab_run, diagnostic_completed, diagnostic_reset). */
  append(events: ClientEventInput[]): Promise<ProgressEventDTO[]>
  drafts(): Promise<DraftDTO[]>
  saveDraft(activityId: string, code: string): Promise<DraftDTO>
  settings(): Promise<SettingsDTO>
  saveSettings(s: SettingsDTO): Promise<SettingsDTO>
  /** Restore the new-student state: deletes all events and drafts. Settings are kept. */
  reset(): Promise<void>
}

export interface EvaluationService {
  /** Grades a submission and records the attempt event (single write path for attempts). */
  evaluate(req: EvaluationRequest): Promise<EvaluationResponse>
  /** Grades a diagnostic or quick-check item and records the response event. */
  evaluateItem(req: ItemEvaluationRequest): Promise<ItemEvaluationResponse>
}

export interface TutorService {
  /** Returns a hint and records the `assist` event (hint use makes the try guided). */
  hint(req: HintRequest): Promise<HintResponse>
  ask(req: TutorAskRequest): Promise<TutorAnswerDTO>
}

export type Services = {
  mode: 'mock' | 'api'
  auth: AuthService
  content: ContentService
  progress: ProgressService
  evaluation: EvaluationService
  tutor: TutorService
}
