// Chooses the service implementation. Switching to the real backend is one line in .env:
//   VITE_API_MODE=api
//   VITE_API_BASE_URL=https://your-backend.example
import type { Services } from './interfaces'
import { browserStore } from './mock/db'

export type { Services } from './interfaces'

export async function createServices(): Promise<Services> {
  const mode = import.meta.env.VITE_API_MODE === 'api' ? 'api' : 'mock'
  if (mode === 'api') {
    const { createApiServices } = await import('./api')
    const kv = browserStore()
    const KEY = 'cforge:v2:api-token'
    return createApiServices(import.meta.env.VITE_API_BASE_URL ?? '', { get: () => kv.get(KEY), set: (t) => (t ? kv.set(KEY, t) : kv.remove(KEY)) })
  }
  const { createMockServices } = await import('./mock')
  return createMockServices()
}
