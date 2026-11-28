import type { ApiErrorCode } from './api/types'

/** Error thrown by every service implementation (mock and API) with the contract's error code. */
export class ServiceError extends Error {
  code: ApiErrorCode
  status: number
  details?: Record<string, unknown>
  constructor(code: ApiErrorCode, message: string, status: number, details?: Record<string, unknown>) {
    super(message)
    this.code = code
    this.status = status
    this.details = details
  }
}

export const isServiceError = (e: unknown): e is ServiceError => e instanceof ServiceError
