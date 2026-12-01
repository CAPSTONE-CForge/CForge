// Test helpers: drive the test reference server (real grader + event log) and the REAL adaptive engine.
// "Passing" an activity means submitting its reference solution (or the correct prediction), so every
// status in a test is produced by actual graded submissions, never set directly.
import { createReferenceServices } from './support/reference-server'
import { MemoryStore } from '../src/services/storage'
import { THRESHOLDS, type ItemResponse, type Submission } from '../src/services/api/types'
import { ACT } from '../src/content/bank'
import { ITEM } from '../src/content/items'
import { correctItemResponse, correctSubmission as replayCorrect, wrongItemResponse } from './support/replay'
export { REPAIR_ANSWERS, correctItemResponse, wrongItemResponse } from './support/replay'
import { activityAccess, buildModel, indexContent, type EngineContent, type LearnerModel } from '../src/adaptive'

export async function newStudent(name = 'Test Student') {
  const s = createReferenceServices(new MemoryStore())
  await s.auth.register({ displayName: name, email: `${name.replace(/\W/g, '').toLowerCase()}${Math.random().toString(36).slice(2, 6)}@example.com`, password: 'password123' })
  const catalog = await s.content.catalog()
  const content = indexContent(catalog)
  const model = async (): Promise<LearnerModel> => buildModel(await s.progress.events(), content, THRESHOLDS)
  return { s, catalog, content, model }
}

export type Student = Awaited<ReturnType<typeof newStudent>>

export const correctSubmission = (id: string): Submission => replayCorrect(ACT[id])

/** Submit through the services with the context the engine assigns (as the UI does). */
export async function submit(st: Student, id: string, submission: Submission = correctSubmission(id)) {
  const m = await st.model()
  const acc = activityAccess(m, st.content, id)
  if (!acc.allowed || acc.readOnly || !acc.context) throw new Error(`Cannot submit ${id}: ${acc.reason}`)
  return st.s.evaluation.evaluate({ activityId: id, submission, context: acc.context, remediationId: m.remediation?.id })
}

/** A second try with the same mistake (not an identical resubmission, which is counted once). */
export const secondTry = (s: Submission): Submission => (s.kind === 'code' ? { ...s, code: `${s.code}
// second try` } : s)

/** The same mistake twice: with the prerequisite already applied, only the repeat escalates to a quick check. */
export async function submitTwice(st: Student, id: string, submission: Submission) {
  await submit(st, id, submission)
  return submit(st, id, secondTry(submission))
}

/** Reach Applying Independently on an objective with two independent Medium/Hard passes. */
export async function applyObjective(st: Student, so: string) {
  await submit(st, `${so}-M1`)
  await submit(st, `${so}-M2`)
}

/** Answer every diagnostic item of the given objectives correctly (or wrongly), through the services. */
export async function answerDiagnostic(st: Student, plan: Record<string, 'right' | 'wrong' | 'skip'>) {
  for (const it of Object.values(ITEM).filter((i) => i.purpose === 'diagnostic')) {
    const how = plan[it.so]
    if (!how) continue
    const response: ItemResponse = how === 'skip' ? { kind: 'skip' } : how === 'right' ? correctItemResponse(it) : wrongItemResponse(it)
    await st.s.evaluation.evaluateItem({ itemId: it.id, response })
  }
  await st.s.progress.append([{ type: 'diagnostic_completed', payload: {} }])
}

export const item = (id: string) => ITEM[id]
export type { EngineContent }
