// HTTP implementations of the services. Endpoints and DTOs: docs/API_CONTRACT.md.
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
} from './types'
import type { AuthService, ContentService, EvaluationService, ProgressService, Services, TutorService } from '../interfaces'
import { ApiClient, type TokenStore } from './client'
import { LABS } from '../../content/labs'

class ApiAuth implements AuthService {
  c: ApiClient
  constructor(c: ApiClient) { this.c = c }
  async register(req: RegisterRequest) { const s = await this.c.request<SessionDTO>('POST', '/auth/register', req); this.c.tokens.set(s.token); return s }
  async login(req: LoginRequest) { const s = await this.c.request<SessionDTO>('POST', '/auth/login', req); this.c.tokens.set(s.token); return s }
  async logout() { try { await this.c.request<void>('POST', '/auth/logout') } finally { this.c.tokens.set(null) } }
  async current() { return this.c.tokens.get() ? this.c.request<StudentDTO>('GET', '/auth/me').catch(() => null) : null }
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
  append(events: ClientEventInput[]) { return this.c.request<ProgressEventDTO[]>('POST', '/progress/events', { events }) }
  drafts() { return this.c.request<DraftDTO[]>('GET', '/progress/drafts') }
  saveDraft(activityId: string, code: string) { return this.c.request<DraftDTO>('PUT', `/progress/drafts/${encodeURIComponent(activityId)}`, { code }) }
  settings() { return this.c.request<SettingsDTO>('GET', '/me/settings') }
  saveSettings(s: SettingsDTO) { return this.c.request<SettingsDTO>('PUT', '/me/settings', s) }
  reset() { return this.c.request<void>('DELETE', '/progress') }
}

class ApiEvaluation implements EvaluationService {
  c: ApiClient
  constructor(c: ApiClient) { this.c = c }
  evaluate(req: EvaluationRequest) { return this.c.request<EvaluationResponse>('POST', '/evaluations', req) }
  evaluateItem(req: ItemEvaluationRequest) { return this.c.request<ItemEvaluationResponse>('POST', '/evaluations/items', req) }
}

class ApiTutor implements TutorService {
  c: ApiClient
  constructor(c: ApiClient) { this.c = c }
  hint(req: HintRequest) { return this.c.request<HintResponse>('POST', '/tutor/hints', req) }
  ask(req: TutorAskRequest) { return this.c.request<TutorAnswerDTO>('POST', '/tutor/ask', req) }
}

export function createApiServices(baseUrl: string, tokens: TokenStore): Services & { client: ApiClient } {
  const client = new ApiClient(baseUrl, tokens)
  return { mode: 'api', client, auth: new ApiAuth(client), content: new ApiContent(client), progress: new ApiProgress(client), evaluation: new ApiEvaluation(client), tutor: new ApiTutor(client) }
}
