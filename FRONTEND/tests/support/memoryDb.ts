// The in-memory test server's data: accounts, sessions and per-student data, persisted through a KeyValueStore.
// For tests only; not secure (passwords are salted SHA-256 hashes).
import type {
  ApiErrorCode,
  AuditEntryDTO,
  DraftDTO,
  EvaluationDTO,
  ProgressEventDTO,
  ProgressEventPayloads,
  ProgressEventType,
  SettingsDTO,
  StudentDTO,
} from '../../src/services/api/types'
import { DEFAULT_SETTINGS } from '../../src/services/api/types'
import { ServiceError } from '../../src/services/errors'
import { uuid, type KeyValueStore } from '../../src/services/storage'

export { MemoryStore, type KeyValueStore } from '../../src/services/storage'
export { uuid }

export type Account = StudentDTO & { passwordHash: string; salt: string; disabled?: boolean }
type Session = { token: string; studentId: string; expiresAt: string }
export type FormalSessionRow = {
  id: string; studentId: string; phase: 'pre' | 'post'; formId: string; formVersion?: string
  status: 'authorized' | 'in_progress' | 'completed' | 'void'
  authorizedAt: string; authorizedBy: string; validFrom: string; expiresAt: string; startedAt?: string; finishedAt?: string
}
export type FormalRecordRow = {
  id: string; sessionId: string; studentId: string; taskId: string; submissionNo: number; submission: unknown; evaluation: unknown
  scoreSatisfied: number; scoreApplicable: number; formVersion: string; clientRequestId?: string; provenance: unknown; receivedAt: string
}

const P = 'cforge:v2:'

export async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`)
  const buf = await globalThis.crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** The test server sends no email: every account counts as verified. */
export function toStudent(acc: Account): StudentDTO {
  const { passwordHash: _h, salt: _s, disabled: _d, ...student } = acc
  return { ...student, emailVerified: true }
}

export class MemoryDb {
  kv: KeyValueStore
  private lastTs = 0
  constructor(kv: KeyValueStore) { this.kv = kv }

  private read<T>(key: string, fallback: T): T {
    try {
      const raw = this.kv.get(P + key)
      return raw ? (JSON.parse(raw) as T) : fallback
    } catch {
      return fallback
    }
  }
  private write(key: string, v: unknown) { this.kv.set(P + key, JSON.stringify(v)) }

  fail(code: ApiErrorCode, message: string, status: number, details?: Record<string, unknown>): never { throw new ServiceError(code, message, status, details) }

  // ---- accounts and sessions
  accounts(): Account[] { return this.read<Account[]>('accounts', []) }
  saveAccounts(a: Account[]) { this.write('accounts', a) }
  session(): Session | null {
    const s = this.read<Session | null>('session', null)
    if (s && s.expiresAt < new Date().toISOString()) { this.kv.remove(P + 'session'); return null }
    return s
  }
  setSession(s: Session | null) { if (s) this.write('session', s); else this.kv.remove(P + 'session') }
  currentStudent(): StudentDTO | null {
    const s = this.session()
    if (!s) return null
    const acc = this.accounts().find((a) => a.id === s.studentId)
    if (!acc) return null
    return toStudent(acc)
  }

  requireStudent(): StudentDTO {
    this.refuseDisabled()
    const s = this.currentStudent()
    if (!s) this.fail('UNAUTHORIZED', 'Please sign in again.', 401)
    return s
  }
  /** Suggested default (contract, Admin area): a disabled account's sessions end, and its next request gets 403. */
  refuseDisabled() {
    const s = this.session()
    if (s && this.accounts().find((a) => a.id === s.studentId)?.disabled) {
      this.setSession(null)
      this.fail('ACCOUNT_DISABLED', 'This account has been disabled. Contact your instructor.', 403)
    }
  }

  // ---- admin audit log (who, what, target, when, old and new value; never a password, token or link)
  audit(): AuditEntryDTO[] { return this.read<AuditEntryDTO[]>('audit', []) }
  addAudit(e: Omit<AuditEntryDTO, 'id' | 'ts'>) { this.write('audit', [...this.audit(), { id: uuid(), ts: this.now(), ...e }]) }

  // ---- per-student data
  /** Server-assigned, strictly increasing timestamps keep the event order unambiguous. */
  now(): string {
    const t = Math.max(Date.now(), this.lastTs + 1)
    this.lastTs = t
    return new Date(t).toISOString()
  }
  events(studentId: string): ProgressEventDTO[] { return this.read<ProgressEventDTO[]>(`s:${studentId}:events`, []) }
  append<T extends ProgressEventType>(studentId: string, type: T, payload: ProgressEventPayloads[T]): ProgressEventDTO {
    const list = this.events(studentId)
    const ev = { id: uuid(), studentId, ts: this.now(), schemaVersion: 1 as const, type, payload } as ProgressEventDTO
    list.push(ev)
    this.write(`s:${studentId}:events`, list)
    return ev
  }
  drafts(studentId: string): DraftDTO[] { return this.read<DraftDTO[]>(`s:${studentId}:drafts`, []) }
  saveDraft(studentId: string, d: DraftDTO) {
    const list = this.drafts(studentId).filter((x) => x.activityId !== d.activityId)
    list.push(d)
    this.write(`s:${studentId}:drafts`, list)
  }
  settings(studentId: string): SettingsDTO {
    const s = this.read<Partial<SettingsDTO>>(`s:${studentId}:settings`, {})
    return { ...DEFAULT_SETTINGS, ...s, voice: { ...DEFAULT_SETTINGS.voice, ...s.voice } }
  }
  saveSettings(studentId: string, s: SettingsDTO) { this.write(`s:${studentId}:settings`, s) }
  evaluations(studentId: string): EvaluationDTO[] { return this.read<EvaluationDTO[]>(`s:${studentId}:evals`, []) }
  saveEvaluation(studentId: string, e: EvaluationDTO) {
    const list = this.evaluations(studentId).filter((x) => x.id !== e.id)
    list.push(e)
    this.write(`s:${studentId}:evals`, list.slice(-60))
  }
  // ---- formal assessment (kept apart from the events, like app.formal_assessment_*; a reset does not touch them)
  formalSessions(): FormalSessionRow[] { return this.read<FormalSessionRow[]>('formal:sessions', []) }
  saveFormalSessions(list: FormalSessionRow[]) { this.write('formal:sessions', list) }
  formalRecords(): FormalRecordRow[] { return this.read<FormalRecordRow[]>('formal:records', []) }
  addFormalRecord(r: FormalRecordRow) { this.write('formal:records', [...this.formalRecords(), r]) }

  /** Contract P5: earlier events are archived (kept, never shown again) and a reset record is written; earlier reset records stay. */
  resetProgress(studentId: string) {
    const events = this.events(studentId)
    const archived = events.filter((e) => e.type !== 'progress_reset')
    this.write(`s:${studentId}:archive`, [...this.read<ProgressEventDTO[]>(`s:${studentId}:archive`, []), ...archived])
    this.write(`s:${studentId}:events`, events.filter((e) => e.type === 'progress_reset'))
    this.append(studentId, 'progress_reset', { archivedEvents: archived.length })
    this.kv.remove(P + `s:${studentId}:drafts`)
    this.kv.remove(P + `s:${studentId}:evals`)
  }
}
