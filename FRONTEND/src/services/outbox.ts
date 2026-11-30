// Work kept in this browser while the server cannot be reached (API mode): drafts typed offline and
// "Check My Skill" presses. The store sends them, in order, when the connection is back (API_CONTRACT P4 and E1).
import type { EvaluationRequest } from './api/types'
import { browserStore, type KeyValueStore } from './mock/db'

export type QueuedDraft = { code: string; updatedAt: string }
export type QueuedSubmission = EvaluationRequest & { clientRequestId: string; clientSubmittedAt: string }
export type OutboxData = { drafts: Record<string, QueuedDraft>; submissions: QueuedSubmission[] }

// one store for the whole session: without localStorage (private mode, tests) browserStore() falls back to memory
let shared: KeyValueStore | undefined

export function outbox(studentId: string, kv: KeyValueStore = (shared ??= browserStore())) {
  const key = `cforge:v2:outbox:${studentId}`
  const read = (): OutboxData => {
    try { return { drafts: {}, submissions: [], ...(JSON.parse(kv.get(key) ?? '{}') as Partial<OutboxData>) } } catch { return { drafts: {}, submissions: [] } }
  }
  return {
    read,
    update(change: (o: OutboxData) => void): OutboxData {
      const o = read()
      change(o)
      if (Object.keys(o.drafts).length || o.submissions.length) kv.set(key, JSON.stringify(o))
      else kv.remove(key)
      return o
    },
  }
}
