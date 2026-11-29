// Mock implementations of every service. They behave like the real API (same DTOs, same errors, same
// single write path for attempts) but store everything in this browser.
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
  SessionDTO,
  VerifyResult,
  SettingsDTO,
  StudentDTO,
  TutorAnswerDTO,
  TutorAskRequest,
} from '../api/types'
import type { AuthService, ContentService, EvaluationService, ProgressService, Services, TutorService } from '../interfaces'
import { computeAssistance } from '../assistance'
import { MockDb, browserStore, hashPassword, toStudent, uuid, type KeyValueStore } from './db'
import { hintFor, answerFor } from './tutorRules'
import { activityAccess, buildModel, indexContent, type EngineContent } from '../../adaptive'
import { LABS } from '../../content/labs'

type Server = typeof import('../../content/server')
let serverP: Promise<Server> | undefined
const server = () => (serverP ??= import('../../content/server'))

const CLIENT_EVENTS = new Set(['assist', 'diagnostic_completed', 'diagnostic_reset', 'lab_run'])
const SESSION_DAYS = 30
// demo-mode verification rules (the backend sets its own)
export const VERIFY = { tokenHours: 24, cooldownSec: 60, perHour: 5 }

class MockAuth implements AuthService {
  db: MockDb
  constructor(db: MockDb) { this.db = db }
  async register(req: RegisterRequest): Promise<RegisterResult> {
    const email = req.email.trim().toLowerCase()
    const displayName = req.displayName.trim()
    if (!displayName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) this.db.fail('VALIDATION', 'Enter your name and a valid email address.', 422)
    if (req.password.length < 8) this.db.fail('VALIDATION', 'Use a password with at least 8 characters.', 422)
    const accounts = this.db.accounts()
    if (accounts.some((a) => a.email === email)) this.db.fail('CONFLICT', 'An account with this email already exists. Sign in instead.', 409)
    const salt = uuid()
    // demo scenarios start verified; a real sign-up waits for the link
    const student: StudentDTO = { id: uuid(), displayName, email, createdAt: new Date().toISOString(), demo: req.demo ?? null, emailVerified: !!req.demo }
    accounts.push({ ...student, salt, passwordHash: await hashPassword(req.password, salt) })
    this.db.saveAccounts(accounts)
    const session = this.start(student)
    if (student.emailVerified) return { status: 'verified', email, session }
    this.send(student.id, email)
    return { status: 'pending_verification', email, session }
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

  /** The cooldown or the hourly limit, if one applies now. A new address skips the cooldown but still counts toward the hour. */
  private limited(studentId: string, newAddress = false): ResendResult | null {
    const now = Date.now()
    const sent = (this.db.sendLog()[studentId] ?? []).filter((t) => now - t < 3600_000)
    const last = sent.at(-1)
    if (!newAddress && last !== undefined && now - last < VERIFY.cooldownSec * 1000) return { status: 'rate_limited', retryAfterSec: Math.ceil((last + VERIFY.cooldownSec * 1000 - now) / 1000) }
    if (sent.length >= VERIFY.perHour) return { status: 'rate_limited', retryAfterSec: Math.ceil((sent[0] + 3600_000 - now) / 1000) }
    return null
  }
  /** Issues a new link (older unused links stop working) unless a limit applies. */
  private send(studentId: string, email: string, newAddress = false): ResendResult {
    const stop = this.limited(studentId, newAddress)
    if (stop) return stop
    const now = Date.now()
    const log = this.db.sendLog()
    const sent = (log[studentId] ?? []).filter((t) => now - t < 3600_000)
    const keep = this.db.verifications().filter((v) => v.studentId !== studentId || v.used)
    keep.push({ token: uuid().replace(/-/g, ''), studentId, email, expiresAt: now + VERIFY.tokenHours * 3600_000 })
    this.db.saveVerifications(keep)
    this.db.saveSendLog({ ...log, [studentId]: [...sent, now] })
    return { status: 'ok' }
  }
  private account(id: string) { return this.db.accounts().find((a) => a.id === id) }

  async resendVerification(_email: string): Promise<ResendResult> {
    const s = this.db.requireStudent()
    if (s.emailVerified) return { status: 'ok' }
    return this.send(s.id, s.email)
  }
  async verifyEmail(token: string): Promise<VerifyResult> {
    const all = this.db.verifications()
    const v = all.find((x) => x.token === token.trim())
    if (!v) return { status: 'invalid' }
    const acc = this.account(v.studentId)
    if (!acc) return { status: 'invalid' }
    if (v.used || acc.emailVerified !== false) return { status: 'already_verified' }
    if (v.email !== acc.email) return { status: 'invalid' } // the student changed the email after this link was sent
    if (Date.now() > v.expiresAt) return { status: 'expired' }
    this.db.saveAccounts(this.db.accounts().map((a) => (a.id === acc.id ? { ...a, emailVerified: true } : a)))
    this.db.saveVerifications(all.map((x) => (x.token === v.token ? { ...x, used: true } : x)))
    return { status: 'verified' }
  }
  async getVerificationStatus() { return { verified: !!this.db.requireStudent().emailVerified } }
  async changePendingEmail(newEmail: string): Promise<ResendResult> {
    const s = this.db.requireStudent()
    if (s.emailVerified) this.db.fail('ALREADY_VERIFIED', 'This email address is already verified.', 409)
    const email = newEmail.trim().toLowerCase()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) this.db.fail('VALIDATION', 'Enter a valid email address, for example name@example.com.', 422)
    if (email === s.email) return this.send(s.id, email)
    if (this.db.accounts().some((a) => a.email === email)) this.db.fail('EMAIL_IN_USE', 'This email already belongs to another account. Use a different one, or sign in to that account.', 409)
    // refuse before changing anything, so the student never ends up with no working link
    const stop = this.limited(s.id, true)
    if (stop) return stop
    this.db.saveAccounts(this.db.accounts().map((a) => (a.id === s.id ? { ...a, email } : a)))
    return this.send(s.id, email, true)
  }
  /** Demo mode only: the message that would have been emailed. The API service has no such method. */
  mockInbox(): { email: string; token: string } | null {
    const s = this.db.currentStudent()
    if (!s || s.emailVerified) return null
    const v = this.db.verifications().filter((x) => x.studentId === s.id && !x.used).at(-1)
    return v ? { email: v.email, token: v.token } : null
  }
}

class MockContent implements ContentService {
  db: MockDb
  private cache?: CatalogDTO
  constructor(db: MockDb) { this.db = db }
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

class MockProgress implements ProgressService {
  db: MockDb
  constructor(db: MockDb) { this.db = db }
  async events() { return this.db.events(this.db.requireStudent().id) }
  async append(list: ClientEventInput[]): Promise<ProgressEventDTO[]> {
    const id = this.db.requireStudent().id
    for (const e of list) if (!CLIENT_EVENTS.has(e.type)) this.db.fail('VALIDATION', `Event type ${e.type} is written by the server.`, 422)
    return list.map((e) => this.db.append(id, e.type, e.payload as never))
  }
  async drafts() { return this.db.drafts(this.db.requireStudent().id) }
  async saveDraft(activityId: string, code: string): Promise<DraftDTO> {
    const d = { activityId, code, updatedAt: new Date().toISOString() }
    this.db.saveDraft(this.db.requireStudent().id, d)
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

class MockEvaluation implements EvaluationService {
  db: MockDb
  private index?: EngineContent
  constructor(db: MockDb) { this.db = db }
  async evaluate(req: EvaluationRequest): Promise<EvaluationResponse> {
    const student = this.db.requireStudent()
    const s = await server()
    const a = s.ACT[req.activityId]
    if (!a) this.db.fail('NOT_FOUND', `Activity ${req.activityId} does not exist.`, 404)
    if (SUBMISSION_FOR[a.kind] !== req.submission.kind) this.db.fail('VALIDATION', `A ${a.kind} activity expects a ${SUBMISSION_FOR[a.kind]} submission.`, 422)
    const events = this.db.events(student.id)
    // Backend requirement (API_CONTRACT §2 E1): refuse grading for an activity that is locked for this student.
    this.index ??= indexContent(s.buildCatalog())
    const access = activityAccess(buildModel(events, this.index, this.db.settings(student.id).thresholds), this.index, a.id)
    if (!access.allowed || access.readOnly) this.db.fail('FORBIDDEN', access.reason || 'This activity is locked for you right now.', 403, { reason: 'ACTIVITY_LOCKED', activityId: a.id })
    const submissionNo = events.filter((e) => e.type === 'attempt' && e.payload.activityId === a.id).length + 1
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

class MockTutor implements TutorService {
  db: MockDb
  constructor(db: MockDb) { this.db = db }
  async hint(req: HintRequest): Promise<HintResponse> {
    const student = this.db.requireStudent()
    const s = await server()
    const a = s.ACT[req.activityId]
    if (!a) this.db.fail('NOT_FOUND', `Activity ${req.activityId} does not exist.`, 404)
    const max = a.diff === 'easy' ? 3 : a.diff === 'medium' ? 2 : 0
    if (req.level > max) this.db.fail('FORBIDDEN', a.diff === 'hard' ? 'Hints are switched off for Hard activities so the result shows independent skill.' : `Hint level ${req.level} is not available at ${a.diff} level.`, 403)
    const ev = req.evaluationId ? this.db.evaluations(student.id).find((e) => e.id === req.evaluationId) : undefined
    const hint = hintFor(s, a, req.level, ev, req.line)
    const event = this.db.append(student.id, 'assist', { activityId: a.id, kind: 'hint', level: req.level, source: 'student' })
    return { hint, event }
  }
  async ask(req: TutorAskRequest): Promise<TutorAnswerDTO> {
    const student = this.db.requireStudent()
    const s = await server()
    const a = s.ACT[req.activityId]
    if (!a) this.db.fail('NOT_FOUND', `Activity ${req.activityId} does not exist.`, 404)
    if (a.diff === 'hard') this.db.fail('FORBIDDEN', 'Tutor questions are switched off while you work on a Hard activity.', 403)
    const ev = req.evaluationId ? this.db.evaluations(student.id).find((e) => e.id === req.evaluationId) : undefined
    return { text: answerFor(s, a, req, ev), simulated: true }
  }
}

export function createMockServices(kv: KeyValueStore = browserStore()): Services & { auth: MockAuth; content: MockContent; db: MockDb } {
  const db = new MockDb(kv)
  return { mode: 'mock', db, auth: new MockAuth(db), content: new MockContent(db), progress: new MockProgress(db), evaluation: new MockEvaluation(db), tutor: new MockTutor(db) }
}
