// Creates the services that talk to the CForge server. Its address comes from .env (see .env.example and the README):
//   VITE_API_BASE_URL=http://localhost:8080
import type { Services } from './interfaces'
import { createApiServices } from './api'
import { browserStore } from './storage'

export type { Services } from './interfaces'

export async function createServices(): Promise<Services> {
  const base = import.meta.env.VITE_API_BASE_URL
  if (!base) throw new Error('CForge is not set up: VITE_API_BASE_URL is missing. Copy .env.example to .env and set the server address.')
  const kv = browserStore()
  const KEY = 'cforge:v2:api-token'
  return createApiServices(base, { get: () => kv.get(KEY), set: (t) => (t ? kv.set(KEY, t) : kv.remove(KEY)) })
}
