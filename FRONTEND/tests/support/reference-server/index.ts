// Test-only reference server: every service of the API contract (same DTOs, same errors, the single write path for
// attempts, the lock check), in-process, using the server-only content and graders. Used by the unit tests directly and
// by the fake HTTP backend for the browser tests (e2e/fakeApi.ts). Never part of the app.
import type {
  AttemptPayload,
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
  RegisterResult,
  ResendResult,
  ResetResult,
  SessionDTO,
  VerifyResult,
  SettingsDTO,
  StudentDTO,
  TutorAnswerDTO,
  TutorAskRequest,
} from '../../../src/services/api/types'
import { THRESHOLDS } from '../../../src/services/api/types'
import type { AuthService, ContentService, EvaluationService, ProgressService, Services, TutorService } from '../../../src/services/interfaces'
import { computeAssistance } from '../../../src/services/assistance'
import { MemoryStore, ReferenceDb, hashPassword, toStudent, uuid, type KeyValueStore } from './db'
import { hintFor, answerFor } from '../../../src/services/mock/tutorRules'
import { activityAccess, buildModel, hintCap, indexContent, reinforcementCheck, verificationActivity, type EngineContent } from '../../../src/adaptive'
import { LABS } from '../../../src/content/labs'
import { submissionHash } from '../../../src/services/submissions'

type Server = typeof import('../../../src/content/server')
let serverP: Promise<Server> | undefined
const server = () => (serverP ??= import('../../../src/content/server'))

const CLIENT_EVENTS = new Set(['assist', 'diagnostic_completed', 'diagnostic_reset', 'lab_run', 'activity_opened', 'activity_left'])
const SESSION_DAYS = 30

class RefAuth implements AuthService {
  db: ReferenceDb
  constructor(db: ReferenceDb) { this.db = db }
  async register(req: RegisterRequest): Promise<RegisterResult> {
    const email = req.email.trim().toLowerCase()
    const displayName = req.displayName.trim()
    if (!displayName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) this.db.fail('VALIDATION', 'Enter your name and a valid email address.', 422)
    if (req.password.length < 8) this.db.fail('VALIDATION', 'Use a password with at least 8 characters.', 422)
    const accounts = this.db.accounts()
    if (accounts.some((a) => a.email === email)) this.db.fail('CONFLICT', 'An account with this email already exists. Sign in instead.', 409)
    const salt = uuid()
    // demo mode sends no email, so a new account counts as verified at once
    const student: StudentDTO = { id: uuid(), displayName, email, createdAt: new Date().toISOString(), demo: req.demo ?? null, emailVerified: true }
    accounts.push({ ...student, salt, passwordHash: await hashPassword(req.password, salt) })
    this.db.saveAccounts(accounts)
    return { status: 'verified', email, session: this.start(student) }
  }
  async login(req: LoginRequest): Promise<SessionDTO> {
    const email = req.email.trim().toLowerCase()
    const acc = this.db.accounts().find((a) => a.email === email)
    if (!acc || (await hashPassword(req.password, acc.salt)) !== acc.passwordHash) this.db.fail('UNAUTHORIZED', 'The email or password is not correct.', 401)
    return this.start(toStudent(acc))
  }
  private start(student: StudentDTO): SessionDTO {
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString()
    const token = uuid()
    this.db.setSession({ token, studentId: student.id, expiresAt })
    return { token, expiresAt, student }
  }
  async logout() { this.db.setSession(null) }
  async current() { return this.db.currentStudent() }

  // demo mode: accounts are always verified, so there is nothing to send, check or change
  async resendVerification(): Promise<ResendResult> { return { status: 'ok' } }
  async verifyEmail(): Promise<VerifyResult> { return { status: 'already_verified' } }
  async getVerificationStatus() { return { verified: true } }
  async changePendingEmail(): Promise<ResendResult> { return this.db.fail('ALREADY_VERIFIED', 'This email address is already verified.', 409) }
  // demo mode sends no email, so there is no reset link (the app does not offer it in demo mode)
  async requestPasswordReset(): Promise<ResendResult> { return this.db.fail('VALIDATION', 'Password reset needs email, which demo mode does not send.', 422) }
  async resetPassword(): Promise<ResetResult> { return { status: 'invalid' } }
  async updateName(displayName: string): Promise<StudentDTO> {
    const name = displayName.trim()
    if (!name || name.length > 60) this.db.fail('VALIDATION', 'Enter a name with 1 to 60 characters.', 422)
    const acc = this.account()
    acc.displayName = name
    this.db.saveAccounts(this.db.accounts().map((a) => (a.id === acc.id ? acc : a)))
    return toStudent(acc)
  }
  async changePassword(currentPassword: string, newPassword: string) {
    const acc = this.account()
    if ((await hashPassword(currentPassword, acc.salt)) !== acc.passwordHash) this.db.fail('WRONG_PASSWORD', 'Your current password is not correct.', 422)
    if (newPassword.length < 8) this.db.fail('VALIDATION', 'Use a new password with at least 8 characters.', 422)
    acc.salt = uuid()
    acc.passwordHash = await hashPassword(newPassword, acc.salt)
    this.db.saveAccounts(this.db.accounts().map((a) => (a.id === acc.id ? acc : a)))
  }
  private account() {
    const id = this.db.requireStudent().id
    return this.db.accounts().find((a) => a.id === id)!
  }
}

class RefContent implements ContentService {
  db: ReferenceDb
  private cache?: CatalogDTO
  constructor(db: ReferenceDb) { this.db = db }
  async catalog() {
    if (!this.cache) this.cache = (await server()).buildCatalog()
    return this.cache
  }
  async activity(id: string) {
    const s = await server()
    const a = s.ACT[id]
    if (!a) this.db.fail('NOT_FOUND', `Activity ${id} does not exist.`, 404)
    return s.toActivityDTO(a)
  }
  async labs() { return LABS }
}

class RefProgress implements ProgressService {
  db: ReferenceDb
  constructor(db: ReferenceDb) { this.db = db }
  async events() { return this.db.events(this.db.requireStudent().id) }
  async append(list: ClientEventInput[]): Promise<ProgressEventDTO[]> {
    const id = this.db.requireStudent().id
    for (const e of list) if (!CLIENT_EVENTS.has(e.type)) this.db.fail('VALIDATION', `Event type ${e.type} is written by the server.`, 422)
    return list.map((e) => this.db.append(id, e.type, e.payload as never))
  }
  async drafts() { return this.db.drafts(this.db.requireStudent().id) }
  async saveDraft(activityId: string, code: string, updatedAt = new Date().toISOString()): Promise<DraftDTO> {
    const id = this.db.requireStudent().id
    // contract P4: the newer draft wins
    const kept = this.db.drafts(id).find((x) => x.activityId === activityId)
    if (kept && kept.updatedAt > updatedAt) return kept
    const d = { activityId, code, updatedAt }
    this.db.saveDraft(id, d)
    return d
  }
  async settings() { return this.db.settings(this.db.requireStudent().id) }
  async saveSettings(s: SettingsDTO) {
    this.db.saveSettings(this.db.requireStudent().id, s)
    return s
  }
  async reset() { this.db.resetProgress(this.db.requireStudent().id) }
}

const SUBMISSION_FOR: Record<string, string> = { code: 'code', fix: 'code', trace: 'trace', build: 'build', memory: 'memory' }

class RefEvaluation implements EvaluationService {
  db: ReferenceDb
  private index?: EngineContent
  constructor(db: ReferenceDb) { this.db = db }
  async evaluate(req: EvaluationRequest): Promise<EvaluationResponse> {
    const student = this.db.requireStudent()
    const s = await server()
    const a = s.ACT[req.activityId]
    if (!a) this.db.fail('NOT_FOUND', `Activity ${req.activityId} does not exist.`, 404)
    if (SUBMISSION_FOR[a.kind] !== req.submission.kind) this.db.fail('VALIDATION', `A ${a.kind} activity expects a ${SUBMISSION_FOR[a.kind]} submission.`, 422)
    const events = this.db.events(student.id)
    // contract E1: a repeat of an already graded request (same clientRequestId) returns the stored result and records nothing
    const repeat = req.clientRequestId ? events.find((e) => e.type === 'attempt' && e.payload.clientRequestId === req.clientRequestId) : undefined
    if (repeat?.type === 'attempt') {
      const evaluation = this.db.evaluations(student.id).find((e) => e.id === repeat.payload.evaluationId)
      if (evaluation) return { evaluation, event: repeat }
    }
    // Backend requirement (API_CONTRACT §2 E1): refuse grading for an activity that is locked for this student.
    this.index ??= indexContent(s.buildCatalog())
    const access = activityAccess(buildModel(events, this.index, THRESHOLDS), this.index, a.id)
    if (!access.allowed || access.readOnly) this.db.fail('FORBIDDEN', access.reason || 'This activity is locked for you right now.', 403, { reason: 'ACTIVITY_LOCKED', activityId: a.id })
    const submissionNo = events.filter((e) => e.type === 'attempt' && e.payload.activityId === a.id).length + 1
    // identical resubmissions are counted once: point at the first identical attempt on this activity
    const hash = submissionHash(req.submission)
    const same = events.find((e) => e.type === 'attempt' && e.payload.activityId === a.id && e.payload.submissionHash === hash)
    const evaluation = s.grade({ activity: a, submission: req.submission, context: req.context, submissionNo, id: uuid(), now: new Date().toISOString() })
    const payload: AttemptPayload = {
      evaluationId: evaluation.id,
      activityId: a.id,
      objective: a.so,
      difficulty: a.diff,
      kind: a.kind,
      context: req.context,
      ...(req.remediationId ? { remediationId: req.remediationId } : {}),
      submissionNo,
      passed: evaluation.passed,
      compiled: evaluation.compiled,
      testsPassed: evaluation.tests.filter((t) => t.passed).length,
      testsTotal: evaluation.tests.length,
      checksPassed: evaluation.checks.filter((c) => c.passed).length,
      checksTotal: evaluation.checks.length,
      passedSkills: evaluation.bySubSkill.filter((x) => x.failed === 0).map((x) => x.subSkill),
      failedSkills: evaluation.bySubSkill.filter((x) => x.failed > 0).map((x) => x.subSkill),
      diagnosis: evaluation.diagnosis,
      ...(evaluation.trace ? { traceAccuracy: evaluation.trace.accuracy } : {}),
      ...(req.submission.kind === 'code' ? { code: req.submission.code } : {}),
      assistance: computeAssistance(events, a.id, a.kind),
      ...(req.clientRequestId ? { clientRequestId: req.clientRequestId } : {}),
      ...(req.clientSubmittedAt ? { clientSubmittedAt: req.clientSubmittedAt } : {}),
      ...(typeof req.activeMs === 'number' && req.activeMs >= 0 ? { responseMs: Math.min(Math.round(req.activeMs), 864e5) } : {}),
      submissionHash: hash,
      ...(same ? { duplicateOf: same.id } : {}),
    }
    const event = this.db.append(student.id, 'attempt', payload)
    this.db.saveEvaluation(student.id, evaluation)
    return { evaluation, event }
  }
  async evaluateItem(req: ItemEvaluationRequest): Promise<ItemEvaluationResponse> {
    const student = this.db.requireStudent()
    const s = await server()
    const item = s.ITEM[req.itemId]
    if (!item) this.db.fail('NOT_FOUND', `Item ${req.itemId} does not exist.`, 404)
    if (req.response.kind !== 'skip' && req.response.kind !== item.type) this.db.fail('VALIDATION', `Item ${item.id} expects a ${item.type} response.`, 422)
    if (req.remediationId && req.response.kind === 'skip') this.db.fail('VALIDATION', 'The quick check cannot be skipped.', 422)
    const g = s.gradeItem(item, req.response)
    const event = req.remediationId
      ? this.db.append(student.id, 'quickcheck_response', { remediationId: req.remediationId, itemId: item.id, subSkill: item.subSkills[0], correct: g.correct, response: g.response })
      : this.db.append(student.id, 'diagnostic_response', { itemId: item.id, objective: item.so, subSkills: item.subSkills, correct: g.correct, skipped: g.skipped, response: g.response })
    return { correct: g.correct, skipped: g.skipped, feedback: g.feedback, output: g.output, event }
  }
}

class RefTutor implements TutorService {
  db: ReferenceDb
  private index?: EngineContent
  constructor(db: ReferenceDb) { this.db = db }
  /** What the engine allows on this activity now (contract T1/T2: hint cap, no help during verification). */
  private async allowed(studentId: string, activityId: string) {
    this.index ??= indexContent((await server()).buildCatalog())
    const m = buildModel(this.db.events(studentId), this.index, THRESHOLDS)
    return { cap: hintCap(m, this.index, activityId), verifying: verificationActivity(m, this.index, activityId) || reinforcementCheck(m, this.index, activityId) }
  }
  async hint(req: HintRequest): Promise<HintResponse> {
    const student = this.db.requireStudent()
    const s = await server()
    const a = s.ACT[req.activityId]
    if (!a) this.db.fail('NOT_FOUND', `Activity ${req.activityId} does not exist.`, 404)
    const { cap, verifying } = await this.allowed(student.id, a.id)
    if (req.level > cap) this.db.fail('FORBIDDEN', verifying ? 'Hints are off during a verification or check try.' : a.diff === 'hard' ? 'Only the Level 1 hint is open on Hard activities.' : `Hint level ${req.level} is not available for this activity now.`, 403)
    const ev = req.evaluationId ? this.db.evaluations(student.id).find((e) => e.id === req.evaluationId) : undefined
    const hint = { ...hintFor(s, a, req.level, ev, req.line), source: 'rules' as const }
    const event = this.db.append(student.id, 'assist', { activityId: a.id, kind: 'hint', level: req.level, source: 'student' })
    return { hint, event }
  }
  async ask(req: TutorAskRequest): Promise<TutorAnswerDTO> {
    const student = this.db.requireStudent()
    const s = await server()
    const a = s.ACT[req.activityId]
    if (!a) this.db.fail('NOT_FOUND', `Activity ${req.activityId} does not exist.`, 404)
    if (a.diff === 'hard') this.db.fail('FORBIDDEN', 'Tutor questions are switched off while you work on a Hard activity.', 403)
    if ((await this.allowed(student.id, a.id)).verifying) this.db.fail('FORBIDDEN', 'Tutor questions are off during a verification or check try.', 403)
    const ev = req.evaluationId ? this.db.evaluations(student.id).find((e) => e.id === req.evaluationId) : undefined
    // a tutor question makes the try guided (proposal, Evaluation B), so it is recorded like a hint
    const event = this.db.append(student.id, 'assist', { activityId: a.id, kind: 'tutor', source: 'student' })
    return { text: answerFor(s, a, req, ev), simulated: true, source: 'rules', event }
  }
}

export function createReferenceServices(kv: KeyValueStore = new MemoryStore()): Services & { auth: RefAuth; content: RefContent; db: ReferenceDb } {
  const db = new ReferenceDb(kv)
  return { mode: 'mock', db, auth: new RefAuth(db), content: new RefContent(db), progress: new RefProgress(db), evaluation: new RefEvaluation(db), tutor: new RefTutor(db) }
}
