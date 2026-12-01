// Creates the services: every request goes to the CForge backend set in .env:
//   VITE_API_BASE_URL=https://your-backend.example
import type { Services } from './interfaces'
import { createApiServices } from './api'
import { browserStore } from './storage'

export type { Services } from './interfaces'

export async function createServices(): Promise<Services> {
  const kv = browserStore()
  const KEY = 'cforge:v2:api-token'
  return createApiServices(import.meta.env.VITE_API_BASE_URL ?? '', { get: () => kv.get(KEY), set: (t) => (t ? kv.set(KEY, t) : kv.remove(KEY)) })
}
