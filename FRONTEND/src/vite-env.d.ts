/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `mock` (default): everything runs in the browser. `api`: use the team's Spring Boot backend. */
  readonly VITE_API_MODE?: 'mock' | 'api'
  /** Backend origin, e.g. https://cforge-api.example.com (no trailing /api/v1). */
  readonly VITE_API_BASE_URL?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
