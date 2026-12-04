// Server-side rules for recording evidence (research data integrity). The grading service, and the tests' in-memory
// server, decide what an attempt or an item answer *is* from the student's own event log. Nothing the client sends about
// the activity context, the remediation or the kind of answer is trusted.
import type { AttemptContext, ItemResponse, ProgressEventDTO, Provenance } from '../services/api/types'
import type { EngineContent, LearnerModel } from './types'
import { activityAccess, diagnosticWithheld } from './queries'
import { versionStamp } from './versions'

export type Refusal = { ok: false; status: 403 | 404 | 409 | 422; code: string; message: string; details?: Record<string, unknown> }

/** The context and remediation of a submission, as the engine assigns them now (the client's values are ignored). */
export function resolveSubmission(m: LearnerModel, c: EngineContent, activityId: string): { ok: true; context: AttemptContext; remediationId?: string } | Refusal {
  if (!c.activities[activityId]) return { ok: false, status: 404, code: 'NOT_FOUND', message: `Activity ${activityId} does not exist.` }
  const access = activityAccess(m, c, activityId)
  if (!access.allowed || access.readOnly || !access.context) {
    return { ok: false, status: 403, code: 'FORBIDDEN', message: access.reason || 'This activity is locked for you right now.', details: { reason: 'ACTIVITY_LOCKED', activityId } }
  }
  // the remediation an attempt belongs to is the one active now, never one named by the client
  return { ok: true, context: access.context, ...(m.remediation ? { remediationId: m.remediation.id } : {}) }
}

/** Which run of the skill check is current: 1, then one more after each retake. */
export function diagnosticRun(events: ProgressEventDTO[]): number {
  const lastReset = events.map((e) => e.type).lastIndexOf('progress_reset')
  return 1 + events.slice(lastReset + 1).filter((e) => e.type === 'diagnostic_reset').length
}

/** Whether an item answer is a quick-check answer of the active remediation, a skill-check answer, or refused.
 *  A skill-check item can be answered once per run, and not after the run is finished (so answers cannot be retried
 *  until correct to earn a fast-track flag). A quick-check answer needs an open quick check that contains the item. */
export function resolveItem(
  m: LearnerModel, c: EngineContent, events: ProgressEventDTO[], itemId: string, response: ItemResponse,
): { ok: true; type: 'quickcheck_response'; remediationId: string } | { ok: true; type: 'diagnostic_response'; run: number } | Refusal {
  const item = c.items[itemId]
  if (!item) return { ok: false, status: 404, code: 'NOT_FOUND', message: `Item ${itemId} does not exist.` }
  const r = m.remediation
  if (r && r.stage === 'confirm' && r.quickCheck.items.includes(itemId)) {
    if (r.quickCheck.responses.some((x) => x.itemId === itemId)) return { ok: false, status: 409, code: 'ALREADY_ANSWERED', message: 'This quick-check item has already been answered.' }
    if (response.kind === 'skip') return { ok: false, status: 422, code: 'VALIDATION', message: 'The quick check cannot be skipped.' }
    return { ok: true, type: 'quickcheck_response', remediationId: r.id }
  }
  if (item.purpose !== 'diagnostic') return { ok: false, status: 403, code: 'FORBIDDEN', message: 'This item is not part of a quick check that is open for you.' }
  if (m.diagnostic.done) return { ok: false, status: 409, code: 'DIAGNOSTIC_COMPLETED', message: 'The skill check is finished. Retake it to answer again.' }
  if (m.diagnostic.responses.some((x) => x.itemId === itemId)) return { ok: false, status: 409, code: 'ALREADY_ANSWERED', message: 'This skill-check item has already been answered in this run.' }
  // FR-DIAG-04: items of an objective whose genuine prerequisite was failed in this run are not presented
  if (diagnosticWithheld(m, c).has(item.objective)) return { ok: false, status: 403, code: 'DIAGNOSTIC_ITEM_WITHHELD', message: `Skill-check items for SO ${item.objective} are not presented in this run, because a prerequisite skill was not shown.` }
  return { ok: true, type: 'diagnostic_response', run: diagnosticRun(events) }
}

/** The provenance stamp of an event the server records. `clientFields`: fields the browser supplied. */
export function serverProvenance(software?: string, clientFields: string[] = []): Provenance {
  return { reportedBy: 'server', ...(clientFields.length ? { clientFields } : {}), versions: versionStamp(software) }
}
/** The provenance stamp of an event the browser reports (assistance it observed, page visits, lab runs). */
export function clientProvenance(software?: string): Provenance {
  return { reportedBy: 'client', versions: versionStamp(software) }
}
