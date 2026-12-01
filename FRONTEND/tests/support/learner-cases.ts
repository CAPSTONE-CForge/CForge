// Scripted learner cases A–E (proposal Table 56, RQ4c: technical validation of the engine's decisions on scripted learner
// cases). Each case replays real submissions (reference solutions and real mistakes) through the services, the grader
// and the adaptive engine; no status is ever set directly. Test-only: they need the server-only content.
import { ACT } from '../../src/content/bank'
import { ITEMS } from '../../src/content/items'
import { activityAccess, buildModel, indexContent, recommend, type EngineContent, type LearnerModel } from '../../src/adaptive'
import { THRESHOLDS, type Submission } from '../../src/services/api/types'
import type { Services } from '../../src/services/interfaces'
import { correctItemResponse, correctSubmission, wrongItemResponse } from './replay'

export type Learner = { s: Services; content: EngineContent; model(): Promise<LearnerModel> }
export type CaseId = 'A' | 'B' | 'C' | 'D' | 'E'

export async function learnerFor(s: Services): Promise<Learner> {
  const content = indexContent(await s.content.catalog())
  return { s, content, model: async () => buildModel(await s.progress.events(), content, THRESHOLDS) }
}

/** Submit with the context the engine assigns, as the app does. */
async function submit(l: Learner, id: string, submission: Submission = correctSubmission(ACT[id])) {
  const m = await l.model()
  const acc = activityAccess(m, l.content, id)
  if (!acc.allowed || acc.readOnly || !acc.context) throw new Error(`Cannot submit ${id}: ${acc.reason}`)
  return l.s.evaluation.evaluate({ activityId: id, submission, context: acc.context, remediationId: m.remediation?.id })
}
const pass = async (l: Learner, ids: string[]) => { for (const id of ids) await submit(l, id) }

/** Answer the skill-check items of some objectives (right or wrong) and finish the skill check. */
async function diagnostic(l: Learner, plan: Record<string, 'right' | 'wrong'>) {
  for (const it of ITEMS.filter((i) => i.purpose === 'diagnostic' && plan[i.so])) await l.s.evaluation.evaluateItem({ itemId: it.id, response: plan[it.so] === 'right' ? correctItemResponse(it) : wrongItemResponse(it) })
  await l.s.progress.append([{ type: 'diagnostic_completed', payload: {} }])
}

/** Objectives a student must apply independently before 2.2 opens. */
const BEFORE_22 = ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']
const TECHNICAL = ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '3.1', '3.2', '3.3', '3.4', '3.5', '2.1', '2.2', '2.3', '2.4', '2.5', '2.6']

export const with22Call = (line: string) => ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', `// Write the function call and store the previous score in a variable named old\n    ${line}\n`)

/** Case E's mixed problem, answered with the pointers aimed at local copies (the return value is right). */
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
/** The same mistake in a new submission (an identical resubmission would be counted once). */
export const E_SECOND_TRY = `${E_MISTAKE}\n// second try: min and max still aimed at the local copies\n`

async function crossModule(l: Learner, line: string) {
  await pass(l, BEFORE_22.flatMap((o) => [`${o}-M1`, `${o}-M2`]))
  // the first real mistake: the prerequisites are applied, so it is treated as a 2.2 mistake for now
  await submit(l, '2.2-E1', { kind: 'code', code: with22Call(line) })
  // the editor holds a second try with the same mistake
  await l.s.progress.saveDraft('2.2-E1', with22Call(`${line} // second try`))
  return '/activity/2.2-E1'
}

export const LEARNER_CASES: Record<CaseId, { title: string; story: string; build: (l: Learner) => Promise<string> }> = {
  A: {
    title: 'Personalized skill development',
    story: 'Strong skill check in 1.1 and 1.2, weak 1.4: verification is offered at once (fast track); two unseen activities each (one Hard) reach Demonstrated, then 1.4 is recommended before 1.3.',
    build: async (l) => {
      await diagnostic(l, { '1.1': 'right', '1.2': 'right', '1.4': 'wrong' })
      for (let i = 0; i < 4; i++) await submit(l, recommend(await l.model(), l.content).activityId!)
      return '/'
    },
  },
  B: {
    title: 'Adaptive difficulty',
    story: 'Two independent Easy successes raise 1.4 to Medium; two unsuccessful Medium attempts bring it back to Easy with an explanation and an interactive demonstration.',
    build: async (l) => {
      await pass(l, ['1.1-M1', '1.1-M2', '1.2-M1', '1.2-M2', '1.4-E2', '1.4-E3'])
      for (const id of ['1.4-M1', '1.4-M2']) await submit(l, id, { kind: 'code', code: ACT[id].starter })
      return '/so/1.4'
    },
  },
  C: {
    title: 'Cross-module pointer reinforcement',
    story: 'Prerequisites applied; 2.2-E1 answered once with int old = update(score); the second try with the same mistake is traced to 3.1 “gets an address with &” and opens the quick check.',
    build: (l) => crossModule(l, 'int old = update(score);'),
  },
  D: {
    title: 'Cross-module return-value reinforcement',
    story: 'update(&score); with the returned value never stored: the second try is traced to 1.4 “stores or uses a returned value” and opens the quick check.',
    build: (l) => crossModule(l, 'update(&score);'),
  },
  E: {
    title: 'Independent skill integration',
    story: 'Every technical objective demonstrated; the mixed problem 2.7-M1 fails on one tagged sub-skill, and only “writes *param, not param” is revisited.',
    build: async (l) => {
      await pass(l, TECHNICAL.flatMap((o) => [`${o}-M1`, `${o}-M2`, `${o}-H1`, `${o}-H2`]))
      await submit(l, '2.7-M1', { kind: 'code', code: E_MISTAKE })
      await l.s.progress.saveDraft('2.7-M1', E_SECOND_TRY)
      return '/activity/2.7-M1'
    },
  },
}
