/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend origin, e.g. https://cforge-api.example.com (no trailing /api/v1). */
  readonly VITE_API_BASE_URL?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
