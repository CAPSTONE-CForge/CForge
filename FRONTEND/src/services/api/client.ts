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

  async request<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const token = this.tokens.get()
    if (token) headers.Authorization = `Bearer ${token}`
    let res: Response
    try {
      res = await fetch(`${this.baseUrl}/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    } catch {
      throw new ServiceError('INTERNAL', 'Cannot reach the CForge server. Check your connection and VITE_API_BASE_URL.', 0)
    }
    if (res.status === 204) return undefined as T
    const text = await res.text()
    const data = text ? JSON.parse(text) : undefined
    if (!res.ok) {
      const err = (data as ApiErrorBody | undefined)?.error
      if (res.status === 401) { this.tokens.set(null); this.onUnauthorized?.() }
      // the server refuses protected requests from unverified accounts: the app shows the Verify page
      if (res.status === 403 && err?.code === 'EMAIL_NOT_VERIFIED') globalThis.dispatchEvent?.(new Event('cforge:email-not-verified'))
      const retry = res.headers.get('Retry-After')
      // cross-origin, Retry-After is readable only if the server exposes it (Access-Control-Expose-Headers)
      const details = res.status === 429 ? { ...err?.details, retryAfterSec: retry && /^\d+$/.test(retry) ? +retry : Number(err?.details?.retryAfterSec ?? 60) } : err?.details
      throw new ServiceError(err?.code ?? (res.status === 401 ? 'UNAUTHORIZED' : 'INTERNAL'), err?.message ?? `Request failed (${res.status}).`, res.status, details)
    }
    return data as T
  }
}
