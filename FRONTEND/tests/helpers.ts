// Test helpers: drive the REAL mock services (grader + event log) and the REAL adaptive engine.
// "Passing" an activity means submitting its reference solution (or the correct prediction), so every
// status in a test is produced by actual graded submissions, never set directly.
import { createMockServices } from '../src/services/mock'
import { MemoryStore } from '../src/services/mock/db'
import type { ItemResponse, Submission } from '../src/services/api/types'
import { ACT } from '../src/content/bank'
import { ITEM, type Item } from '../src/content/items'
import { referenceRun } from '../src/engine/grading/evaluate'
import { activityAccess, buildModel, indexContent, type EngineContent, type LearnerModel } from '../src/adaptive'

export async function newStudent(name = 'Test Student') {
  const s = createMockServices(new MemoryStore())
  await s.auth.register({ displayName: name, email: `${name.replace(/\W/g, '').toLowerCase()}${Math.random().toString(36).slice(2, 6)}@example.com`, password: 'password123' })
  const catalog = await s.content.catalog()
  const content = indexContent(catalog)
  const model = async (): Promise<LearnerModel> => buildModel(await s.progress.events(), content, (await s.progress.settings()).thresholds)
  return { s, catalog, content, model }
}

export type Student = Awaited<ReturnType<typeof newStudent>>

export function correctSubmission(id: string): Submission {
  const a = ACT[id]
  if (a.kind === 'trace') return { kind: 'trace', lines: referenceRun(a).output.replace(/\n+$/, '').split('\n') }
  if (a.kind === 'build') return { kind: 'build', tokens: a.build!.answer }
  if (a.kind === 'memory') return { kind: 'memory', cells: Object.fromEntries(a.memory!.cells.map((c) => [c.name, c.answer])) }
  return { kind: 'code', code: a.ref }
}

/** Submit through the services with the context the engine assigns (as the UI does). */
export async function submit(st: Student, id: string, submission: Submission = correctSubmission(id)) {
  const m = await st.model()
  const acc = activityAccess(m, st.content, id)
  if (!acc.allowed || acc.readOnly || !acc.context) throw new Error(`Cannot submit ${id}: ${acc.reason}`)
  return st.s.evaluation.evaluate({ activityId: id, submission, context: acc.context, remediationId: m.remediation?.id })
}

/** Reach Applying Independently on an objective with two independent Medium/Hard passes. */
export async function applyObjective(st: Student, so: string) {
  await submit(st, `${so}-M1`)
  await submit(st, `${so}-M2`)
}

/** Correct lines for repair items (the content stores only the expected output, not the fix). */
export const REPAIR_ANSWERS: Record<string, string> = {
  'd1.2b': '    return (a + b) / 2.0;',
  'd1.4b': '    reading = readSensor();',
  'd2.3a': '    return *p + 1;',
  'd3.5a': '    int *p = &temp;',
  'd3.5b': '    printf("%d\\n", p ? *p : -1);',
  'q-1.4.store-return': '    score = bonus(score);',
  'q-3.1.init-pointer': '    int *p = &value;',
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

export function correctItemResponse(item: Item): ItemResponse {
  if (item.type === 'repair' && REPAIR_ANSWERS[item.id]) return { kind: 'repair', line: REPAIR_ANSWERS[item.id] }
  switch (item.type) {
    case 'build': return { kind: 'build', tokens: item.answer }
    case 'order': return { kind: 'order', order: (item.answers?.[0] ?? item.steps.map((_, i) => String(i))).map(Number) }
    case 'memory': return { kind: 'memory', cells: Object.fromEntries(item.cells.map((c) => [c.name, c.answer])) }
    case 'arrow': return { kind: 'arrow', target: item.answer }
    case 'params': return { kind: 'params', assignments: Object.fromEntries(item.slots.map((s) => [s.name, s.answer])) }
    case 'minitask': return { kind: 'minitask', code: item.ref }
    case 'repair': throw new Error('repair items have no stored answer line')
  }
}
export function wrongItemResponse(item: Item): ItemResponse {
  switch (item.type) {
    case 'build': return { kind: 'build', tokens: [...item.answer].reverse() }
    case 'order': return { kind: 'order', order: [...item.steps.keys()].reverse() }
    case 'memory': return { kind: 'memory', cells: Object.fromEntries(item.cells.map((c) => [c.name, c.answer + '9'])) }
    case 'arrow': return { kind: 'arrow', target: item.boxes.find((b) => b.name !== item.answer)!.name }
    case 'repair': return { kind: 'repair', line: '' }
    case 'params': return { kind: 'params', assignments: Object.fromEntries(item.slots.map((s) => [s.name, '?'])) }
    case 'minitask': return { kind: 'minitask', code: item.starter }
  }
}
export const item = (id: string) => ITEM[id]
export type { EngineContent }
