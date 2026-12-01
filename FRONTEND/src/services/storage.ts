// Browser storage for what this device keeps: the sign-in token and work saved while offline (services/outbox.ts).
export interface KeyValueStore {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

export class MemoryStore implements KeyValueStore {
  private m = new Map<string, string>()
  get(k: string) { return this.m.get(k) ?? null }
  set(k: string, v: string) { this.m.set(k, v) }
  remove(k: string) { this.m.delete(k) }
}

/** localStorage when available, otherwise memory (private browsing, tests). */
export function browserStore(): KeyValueStore {
  try {
    const ls = globalThis.localStorage
    const probe = '__cforge_probe__'
    ls.setItem(probe, '1')
    ls.removeItem(probe)
    return { get: (k) => ls.getItem(k), set: (k, v) => ls.setItem(k, v), remove: (k) => ls.removeItem(k) }
  } catch {
    return new MemoryStore()
  }
}

export const uuid = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
