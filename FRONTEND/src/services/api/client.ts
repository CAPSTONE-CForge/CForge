// Typed fetch client for the CForge backend (Spring Boot). JWT bearer auth, contract error format.
import type { ApiErrorBody } from './types'
import { ServiceError } from '../errors'

export interface TokenStore {
  get(): string | null
  set(token: string | null): void
}

export class ApiClient {
  baseUrl: string
  tokens: TokenStore
  onUnauthorized?: () => void
  constructor(baseUrl: string, tokens: TokenStore) {
    this.baseUrl = baseUrl.replace(/\/+$/, '')
    this.tokens = tokens
  }

  /** `timeoutMs`: give up (and cancel the request) after this long; used for the AI tutor.
   *  `keepalive`: the request survives the page closing (small bodies only); used for client events. */
  async request<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, opts: { timeoutMs?: number; keepalive?: boolean; /** a successful non-JSON answer (audio) is returned as a Blob */ blob?: boolean } = {}): Promise<T> {
    const headers: Record<string, string> = { Accept: opts.blob ? 'audio/*, application/json' : 'application/json' }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const token = this.tokens.get()
    if (token) headers.Authorization = `Bearer ${token}`
    let res: Response
    const abort = opts.timeoutMs ? new AbortController() : undefined
    const timer = abort && setTimeout(() => abort.abort(), opts.timeoutMs)
    try {
      res = await fetch(`${this.baseUrl}/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: abort?.signal, ...(opts.keepalive ? { keepalive: true } : {}) })
    } catch {
      if (abort?.signal.aborted) throw new ServiceError('INTERNAL', 'The server did not answer in time. Try again.', 0, { timeout: true })
      throw new ServiceError('INTERNAL', 'Cannot reach the CForge server. Check your connection and VITE_API_BASE_URL.', 0)
    } finally {
      clearTimeout(timer)
    }
    if (res.status === 204) return undefined as T
    if (res.ok && opts.blob && !(res.headers.get('Content-Type') ?? '').includes('json')) return (await res.blob()) as T
    const text = await res.text()
    // a proxy's HTML error page is not shown or parsed: the request just fails with the status
    let data: unknown
    try { data = text ? JSON.parse(text) : undefined } catch { data = undefined; if (res.ok) throw new ServiceError('INTERNAL', 'The server sent an answer CForge could not read.', res.status) }
    if (!res.ok) {
      const err = (data as ApiErrorBody | undefined)?.error
      if (res.status === 401) { this.tokens.set(null); this.onUnauthorized?.() }
      // an admin disabled this account: the server has ended its sessions; forget the token and sign out
      if (res.status === 403 && err?.code === 'ACCOUNT_DISABLED') { this.tokens.set(null); globalThis.dispatchEvent?.(new Event('cforge:account-disabled')) }
      // the server refuses protected requests from unverified accounts: the app shows the Verify page
      if (res.status === 403 && err?.code === 'EMAIL_NOT_VERIFIED') globalThis.dispatchEvent?.(new Event('cforge:email-not-verified'))
      // a formal assessment session is in progress (started on another tab or device): the app shows the assessment
      if (res.status === 403 && err?.code === 'FORMAL_ASSESSMENT_ACTIVE') globalThis.dispatchEvent?.(new Event('cforge:formal-active'))
      const retry = res.headers.get('Retry-After')
      // cross-origin, Retry-After is readable only if the server exposes it (Access-Control-Expose-Headers)
      const details = res.status === 429 ? { ...err?.details, retryAfterSec: retry && /^\d+$/.test(retry) ? +retry : Number(err?.details?.retryAfterSec ?? 60) } : err?.details
      throw new ServiceError(err?.code ?? (res.status === 401 ? 'UNAUTHORIZED' : 'INTERNAL'), err?.message ?? `Request failed (${res.status}).`, res.status, details)
    }
    return data as T
  }
}
