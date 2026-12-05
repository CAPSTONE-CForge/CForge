// Service interfaces. Components and the store depend only on these — never on localStorage or fetch.
// The app uses the Api… implementations (services/api); tests use an in-memory server (tests/support).
import type {
  ActivityDTO,
  AdminOverviewDTO,
  AdminPageDTO,
  AdminRecordDTO,
  AdminRecordKind,
  AdminStudentDTO,
  AdminStudentDetailDTO,
  CatalogDTO,
  ClientEventInput,
  DraftDTO,
  EvaluationRequest,
  EvaluationResponse,
  FormalSessionResponse,
  FormalSubmitRequest,
  FormalSubmitResult,
  FormalTasksDTO,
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
  RegisterResult,
  ResendResult,
  ResetResult,
  VerifyResult,
  TutorAnswerDTO,
  TutorAskRequest,
} from './api/types'
import type { LABS } from '../content/labs'

export type Labs = typeof LABS

export interface AuthService {
  /** Signs the new student in. A new account starts unverified until its email is verified. */
  register(req: RegisterRequest): Promise<RegisterResult>
  login(req: LoginRequest): Promise<SessionDTO>
  logout(): Promise<void>
  /** The signed-in student, or null. */
  current(): Promise<StudentDTO | null>
  /** Sends a new verification link to the signed-in student's pending email. */
  resendVerification(email: string): Promise<ResendResult>
  /** Checks a link token; works signed in or not. */
  verifyEmail(token: string): Promise<VerifyResult>
  getVerificationStatus(): Promise<{ verified: boolean }>
  /** Only while unverified: replaces the pending email and sends a new link. Rejects an email that belongs to another account. */
  changePendingEmail(newEmail: string): Promise<ResendResult>
  /** A9: emails a reset link. Answers ok whether or not an account has this email. */
  requestPasswordReset(email: string): Promise<ResendResult>
  /** A10: sets a new password from a reset link; works signed in or not. */
  resetPassword(token: string, newPassword: string): Promise<ResetResult>
  /** A11: renames the signed-in student. */
  updateName(displayName: string): Promise<StudentDTO>
  /** A12: a wrong current password rejects with code WRONG_PASSWORD (422), never 401. */
  changePassword(currentPassword: string, newPassword: string): Promise<void>
}

export interface ContentService {
  catalog(): Promise<CatalogDTO>
  activity(id: string): Promise<ActivityDTO>
  /** Laboratory experiments. Bundled with the frontend (their code is generated in the browser). */
  labs(): Promise<Labs>
}

export interface ProgressService {
  events(): Promise<ProgressEventDTO[]>
  /** Append client-originated events (assist, lab_run, diagnostic_completed, diagnostic_reset). */
  append(events: ClientEventInput[]): Promise<ProgressEventDTO[]>
  drafts(): Promise<DraftDTO[]>
  /** `updatedAt`: when the student typed it (a draft typed offline is sent later). The newer draft wins; the answer is the one kept. */
  saveDraft(activityId: string, code: string, updatedAt?: string): Promise<DraftDTO>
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

/** Formal Assessment Mode (SRS FR-FAM). While a session is in progress the server refuses every learning, tutor and AI request. */
export interface FormalService {
  session(): Promise<FormalSessionResponse>
  start(): Promise<FormalSessionResponse>
  tasks(): Promise<FormalTasksDTO>
  /** Recorded as a formal record; the answer carries compiler and runtime messages only. */
  submit(req: FormalSubmitRequest): Promise<FormalSubmitResult>
  finish(): Promise<void>
}

export interface AdminService {
  overview(): Promise<AdminOverviewDTO>
  students(query: string, page: number, pageSize: number): Promise<AdminPageDTO<AdminStudentDTO>>
  student(id: string): Promise<AdminStudentDetailDTO>
  records(id: string, kind: AdminRecordKind, page: number, pageSize: number): Promise<AdminPageDTO<AdminRecordDTO>>
  setDisabled(id: string, disabled: boolean): Promise<void>
  resetProgress(id: string): Promise<void>
  deleteStudent(id: string): Promise<void>
}

export type Services = {
  auth: AuthService
  content: ContentService
  progress: ProgressService
  evaluation: EvaluationService
  tutor: TutorService
  formal: FormalService
  admin: AdminService
}
