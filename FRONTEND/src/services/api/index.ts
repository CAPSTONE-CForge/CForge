// HTTP implementations of the services. Endpoints and DTOs: docs/API_CONTRACT.md.
import type {
  ActivityDTO,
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
  RegisterResult,
  ResendResult,
  ResetResult,
  VerifyResult,
  SessionDTO,
  SettingsDTO,
  StudentDTO,
  TutorAnswerDTO,
  TutorAskRequest,
  CapabilitiesDTO,
  SpeakRequest,
  VisualizeRequest,
  VisualizeResponse,
  AdminSummaryDTO,
  AdminUserDetailDTO,
  AdminUserDTO,
  AdminUserPage,
  AdminUserQuery,
  AuditPage,
  Role,
} from './types'
import { THRESHOLDS } from './types'
import type { AdminService, AuthService, ContentService, EvaluationService, FeatureService, FormalService, ProgressService, Services, TutorService } from '../interfaces'
import { ApiClient, type TokenStore } from './client'
import { isServiceError } from '../errors'
import { LABS } from '../../content/labs'

class ApiAuth implements AuthService {
  c: ApiClient
  constructor(c: ApiClient) { this.c = c }
  async register(req: RegisterRequest) { const r = await this.c.request<RegisterResult>('POST', '/auth/register', req); this.c.tokens.set(r.session.token); return r }
  async login(req: LoginRequest) { const s = await this.c.request<SessionDTO>('POST', '/auth/login', req); this.c.tokens.set(s.token); return s }
  async logout() { try { await this.c.request<void>('POST', '/auth/logout') } finally { this.c.tokens.set(null) } }
  async current() { return this.c.tokens.get() ? this.c.request<StudentDTO>('GET', '/auth/me').catch(() => null) : null }
  /** 204 → ok; 429 → rate limited (Retry-After). */
  private async sent(p: Promise<void>): Promise<ResendResult> {
    try { await p; return { status: 'ok' } } catch (e) {
      if (isServiceError(e) && e.status === 429) return { status: 'rate_limited', retryAfterSec: Number(e.details?.retryAfterSec ?? 60) }
      throw e
    }
  }
  resendVerification(email: string) { return this.sent(this.c.request<void>('POST', '/auth/verification/resend', { email })) }
  async verifyEmail(token: string): Promise<VerifyResult> {
    try {
      // never take a session from this answer, even from a server that still sends one (B6-12): the link verifies the
      // address, and only the browser that registered continues, with its own session
      await this.c.request<unknown>('POST', '/auth/verify-email', { token })
      return { status: 'verified' }
    } catch (e) {
      if (isServiceError(e) && e.status === 409) return { status: 'already_verified' }
      if (isServiceError(e) && e.status === 410) return { status: 'expired' }
      if (isServiceError(e) && (e.status === 400 || e.status === 404)) return { status: 'invalid' }
      throw e
    }
  }
  getVerificationStatus() { return this.c.request<{ verified: boolean }>('GET', '/auth/verification-status') }
  changePendingEmail(newEmail: string) { return this.sent(this.c.request<void>('PUT', '/auth/pending-email', { email: newEmail })) }
  requestPasswordReset(email: string) { return this.sent(this.c.request<void>('POST', '/auth/password/forgot', { email })) }
  async resetPassword(token: string, newPassword: string): Promise<ResetResult> {
    try {
      // the server ends every older session of this student and returns a new one for this browser
      const r = await this.c.request<{ status: 'ok'; session?: SessionDTO } | undefined>('POST', '/auth/password/reset', { token, newPassword })
      this.c.tokens.set(r?.session?.token ?? null)
      return { status: 'ok', ...(r?.session ? { session: r.session } : {}) }
    } catch (e) {
      if (isServiceError(e) && e.status === 410) return { status: 'expired' }
      if (isServiceError(e) && (e.status === 400 || e.status === 404)) return { status: 'invalid' }
      throw e
    }
  }
  updateName(displayName: string) { return this.c.request<StudentDTO>('PATCH', '/me', { displayName }) }
  changePassword(currentPassword: string, newPassword: string) { return this.c.request<void>('PUT', '/auth/password', { currentPassword, newPassword }) }
}

class ApiContent implements ContentService {
  c: ApiClient
  private cache?: Promise<CatalogDTO>
  constructor(c: ApiClient) { this.c = c }
  catalog() { return (this.cache ??= this.c.request<CatalogDTO>('GET', '/content/catalog')) }
  activity(id: string) { return this.c.request<ActivityDTO>('GET', `/content/activities/${encodeURIComponent(id)}`) }
  async labs() { return LABS }
}

class ApiProgress implements ProgressService {
  c: ApiClient
  constructor(c: ApiClient) { this.c = c }
  events() { return this.c.request<ProgressEventDTO[]>('GET', '/progress/events') }
  // keepalive: "activity left" is sent while the page closes
  append(events: ClientEventInput[]) { return this.c.request<ProgressEventDTO[]>('POST', '/progress/events', { events }, { keepalive: true }) }
  drafts() { return this.c.request<DraftDTO[]>('GET', '/progress/drafts') }
  saveDraft(activityId: string, code: string, updatedAt?: string) { return this.c.request<DraftDTO>('PUT', `/progress/drafts/${encodeURIComponent(activityId)}`, { code, updatedAt }) }
  settings() { return this.c.request<SettingsDTO>('GET', '/me/settings') }
  // servers built before thresholds were fixed still require the field: send the fixed values, which the server ignores (contract P7)
  saveSettings(s: SettingsDTO) { return this.c.request<SettingsDTO>('PUT', '/me/settings', { ...s, thresholds: THRESHOLDS }) }
  reset() { return this.c.request<void>('DELETE', '/progress') }
}

class ApiEvaluation implements EvaluationService {
  c: ApiClient
  constructor(c: ApiClient) { this.c = c }
  evaluate(req: EvaluationRequest) { return this.c.request<EvaluationResponse>('POST', '/evaluations', req) }
  evaluateItem(req: ItemEvaluationRequest) { return this.c.request<ItemEvaluationResponse>('POST', '/evaluations/items', req) }
}

export const TUTOR_TIMEOUT_MS = 20_000

class ApiTutor implements TutorService {
  c: ApiClient
  constructor(c: ApiClient) { this.c = c }
  // the server may ask a language model, which can be slow: give up after 20 s (contract, Tutor)
  hint(req: HintRequest) { return this.c.request<HintResponse>('POST', '/tutor/hints', req, { timeoutMs: TUTOR_TIMEOUT_MS }) }
  ask(req: TutorAskRequest) { return this.c.request<TutorAnswerDTO>('POST', '/tutor/ask', req, { timeoutMs: TUTOR_TIMEOUT_MS }) }
}

export const VOICE_TIMEOUT_MS = 15_000
export const VISUALIZE_TIMEOUT_MS = 15_000

/** Server voice-over and visualization: the server calls the outside services with its own keys. */
class ApiFeatures implements FeatureService {
  c: ApiClient
  constructor(c: ApiClient) { this.c = c }
  capabilities() { return this.c.request<CapabilitiesDTO>('GET', '/capabilities') }
  async speak(req: SpeakRequest) {
    const r = await this.c.request<Blob | { url: string }>('POST', '/voice/speak', req, { timeoutMs: VOICE_TIMEOUT_MS, blob: true })
    if (r instanceof Blob) return r
    if (typeof r?.url !== 'string') throw new Error('no audio')
    return r.url
  }
  visualize(req: VisualizeRequest) { return this.c.request<VisualizeResponse>('POST', '/visualize', req, { timeoutMs: VISUALIZE_TIMEOUT_MS }) }
}

class ApiFormal implements FormalService {
  c: ApiClient
  constructor(c: ApiClient) { this.c = c }
  async session() {
    try { return await this.c.request<FormalSessionResponse>('GET', '/formal/session') } catch (e) {
      // a server built before Formal Assessment Mode has no such route: the mode is simply off
      if (isServiceError(e) && e.status === 404) return { provisioned: false, session: null }
      throw e
    }
  }
  start() { return this.c.request<FormalSessionResponse>('POST', '/formal/session/start') }
  tasks() { return this.c.request<FormalTasksDTO>('GET', '/formal/tasks') }
  submit(req: FormalSubmitRequest) { return this.c.request<FormalSubmitResult>('POST', '/formal/submissions', req) }
  async finish() { await this.c.request<unknown>('POST', '/formal/session/finish') }
}

/** Query string without empty values. */
const qs = (o: Record<string, string | number | boolean | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

class ApiAdmin implements AdminService {
  c: ApiClient
  constructor(c: ApiClient) { this.c = c }
  /** 204 → ok; 429 → rate limited (Retry-After). */
  private async sent(p: Promise<void>): Promise<ResendResult> {
    try { await p; return { status: 'ok' } } catch (e) {
      if (isServiceError(e) && e.status === 429) return { status: 'rate_limited', retryAfterSec: Number(e.details?.retryAfterSec ?? 60) }
      throw e
    }
  }
  private u(id: string) { return `/admin/users/${encodeURIComponent(id)}` }
  summary() { return this.c.request<AdminSummaryDTO>('GET', '/admin/summary') }
  users(q: AdminUserQuery) { return this.c.request<AdminUserPage>('GET', `/admin/users${qs(q)}`) }
  user(id: string) { return this.c.request<AdminUserDetailDTO>('GET', this.u(id)) }
  resendVerification(id: string) { return this.sent(this.c.request<void>('POST', `${this.u(id)}/verification/resend`)) }
  sendPasswordReset(id: string) { return this.sent(this.c.request<void>('POST', `${this.u(id)}/password-reset`)) }
  setDisabled(id: string, disabled: boolean) { return this.c.request<AdminUserDTO>('PUT', `${this.u(id)}/disabled`, { disabled }) }
  setRole(id: string, role: Role) { return this.c.request<AdminUserDTO>('PUT', `${this.u(id)}/role`, { role }) }
  deleteUser(id: string, confirmEmail: string) { return this.c.request<void>('DELETE', this.u(id), { confirmEmail }) }
  audit(q: { targetId?: string; page?: number; pageSize?: number }) { return this.c.request<AuditPage>('GET', `/admin/audit${qs(q)}`) }
}

export function createApiServices(baseUrl: string, tokens: TokenStore): Services & { client: ApiClient } {
  const client = new ApiClient(baseUrl, tokens)
  return { client, auth: new ApiAuth(client), content: new ApiContent(client), progress: new ApiProgress(client), evaluation: new ApiEvaluation(client), tutor: new ApiTutor(client), features: new ApiFeatures(client), formal: new ApiFormal(client), admin: new ApiAdmin(client) }
}
