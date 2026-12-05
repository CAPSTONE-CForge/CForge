// In-memory stand-in for the CForge backend, for tests only (unit tests call it directly; e2e/memoryApi.ts serves it
// over HTTP to the browser). Same DTOs, same errors, same single write path for attempts as docs/API_CONTRACT.md.
import type {
  AdminSummaryDTO,
  AdminUserDetailDTO,
  AdminUserDTO,
  AdminUserPage,
  AdminUserQuery,
  AuditEntryDTO,
  AuditPage,
  CompetencyStatus,
  Role,
  StatusCounts,
  AttemptPayload,
  CatalogDTO,
  ClientEventInput,
  DraftDTO,
  EvaluationRequest,
  EvaluationResponse,
  FormalSessionDTO,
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
  Provenance,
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
} from '../../src/services/api/types'
import { THRESHOLDS } from '../../src/services/api/types'
import type { AdminService, AuthService, ContentService, EvaluationService, FeatureService, FormalService, ProgressService, Services, TutorService } from '../../src/services/interfaces'
import { NO_CAPABILITIES } from '../../src/services/api/types'
import { ServiceError } from '../../src/services/errors'
import { computeAssistance } from '../../src/services/assistance'
import { MemoryDb, MemoryStore, hashPassword, toStudent, uuid, type Account, type FormalSessionRow, type KeyValueStore } from './memoryDb'
import { hintFor, answerFor } from './tutorRules'
import { activityVisible, statusOf, buildModel, clientProvenance, hintCap, indexContent, reinforcementCheck, resolveItem, resolveSubmission, serverProvenance, verificationActivity, type EngineContent } from '../../src/adaptive'
import { LABS } from '../../src/content/labs'
import { predictionCounts, submissionHash } from '../../src/services/submissions'

type Server = typeof import('../../src/content/server')
let serverP: Promise<Server> | undefined
const server = () => (serverP ??= import('../../src/content/server'))
type Forms = typeof import('../../src/content/formal/forms')
let formsP: Promise<Forms> | undefined
const forms = () => (formsP ??= import('../../src/content/formal/forms'))

// ---- Formal Assessment Mode: same rules as FormalAssessmentService (backend) and /formal/* (grading service)
const RESTRICTIONS = ['No execution or memory visualizer', 'No Interactive Concept Playgrounds', 'No AI Virtual Instructor', 'No voice-over', 'No hints or concept references', 'No adaptive recommendations, difficulty changes or remediation', 'Compiler and runtime messages only; no corrective feedback or reference solutions']
function effective(r: FormalSessionRow, now = new Date().toISOString()): FormalSessionDTO['status'] | 'completed' | 'void' {
  const open = r.status === 'authorized' || r.status === 'in_progress'
  if (open && r.expiresAt <= now) return 'expired'
  if (r.status === 'authorized' && r.validFrom > now) return 'not_yet_open'
  return r.status
}
const currentFormal = (db: MemoryDb, studentId: string) =>
  db.formalSessions().filter((r) => r.studentId === studentId && (r.status === 'authorized' || r.status === 'in_progress')).sort((a, b) => b.authorizedAt.localeCompare(a.authorizedAt))[0]
/** FR-FAM-08: a learning, tutor or AI request is refused while a formal session is in progress. */
function guard(db: MemoryDb): StudentDTO {
  const student = db.requireStudent()
  const r = currentFormal(db, student.id)
  if (r && effective(r) === 'in_progress') db.fail('FORMAL_ASSESSMENT_ACTIVE', 'This is not available during a formal assessment. Finish the assessment first.', 403)
  return student
}

const CLIENT_EVENTS = new Set(['assist', 'diagnostic_completed', 'diagnostic_reset', 'lab_run', 'activity_opened', 'activity_left', 'lab_left'])
const SESSION_DAYS = 30

class MemoryAuth implements AuthService {
  db: MemoryDb
  constructor(db: MemoryDb) { this.db = db }
  async register(req: RegisterRequest): Promise<RegisterResult> {
    const email = req.email.trim().toLowerCase()
    const displayName = req.displayName.trim()
    if (!displayName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) this.db.fail('VALIDATION', 'Enter your name and a valid email address.', 422)
    if (req.password.length < 8) this.db.fail('VALIDATION', 'Use a password with at least 8 characters.', 422)
    const accounts = this.db.accounts()
    if (accounts.some((a) => a.email === email)) this.db.fail('CONFLICT', 'An account with this email already exists. Sign in instead.', 409)
    const salt = uuid()
    // the test server sends no email, so a new account counts as verified at once
    const student: StudentDTO = { id: uuid(), displayName, email, createdAt: new Date().toISOString(), emailVerified: true }
    accounts.push({ ...student, salt, passwordHash: await hashPassword(req.password, salt) })
    this.db.saveAccounts(accounts)
    return { status: 'verified', email, session: this.start(student) }
  }
  async login(req: LoginRequest): Promise<SessionDTO> {
    const email = req.email.trim().toLowerCase()
    const acc = this.db.accounts().find((a) => a.email === email)
    if (!acc || (await hashPassword(req.password, acc.salt)) !== acc.passwordHash) this.db.fail('UNAUTHORIZED', 'The email or password is not correct.', 401)
    if (acc.disabled) this.db.fail('ACCOUNT_DISABLED', 'This account has been disabled. Contact your instructor.', 403)
    return this.start(toStudent(acc))
  }
  private start(student: StudentDTO): SessionDTO {
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString()
    const token = uuid()
    this.db.setSession({ token, studentId: student.id, expiresAt })
    return { token, expiresAt, student }
  }
  async logout() { this.db.setSession(null) }
  async current() { this.db.refuseDisabled(); return this.db.currentStudent() }

  // accounts are always verified here, so there is nothing to send, check or change
  async resendVerification(): Promise<ResendResult> { return { status: 'ok' } }
  async verifyEmail(): Promise<VerifyResult> { return { status: 'already_verified' } }
  async getVerificationStatus() { return { verified: true } }
  async changePendingEmail(): Promise<ResendResult> { return this.db.fail('ALREADY_VERIFIED', 'This email address is already verified.', 409) }
  // the test server sends no email, so there is no reset link
  async requestPasswordReset(): Promise<ResendResult> { return this.db.fail('VALIDATION', 'Password reset needs email, which the test server does not send.', 422) }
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

class MemoryContent implements ContentService {
  db: MemoryDb
  private cache?: CatalogDTO
  constructor(db: MemoryDb) { this.db = db }
  async catalog() {
    if (!this.cache) this.cache = (await server()).buildCatalog()
    return this.cache
  }
  private index?: EngineContent
  async activity(id: string) {
    const s = await server()
    const a = s.ACT[id]
    if (!a) this.db.fail('NOT_FOUND', `Activity ${id} does not exist.`, 404)
    // like the grading service: a reserved verification activity is served only while it counts (FR-IV-02, D4)
    this.index ??= indexContent(await this.catalog())
    if (this.index.activities[id]?.reserved && !activityVisible(buildModel(this.db.events(this.db.requireStudent().id), this.index, THRESHOLDS), this.index, id)) {
      this.db.fail('FORBIDDEN', 'This activity is reserved for Independent Competency Verification.', 403, { reason: 'RESERVED_FOR_VERIFICATION', activityId: id })
    }
    return s.toActivityDTO(a)
  }
  async labs() { return LABS }
}

class MemoryProgress implements ProgressService {
  db: MemoryDb
  constructor(db: MemoryDb) { this.db = db }
  async events() { return this.db.events(this.db.requireStudent().id) }
  async append(list: ClientEventInput[]): Promise<ProgressEventDTO[]> {
    const id = guard(this.db).id
    for (const e of list) if (!CLIENT_EVENTS.has(e.type)) this.db.fail('VALIDATION', `Event type ${e.type} is written by the server.`, 422)
    // like the backend: a visit record may carry visualizer and playback counts (FR-VIS-08, FR-VO-08), nothing else
    const counts = (v: unknown, keys: string[]) => v === undefined || (typeof v === 'object' && v !== null && Object.keys(v).length === keys.length && keys.every((k) => Number.isInteger((v as Record<string, unknown>)[k]) && ((v as Record<string, number>)[k] >= 0) && (v as Record<string, number>)[k] <= 100000))
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const visitOk = (p: Record<string, unknown>, allowed: string[]) => !Object.keys(p).some((k) => !allowed.includes(k))
      && (p.visitId === undefined || (typeof p.visitId === 'string' && UUID.test(p.visitId))) && (p.recovered === undefined || typeof p.recovered === 'boolean')
      && counts(p.viewer, ['runs', 'stepsViewed', 'stepsTotal', 'maxStep']) && counts(p.playback, ['play', 'pause', 'replay', 'narratedSteps', 'speechErrors'])
    for (const e of list) {
      const p = e.payload as Record<string, unknown>
      if (e.type === 'activity_left' && !visitOk(p, ['activityId', 'activeMs', 'visitId', 'recovered', 'viewer', 'playback'])) this.db.fail('VALIDATION', 'Invalid activity record.', 422)
      if (e.type === 'activity_opened' && !visitOk(p, ['activityId', 'visitId'])) this.db.fail('VALIDATION', 'Invalid activity record.', 422)
      if (e.type === 'lab_left' && (!['functions', 'pointers', 'params'].includes(p.module as string) || !visitOk(p, ['module', 'experimentId', 'activeMs', 'visitId', 'recovered', 'viewer', 'playback']))) this.db.fail('VALIDATION', 'Invalid activity record.', 422)
    }
    // like the backend: a lab run names its laboratory and may carry a short prediction (FR-PG-04), nothing else
    for (const e of list) if (e.type === 'lab_run') {
      const p = e.payload as Record<string, unknown>
      if (Object.keys(p).some((k) => !['module', 'experimentId', 'prediction'].includes(k)) || (p.prediction !== undefined && (typeof p.prediction !== 'string' || p.prediction.length > 300))) this.db.fail('VALIDATION', 'Invalid lab.', 422)
    }
    // like the backend (D29): one visit record per visit id; a second copy (sent again after a reload) is skipped
    const stored = new Set(this.db.events(id).flatMap((e) => ((e.type === 'activity_left' || e.type === 'lab_left') && e.payload.visitId ? [`${e.type}:${e.payload.visitId}`] : [])))
    const fresh = list.filter((e) => {
      const v = (e.payload as { visitId?: string }).visitId
      if ((e.type !== 'activity_left' && e.type !== 'lab_left') || !v) return true
      const k = `${e.type}:${v}`
      if (stored.has(k)) return false
      stored.add(k)
      return true
    })
    // like the backend: a client-reported event is labelled as such, with the versions in use
    return fresh.map((e) => this.db.append(id, e.type, { ...e.payload, provenance: clientProvenance('test') } as never))
  }
  async drafts() { return this.db.drafts(this.db.requireStudent().id) }
  async saveDraft(activityId: string, code: string, updatedAt = new Date().toISOString()): Promise<DraftDTO> {
    const id = guard(this.db).id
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
  async reset() { this.db.resetProgress(guard(this.db).id) }
}

const SUBMISSION_FOR: Record<string, string> = { code: 'code', fix: 'code', trace: 'trace', build: 'build', memory: 'memory' }

class MemoryEvaluation implements EvaluationService {
  db: MemoryDb
  private index?: EngineContent
  constructor(db: MemoryDb) { this.db = db }
  async evaluate(req: EvaluationRequest): Promise<EvaluationResponse> {
    const student = guard(this.db)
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
    // Like the grading service: the context and the remediation come from the student's own log (the client's are not
    // trusted), and a locked activity is refused (API_CONTRACT §2 E1).
    this.index ??= indexContent(s.buildCatalog())
    const access = resolveSubmission(buildModel(events, this.index, THRESHOLDS), this.index, a.id)
    if (!access.ok) this.db.fail(access.code as never, access.message, access.status, access.details)
    const submissionNo = events.filter((e) => e.type === 'attempt' && e.payload.activityId === a.id).length + 1
    // identical resubmissions are counted once: point at the first identical attempt on this activity
    const hash = submissionHash(req.submission)
    const same = events.find((e) => e.type === 'attempt' && e.payload.activityId === a.id && e.payload.submissionHash === hash)
    const evaluation = s.grade({ activity: a, submission: req.submission, context: access.context, submissionNo, id: uuid(), now: new Date().toISOString() })
    const payload: AttemptPayload & { provenance?: Provenance } = {
      evaluationId: evaluation.id,
      activityId: a.id,
      objective: a.so,
      difficulty: a.diff,
      kind: a.kind,
      context: access.context,
      ...(access.remediationId ? { remediationId: access.remediationId } : {}),
      ...(req.context && req.context !== access.context ? { clientContext: req.context } : {}),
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
      ...(predictionCounts(evaluation) ? { predictions: predictionCounts(evaluation) } : {}),
      ...(evaluation.timedOut ? { timedOut: true } : {}),
      ...(req.submission.kind === 'code' ? { code: req.submission.code } : {}),
      assistance: computeAssistance(events, a.id, a.kind),
      ...(req.clientRequestId ? { clientRequestId: req.clientRequestId } : {}),
      ...(req.clientSubmittedAt ? { clientSubmittedAt: req.clientSubmittedAt } : {}),
      ...(typeof req.activeMs === 'number' && req.activeMs >= 0 ? { responseMs: Math.min(Math.round(req.activeMs), 864e5) } : {}),
      submissionHash: hash,
      ...(same ? { duplicateOf: same.id } : {}),
      provenance: serverProvenance('test', [...(req.clientSubmittedAt ? ['clientSubmittedAt'] : []), ...(typeof req.activeMs === 'number' && req.activeMs >= 0 ? ['responseMs'] : [])]),
    }
    const event = this.db.append(student.id, 'attempt', payload)
    this.db.saveEvaluation(student.id, evaluation)
    return { evaluation, event }
  }
  async evaluateItem(req: ItemEvaluationRequest): Promise<ItemEvaluationResponse> {
    const student = guard(this.db)
    const s = await server()
    const item = s.ITEM[req.itemId]
    if (!item) this.db.fail('NOT_FOUND', `Item ${req.itemId} does not exist.`, 404)
    if (req.response.kind !== 'skip' && req.response.kind !== item.type) this.db.fail('VALIDATION', `Item ${item.id} expects a ${item.type} response.`, 422)
    // quick check or skill check is decided from the log; one answer per item and run (same rules as the grading service)
    this.index ??= indexContent(s.buildCatalog())
    const events = this.db.events(student.id)
    const kind = resolveItem(buildModel(events, this.index, THRESHOLDS), this.index, events, item.id, req.response)
    if (!kind.ok) this.db.fail(kind.code as never, kind.message, kind.status, kind.details)
    const g = s.gradeItem(item, req.response)
    const event = kind.type === 'quickcheck_response'
      ? this.db.append(student.id, 'quickcheck_response', { remediationId: kind.remediationId, itemId: item.id, subSkill: item.subSkills[0], correct: g.correct, response: g.response, provenance: serverProvenance('test') })
      : this.db.append(student.id, 'diagnostic_response', { run: kind.run, itemId: item.id, objective: item.so, subSkills: item.subSkills, correct: g.correct, skipped: g.skipped, response: g.response, provenance: serverProvenance('test') })
    return { correct: g.correct, skipped: g.skipped, feedback: g.feedback, output: g.output, event }
  }
}

class MemoryTutor implements TutorService {
  db: MemoryDb
  private index?: EngineContent
  constructor(db: MemoryDb) { this.db = db }
  /** What the engine allows on this activity now (contract T1/T2: hint cap, no help during verification). */
  private async allowed(studentId: string, activityId: string) {
    this.index ??= indexContent((await server()).buildCatalog())
    const m = buildModel(this.db.events(studentId), this.index, THRESHOLDS)
    return { cap: hintCap(m, this.index, activityId), verifying: verificationActivity(m, this.index, activityId) || reinforcementCheck(m, this.index, activityId) }
  }
  async hint(req: HintRequest): Promise<HintResponse> {
    const student = guard(this.db)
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
    const student = guard(this.db)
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

class MemoryFormal implements FormalService {
  db: MemoryDb
  constructor(db: MemoryDb) { this.db = db }
  /** Test helper standing in for the researchers' app.authorize_formal_session (there is no researcher UI). The test
   *  server is a test environment, so the technical fixture forms are usable here. */
  authorize(studentId: string, o: { phase?: 'pre' | 'post'; formId?: string; validFrom?: string; expiresAt?: string } = {}) {
    const list = this.db.formalSessions()
    const phase = o.phase ?? 'pre'
    if (list.some((r) => r.studentId === studentId && r.phase === phase && r.status !== 'void')) this.db.fail('CONFLICT', 'This student already has a session for this phase.', 409)
    const now = Date.now()
    const row: FormalSessionRow = {
      id: uuid(), studentId, phase, formId: o.formId ?? 'FIXTURE-A', status: 'authorized', authorizedAt: this.db.now(), authorizedBy: 'test',
      validFrom: o.validFrom ?? new Date(now - 60_000).toISOString(), expiresAt: o.expiresAt ?? new Date(now + 3_600_000).toISOString(),
    }
    this.db.saveFormalSessions([...list, row])
    return row
  }
  private dto(r: FormalSessionRow | undefined): FormalSessionResponse {
    if (!r) return { provisioned: true, session: null }
    return { provisioned: true, session: { id: r.id, phase: r.phase, formId: r.formId, status: effective(r) as FormalSessionDTO['status'], validFrom: r.validFrom, expiresAt: r.expiresAt, ...(r.startedAt ? { startedAt: r.startedAt } : {}), restrictions: RESTRICTIONS } }
  }
  private open(expected: 'authorized' | 'in_progress') {
    const student = this.db.requireStudent()
    const r = currentFormal(this.db, student.id)
    if (!r) return this.db.fail('NO_FORMAL_SESSION', 'No formal assessment session is open for you.', 404)
    const st = effective(r)
    if (st !== expected) this.db.fail(`FORMAL_SESSION_${st.toUpperCase()}` as never, st === 'expired' ? 'This formal assessment session has ended.' : st === 'not_yet_open' ? 'This formal assessment session has not opened yet.' : 'The formal assessment session is not in the required state.', 409)
    return { student, r }
  }
  private async form(formId: string) {
    const f = await forms()
    const form = f.findForm(formId) ?? this.db.fail('NOT_FOUND', 'Unknown formal assessment form.', 404)
    const usable = f.formUsable(form, true)
    if (!usable.ok) this.db.fail(usable.code as never, usable.message, 409)
    return { f, form }
  }
  async session() { return this.dto(currentFormal(this.db, this.db.requireStudent().id)) }
  async start() {
    const { r } = this.open('authorized')
    const { form } = await this.form(r.formId)
    this.db.saveFormalSessions(this.db.formalSessions().map((x) => (x.id === r.id ? { ...x, status: 'in_progress' as const, startedAt: this.db.now(), formVersion: form.version } : x)))
    return this.session()
  }
  async tasks(): Promise<FormalTasksDTO> {
    const { r } = this.open('in_progress')
    const { f, form } = await this.form(r.formId)
    return { form: { id: form.id, title: form.title, version: form.version, status: form.status, showTestResults: !!form.showTestResults }, tasks: form.tasks.map(f.publicTask) }
  }
  async submit(req: FormalSubmitRequest): Promise<FormalSubmitResult> {
    const { student, r } = this.open('in_progress')
    const records = this.db.formalRecords().filter((x) => x.sessionId === r.id)
    const repeat = req.clientRequestId ? records.find((x) => x.clientRequestId === req.clientRequestId) : undefined
    if (repeat) return { taskId: repeat.taskId, submissionNo: repeat.submissionNo, recorded: true, replay: true }
    const { f, form } = await this.form(r.formId)
    const t = form.tasks.find((x) => x.id === req.taskId) ?? this.db.fail('NOT_FOUND', 'This task is not on the assigned form.', 404)
    if (SUBMISSION_FOR[t.activity.kind] !== req.submission?.kind) this.db.fail('VALIDATION', 'Invalid submission kind.', 422)
    const submissionNo = records.filter((x) => x.taskId === t.id).length + 1
    const evaluation = (await server()).grade({ activity: t.activity, submission: req.submission, context: 'verification', submissionNo, id: uuid(), now: new Date().toISOString() })
    const sc = f.score(evaluation, t.activity)
    this.db.addFormalRecord({
      id: uuid(), sessionId: r.id, studentId: student.id, taskId: t.id, submissionNo, submission: req.submission, evaluation,
      scoreSatisfied: sc.satisfied, scoreApplicable: sc.applicable, formVersion: form.version,
      ...(req.clientRequestId ? { clientRequestId: req.clientRequestId } : {}), provenance: serverProvenance('test'), receivedAt: this.db.now(),
    })
    return { ...f.studentView(evaluation, form), taskId: t.id, submissionNo, recorded: true }
  }
  async finish() {
    const { r } = this.open('in_progress')
    this.db.saveFormalSessions(this.db.formalSessions().map((x) => (x.id === r.id ? { ...x, status: 'completed' as const, finishedAt: this.db.now() } : x)))
  }
}

/** The test server offers no AI, server voice or server visualization: the app uses its fallbacks. */
class MemoryFeatures implements FeatureService {
  async capabilities() { return NO_CAPABILITIES }
  async speak(): Promise<Blob> { throw new ServiceError('NOT_FOUND', 'Server voice is not offered.', 404) }
  async visualize(): Promise<never> { throw new ServiceError('NOT_FOUND', 'Server visualization is not offered.', 404) }
}

// ---- admin area: the same rules the contract asks of the server (role checked on every call, audit log, self and
// last-admin rules). Statuses are computed here, server side, from each student's events (the suggested default).
const STATUSES: CompetencyStatus[] = ['not_assessed', 'needs_development', 'developing', 'applying', 'demonstrated', 'needs_reinforcement']
const WEEK_MS = 7 * 864e5
class MemoryAdmin implements AdminService {
  db: MemoryDb
  content: MemoryContent
  constructor(db: MemoryDb, content: MemoryContent) { this.db = db; this.content = content }
  private me(): Account {
    const id = this.db.requireStudent().id
    const acc = this.db.accounts().find((a) => a.id === id)!
    if (acc.role !== 'admin') this.db.fail('FORBIDDEN', 'This is for CForge admins only.', 403)
    return acc
  }
  private target(id: string): Account {
    const acc = this.db.accounts().find((a) => a.id === id)
    if (!acc) this.db.fail('NOT_FOUND', 'There is no user with this id.', 404)
    return acc
  }
  private save(acc: Account) { this.db.saveAccounts(this.db.accounts().map((a) => (a.id === acc.id ? acc : a))) }
  private admins() { return this.db.accounts().filter((a) => a.role === 'admin' && !a.disabled).length }
  private log(actor: Account, action: AuditEntryDTO['action'], t: Account, before?: AuditEntryDTO['before'], after?: AuditEntryDTO['after']) {
    this.db.addAudit({ actor: { id: actor.id, displayName: actor.displayName }, action, target: { type: 'user', id: t.id, label: t.displayName }, ...(before ? { before } : {}), ...(after ? { after } : {}) })
  }
  private async model(id: string) {
    const index = indexContent(await this.content.catalog())
    return { index, model: buildModel(this.db.events(id), index, THRESHOLDS) }
  }
  private async row(acc: Account): Promise<AdminUserDTO> {
    const { index, model } = await this.model(acc.id)
    const statusSummary = Object.fromEntries(STATUSES.map((st) => [st, 0])) as StatusCounts
    for (const so of index.sequence) statusSummary[statusOf(model, so)]++
    const events = this.db.events(acc.id)
    return { id: acc.id, displayName: acc.displayName, email: acc.email, role: acc.role ?? 'student', emailVerified: true, disabled: !!acc.disabled, createdAt: acc.createdAt, lastActiveAt: events.at(-1)?.ts ?? null, statusSummary }
  }
  async summary(): Promise<AdminSummaryDTO> {
    this.me()
    const students = this.db.accounts().filter((a) => a.role !== 'admin')
    const since = new Date(Date.now() - WEEK_MS).toISOString()
    const statusMix = Object.fromEntries(STATUSES.map((st) => [st, 0])) as StatusCounts
    const weak = new Map<string, number>()
    const act = new Map<string, { submissions: number; passed: number }>()
    let active = 0
    let attemptedThisWeek = 0
    for (const acc of students) {
      const { index, model } = await this.model(acc.id)
      for (const so of index.sequence) statusMix[statusOf(model, so)]++
      if (this.db.events(acc.id).some((e) => e.ts >= since)) active++
      attemptedThisWeek += new Set(model.attempts.filter((a) => a.ts >= since).map((a) => a.activityId)).size
      for (const sk of new Set(model.attempts.filter((a) => !a.passed && a.diagnosis.subSkill).map((a) => a.diagnosis.subSkill!))) weak.set(sk, (weak.get(sk) ?? 0) + 1)
      for (const a of model.attempts) {
        if (a.duplicate) continue
        const r = act.get(a.activityId) ?? { submissions: 0, passed: 0 }
        r.submissions++
        if (a.passed) r.passed++
        act.set(a.activityId, r)
      }
    }
    return {
      students: students.length,
      activeLast7Days: active,
      verified: students.length, // the test server sends no email: every account is verified
      unverified: 0,
      attemptedThisWeek,
      statusMix,
      weakSubSkills: [...weak.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([subSkill, n]) => ({ subSkill, students: n })),
      lowestSuccess: [...act.entries()].sort((a, b) => a[1].passed / a[1].submissions - b[1].passed / b[1].submissions).slice(0, 5).map(([activityId, r]) => ({ activityId, ...r })),
      computedAt: new Date().toISOString(),
    }
  }
  async users(q: AdminUserQuery): Promise<AdminUserPage> {
    this.me()
    const text = (q.q ?? '').trim().toLowerCase()
    const pageSize = Math.min(Math.max(q.pageSize ?? 20, 1), 100)
    const page = Math.max(q.page ?? 1, 1)
    const list = this.db.accounts()
      .filter((a) => !text || a.displayName.toLowerCase().includes(text) || a.email.includes(text))
      .filter((a) => q.role === undefined || (a.role ?? 'student') === q.role)
      .filter(() => q.verified === undefined || q.verified) // every test account is verified
      .filter((a) => q.disabled === undefined || !!a.disabled === q.disabled)
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
    const items = await Promise.all(list.slice((page - 1) * pageSize, page * pageSize).map((a) => this.row(a)))
    return { items, total: list.length, page, pageSize }
  }
  async user(id: string): Promise<AdminUserDetailDTO> {
    this.me()
    const acc = this.target(id)
    const { index, model } = await this.model(id)
    const events = this.db.events(id)
    return {
      ...(await this.row(acc)),
      objectives: index.sequence.map((objective) => ({ objective, status: statusOf(model, objective) })),
      recentAttempts: [...model.attempts].reverse().slice(0, 20).map((a) => ({ activityId: a.activityId, ts: a.ts, passed: a.passed, independent: a.independent, hintsUsed: a.assistance.hintMax })),
      hintsUsed: events.filter((e) => e.type === 'assist' && e.payload.kind === 'hint').length,
      admins: this.admins(),
      hardDeleteAvailable: true,
    }
  }
  async resendVerification(): Promise<ResendResult> {
    this.me()
    return this.db.fail('ALREADY_VERIFIED', 'This email address is already verified.', 409) // the test server sends no email
  }
  async sendPasswordReset(id: string): Promise<ResendResult> {
    const me = this.me()
    this.log(me, 'password_reset_sent', this.target(id)) // the test server sends no email; the link is never logged
    return { status: 'ok' }
  }
  async setDisabled(id: string, disabled: boolean) {
    const me = this.me()
    const t = this.target(id)
    if (disabled && t.id === me.id) this.db.fail('SELF_ACTION', 'You can\'t disable your own account.', 409)
    if (disabled && t.role === 'admin' && !t.disabled && this.admins() <= 1) this.db.fail('LAST_ADMIN', 'CForge needs at least one admin.', 409)
    if (!!t.disabled !== disabled) {
      this.log(me, disabled ? 'account_disabled' : 'account_enabled', t, { disabled: !!t.disabled }, { disabled })
      t.disabled = disabled
      this.save(t)
    }
    return this.row(t)
  }
  async setRole(id: string, role: Role) {
    const me = this.me()
    const t = this.target(id)
    if (role !== 'admin' && role !== 'student') this.db.fail('VALIDATION', 'The role is student or admin.', 422)
    if (role !== 'admin' && t.id === me.id) this.db.fail('SELF_ACTION', 'You can\'t remove your own admin role.', 409)
    if (role !== 'admin' && t.role === 'admin' && !t.disabled && this.admins() <= 1) this.db.fail('LAST_ADMIN', 'CForge needs at least one admin.', 409)
    const before = t.role ?? 'student'
    if (before !== role) {
      this.log(me, 'role_changed', t, { role: before }, { role })
      t.role = role
      this.save(t)
    }
    return this.row(t)
  }
  async deleteUser(id: string, confirmEmail: string) {
    const me = this.me()
    const t = this.target(id)
    if (t.id === me.id) this.db.fail('SELF_ACTION', 'You can\'t delete your own account.', 409)
    if (t.role === 'admin' && !t.disabled && this.admins() <= 1) this.db.fail('LAST_ADMIN', 'CForge needs at least one admin.', 409)
    if (confirmEmail.trim().toLowerCase() !== t.email) this.db.fail('VALIDATION', 'Type the user\'s email address to confirm.', 422)
    this.log(me, 'account_deleted', t)
    this.db.saveAccounts(this.db.accounts().filter((a) => a.id !== id))
  }
  async audit(q: { targetId?: string; page?: number; pageSize?: number }): Promise<AuditPage> {
    this.me()
    const pageSize = Math.min(Math.max(q.pageSize ?? 20, 1), 100)
    const page = Math.max(q.page ?? 1, 1)
    const list = this.db.audit().filter((e) => !q.targetId || e.target.id === q.targetId).reverse()
    return { items: list.slice((page - 1) * pageSize, page * pageSize), total: list.length, page, pageSize }
  }
}

export function createMemoryServices(kv: KeyValueStore = new MemoryStore()): Services & { auth: MemoryAuth; content: MemoryContent; db: MemoryDb; formal: MemoryFormal; admin: MemoryAdmin } {
  const db = new MemoryDb(kv)
  const content = new MemoryContent(db)
  return { db, admin: new MemoryAdmin(db, content), auth: new MemoryAuth(db), content, progress: new MemoryProgress(db), evaluation: new MemoryEvaluation(db), tutor: new MemoryTutor(db), features: new MemoryFeatures(), formal: new MemoryFormal(db) }
}
