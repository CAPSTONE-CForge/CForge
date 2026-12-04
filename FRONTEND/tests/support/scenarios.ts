// Test scenarios A–E: build a student's history on the in-memory server by replaying real submissions
// (reference solutions and real mistakes) through the grader and the adaptive engine, exactly as a student
// would. No status is ever set directly. Used by tests/scenarios.test.ts and by e2e (e2e/memoryApi.ts).
import type { Services } from '../../src/services/interfaces'
import type { Submission } from '../../src/services/api/types'
import { activityAccess, recommend, type EngineContent, type LearnerModel } from '../../src/adaptive'
import { ACT } from '../../src/content/bank'
import { ITEM } from '../../src/content/items'
import { RESERVED_VERIFICATION } from '../../src/content/verificationPool'
import { correctItemResponse, correctSubmission, wrongItemResponse } from './replay'

export type ScenarioId = 'A' | 'B' | 'C' | 'D' | 'E'
/** A signed-in student on the in-memory server. */
export type Seedable = { s: Services; content: EngineContent; model(): Promise<LearnerModel> }

/** Submit with the context the engine assigns, as the app does. */
async function submit(st: Seedable, id: string, submission: Submission = correctSubmission(ACT[id])) {
  const m = await st.model()
  const acc = activityAccess(m, st.content, id)
  if (!acc.allowed || acc.readOnly || !acc.context) throw new Error(`Cannot submit ${id}: ${acc.reason}`)
  return st.s.evaluation.evaluate({ activityId: id, submission, context: acc.context, remediationId: m.remediation?.id })
}

/** Objectives a student must apply independently before 2.2 opens. */
const BEFORE_22 = ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']

const with22Call = (line: string) =>
  ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', `// Write the function call and store the previous score in a variable named old\n    ${line}\n`)

async function crossModule(st: Seedable, line: string) {
  for (const id of BEFORE_22.flatMap((o) => [`${o}-M1`, `${o}-M2`])) await submit(st, id)
  // the first real mistake: prerequisites are already applied, so it is treated as a 2.2 mistake for now
  await submit(st, '2.2-E1', { kind: 'code', code: with22Call(line) })
  // the editor holds a second try with the same mistake (an identical resubmission would be counted once)
  await st.s.progress.saveDraft('2.2-E1', with22Call(`${line} // second try`))
  return '/activity/2.2-E1'
}

/** Answer the skill-check items of some objectives (right / wrong) and finish the skill check. */
async function diagnostic(st: Seedable, plan: Record<string, 'right' | 'wrong'>) {
  for (const it of Object.values(ITEM).filter((i) => i.purpose === 'diagnostic' && plan[i.so])) {
    await st.s.evaluation.evaluateItem({ itemId: it.id, response: plan[it.so] === 'right' ? correctItemResponse(it) : wrongItemResponse(it) })
  }
  await st.s.progress.append([{ type: 'diagnostic_completed', payload: {} }])
}

/** Scenario E's second try: the same mistake, with a comment, so it is a new submission rather than an identical one. */
export const E_SECOND_TRY_NOTE = '// second try: min and max still aimed at the local copies'

/** Scenario E's mixed problem, answered with the pointers aimed at local copies (return value is right). */
export const E_MISTAKE = `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

double stats(const int *a, int n, int *mn, int *mx) {
    int s = 0;
    int lo = a[0], hi = a[0];
    for (int i = 0; i < n; i++) {
        s += a[i];
        if (a[i] < lo) lo = a[i];
        if (a[i] > hi) hi = a[i];
    }
    mn = &lo;
    mx = &hi;
    return (double)s / n;
}
`
export const E_SECOND_TRY = `${E_MISTAKE}
${E_SECOND_TRY_NOTE}
`
const TECHNICAL = ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '3.1', '3.2', '3.3', '3.4', '3.5', '2.1', '2.2', '2.3', '2.4', '2.5', '2.6']

/** Each scenario returns the route to open afterwards. */
export const SCENARIOS: Record<ScenarioId, (st: Seedable) => Promise<string>> = {
  /** Personalized skill development: strong 1.1, 1.2 and 1.3 are fast-tracked by verification; weak 1.5 comes before 1.4. */
  A: async (st) => {
    await diagnostic(st, { '1.1': 'right', '1.2': 'right', '1.3': 'right', '1.5': 'wrong' })
    for (let i = 0; i < 6; i++) await submit(st, recommend(await st.model(), st.content).activityId!)
    return '/'
  },
  /** Adaptive difficulty: 1.4 rises to Medium, then two failed Medium activities bring it back to Easy (R5). */
  B: async (st) => {
    for (const id of ['1.1-M1', '1.1-M2', '1.2-M1', '1.2-M2', '1.3-M1', '1.3-M2', '1.4-E2', '1.4-E5']) await submit(st, id)
    for (const id of ['1.4-M1', '1.4-M2']) await submit(st, id, { kind: 'code', code: ACT[id].starter })
    return '/so/1.4'
  },
  /** Cross-module pointer reinforcement: 2.2-E1 answered with `int old = update(score);`, a second try in the editor. */
  C: (st) => crossModule(st, 'int old = update(score);'),
  /** Cross-module return-value reinforcement: the returned value is never stored, a second try in the editor. */
  D: (st) => crossModule(st, 'update(&score);'),
  /** Independent skill integration: every technical objective demonstrated; 2.7-M1 failed once on a pointer parameter. */
  E: async (st) => {
    // M1, M2 reach Applying Independently; Hard Tasks 2 and 3 are the reserved verification activities
    for (const id of TECHNICAL.flatMap((o) => [`${o}-M1`, `${o}-M2`, ...RESERVED_VERIFICATION[o as keyof typeof RESERVED_VERIFICATION]])) await submit(st, id)
    await submit(st, '2.7-M1', { kind: 'code', code: E_MISTAKE })
    await st.s.progress.saveDraft('2.7-M1', E_SECOND_TRY)
    return '/activity/2.7-M1'
  },
}

export const seedScenario = (st: Seedable, id: ScenarioId) => SCENARIOS[id](st)
