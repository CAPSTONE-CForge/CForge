// The mock "server": accounts, sessions and per-student data, persisted through a KeyValueStore.
// Only services/mock touches storage. Not secure — passwords are salted SHA-256 hashes in the browser.
import type {
  ApiErrorCode,
  DraftDTO,
  EvaluationDTO,
  ProgressEventDTO,
  ProgressEventPayloads,
  ProgressEventType,
  SettingsDTO,
  StudentDTO,
} from '../api/types'
import { DEFAULT_SETTINGS, DEFAULT_THRESHOLDS } from '../api/types'
import { ServiceError } from '../errors'

export interface KeyValueStore {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

export class MemoryStore implements KeyValueStore {
  private m = new Map<string, string>()
  get(k: string) { return this.m.get(k) ?? null }
  set(k: string, v: string) { this.m.set(k, v) }
  remove(k: string) { this.m.delete(k) }
}

/** localStorage when available, otherwise memory (private mode, tests). */
export function browserStore(): KeyValueStore {
  try {
    const ls = globalThis.localStorage
    const probe = '__cforge_probe__'
    ls.setItem(probe, '1')
    ls.removeItem(probe)
    return { get: (k) => ls.getItem(k), set: (k, v) => ls.setItem(k, v), remove: (k) => ls.removeItem(k) }
  } catch {
    return new MemoryStore()
  }
}

type Account = StudentDTO & { passwordHash: string; salt: string }
type Session = { token: string; studentId: string; expiresAt: string }
export type Verification = { token: string; studentId: string; email: string; expiresAt: number; used?: boolean }

const P = 'cforge:v2:'
export const uuid = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`)
  const buf = await globalThis.crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Older local accounts have no emailVerified flag: in demo mode they count as verified, so nobody is locked out. */
export function toStudent(acc: Account): StudentDTO {
  const { passwordHash: _h, salt: _s, ...student } = acc
  return { ...student, emailVerified: acc.emailVerified !== false }
}

export class MockDb {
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
  // ---- email verification (tokens and the send log live in this browser's storage)
  verifications(): Verification[] { return this.read<Verification[]>('verifications', []) }
  saveVerifications(v: Verification[]) { this.write('verifications', v) }
  sendLog(): Record<string, number[]> { return this.read<Record<string, number[]>>('verification-sends', {}) }
  saveSendLog(l: Record<string, number[]>) { this.write('verification-sends', l) }

  requireStudent(): StudentDTO {
    const s = this.currentStudent()
    if (!s) this.fail('UNAUTHORIZED', 'Please sign in again.', 401)
    return s
  }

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
    return { ...DEFAULT_SETTINGS, ...s, voice: { ...DEFAULT_SETTINGS.voice, ...s.voice }, thresholds: { ...DEFAULT_THRESHOLDS, ...s.thresholds } }
  }
  saveSettings(studentId: string, s: SettingsDTO) { this.write(`s:${studentId}:settings`, s) }
  evaluations(studentId: string): EvaluationDTO[] { return this.read<EvaluationDTO[]>(`s:${studentId}:evals`, []) }
  saveEvaluation(studentId: string, e: EvaluationDTO) {
    const list = this.evaluations(studentId).filter((x) => x.id !== e.id)
    list.push(e)
    this.write(`s:${studentId}:evals`, list.slice(-60))
  }
  resetProgress(studentId: string) {
    this.kv.remove(P + `s:${studentId}:events`)
    this.kv.remove(P + `s:${studentId}:drafts`)
    this.kv.remove(P + `s:${studentId}:evals`)
  }
}
