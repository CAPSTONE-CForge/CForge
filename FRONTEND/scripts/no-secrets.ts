// No AI, speech or code-runner key may reach the frontend: keys live only in the backend's environment.
// Used by tests/no-secrets.test.ts (source and .env files) and scripts/check-api-bundle.ts (the built bundle).
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const SECRET_NAME = /KEY|SECRET|TOKEN/i
/** The only variable the frontend may read or keep in an .env file. */
export const ALLOWED_ENV = ['VITE_API_BASE_URL']

/** Names of `import.meta.env.X` reads that look like secrets. */
export function secretEnvReads(source: string): string[] {
  return [...source.matchAll(/import\.meta\.env\.([A-Za-z_][A-Za-z0-9_]*)/g)].map((m) => m[1]).filter((n) => SECRET_NAME.test(n))
}

/** Variable names an .env file defines that are not allowed. Values are never read into the result. */
export function badEnvNames(envFile: string): string[] {
  return envFile.split(/\r?\n/).map((l) => l.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1]).filter((n): n is string => !!n && !ALLOWED_ENV.includes(n))
}

// a hard-coded key: the app builds "Bearer " + token at runtime, so only a literal token after it counts
const KEY_PATTERNS: [string, RegExp][] = [
  ['OpenAI-style key (sk-…)', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['Google API key (AIza…)', /AIza[0-9A-Za-z_-]{35}/],
  ['hard-coded bearer token', /Bearer [A-Za-z0-9._~+/-]{20,}/],
]
/** Which key patterns a built file contains (names only, never the match). */
export function keyPatternsIn(text: string): string[] {
  return KEY_PATTERNS.filter(([, re]) => re.test(text)).map(([name]) => name)
}

export function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? sourceFiles(p) : /\.(ts|tsx)$/.test(f) ? [p] : []
  })
}
export const read = (p: string) => readFileSync(p, 'utf8')
