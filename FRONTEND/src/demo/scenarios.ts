// Demo scenarios — "Demo data — simulated student". Each one creates a SEPARATE demo account and builds its
// history by replaying real submissions (reference solutions and real mistakes) through the store, the
// grader and the adaptive engine, exactly as a student would. No status is ever set directly.
// Mock mode only: replaying needs the reference solutions, which only the mock content has.
import type { DemoTag } from '../services/api/types'
import { answerItem, appendEvents, getState, register, saveDraft, submit } from '../state/store'
import { recommend } from '../adaptive'
import { correctItemResponse, correctSubmission, wrongItemResponse } from './replay'

type Server = typeof import('../content/server')
export type Demo = { id: DemoTag['scenario']; title: string; summary: string; build: (s: Server, progress: (n: number, of: number) => void) => Promise<string> }

/** Objectives a student must apply independently before 2.2 opens. */
const BEFORE_22 = ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']

function with22Call(s: Server, line: string) {
  return s.ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', `// Write the function call and store the previous score in a variable named old\n    ${line}\n`)
}

async function crossModule(s: Server, progress: (n: number, of: number) => void, line: string) {
  const ids = BEFORE_22.flatMap((o) => [`${o}-M1`, `${o}-M2`])
  let n = 0
  for (const id of ids) {
    await submit(id, correctSubmission(s.ACT[id]))
    progress(++n, ids.length + 1)
  }
  // the first real mistake: prerequisites are already applied, so it is treated as a 2.2 mistake for now
  await submit('2.2-E1', { kind: 'code', code: with22Call(s, line) })
  progress(ids.length + 1, ids.length + 1)
  // the editor holds a second try with the same mistake (an identical resubmission would be counted once)
  saveDraft('2.2-E1', with22Call(s, `${line} // second try`))
  return '/activity/2.2-E1'
}

/** Answer the skill-check items of some objectives (right / wrong) and finish the skill check. */
async function diagnostic(s: Server, plan: Record<string, 'right' | 'wrong'>) {
  for (const it of s.ITEMS.filter((i) => i.purpose === 'diagnostic' && plan[i.so])) {
    await answerItem(it.id, plan[it.so] === 'right' ? correctItemResponse(it) : wrongItemResponse(it))
  }
  await appendEvents([{ type: 'diagnostic_completed', payload: {} }])
}
const recommended = () => { const st = getState(); return recommend(st.model!, st.content!) }
async function pass(s: Server, ids: string[], progress: (n: number, of: number) => void, offset = 0, of = ids.length) {
  for (const [i, id] of ids.entries()) { await submit(id, correctSubmission(s.ACT[id])); progress(offset + i + 1, of) }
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

export const DEMOS: Demo[] = [
  {
    id: 'A',
    title: 'Personalized skill development',
    summary: 'The skill check shows strong 1.1 and 1.2 but a weak 1.4. Verification is offered at once (fast track): two activities the student had not seen, one Hard at least, completed without help, take each strong skill straight to Demonstrated Competency (no repeating easy work). 1.4 is then prioritized before 1.3.',
    build: async (s, p) => {
      await diagnostic(s, { '1.1': 'right', '1.2': 'right', '1.4': 'wrong' })
      for (let i = 0; i < 4; i++) { const r = recommended(); await submit(r.activityId!, correctSubmission(s.ACT[r.activityId!])); p(i + 1, 4) }
      return '/'
    },
  },
  {
    id: 'B',
    title: 'Adaptive difficulty',
    summary: 'Two independent Easy successes raise 1.4 to Medium; two unsuccessful Medium attempts bring it back to Easy with an explanation and an interactive demonstration. Pass two Easy activities without hints to see the difficulty rise again.',
    build: async (s, p) => {
      await pass(s, ['1.1-M1', '1.1-M2', '1.2-M1', '1.2-M2', '1.4-E2', '1.4-E3'], p, 0, 8)
      for (const [i, id] of ['1.4-M1', '1.4-M2'].entries()) { await submit(id, { kind: 'code', code: s.ACT[id].starter }); p(7 + i, 8) }
      return '/so/1.4'
    },
  },
  {
    id: 'C',
    title: 'Cross-module pointer reinforcement',
    summary: 'Prerequisites are applied; the student has already answered 2.2-E1 once with int old = update(score);. The editor holds a second try with the same mistake. Press Check My Skill: the repeated mistake is traced to 3.1 “gets an address with &”, confirmed by a quick check, reinforced while progress is locked, then you resume the saved challenge.',
    build: (s, p) => crossModule(s, p, 'int old = update(score);'),
  },
  {
    id: 'D',
    title: 'Cross-module return-value reinforcement',
    summary: 'The address is passed correctly — update(&score); — but the returned value is never stored. The editor holds a second try with the same mistake. Press Check My Skill: CForge traces it to 1.4 “stores or uses a returned value”, confirms, reinforces, resumes and reassesses integration.',
    build: (s, p) => crossModule(s, p, 'update(&score);'),
  },
  {
    id: 'E',
    title: 'Independent skill integration',
    summary: 'Every technical objective is demonstrated, so the integrated challenges unlock. The mixed problem 2.7-M1 was already answered once with min and max aimed at local copies; the editor holds a second try with the same mistake. Check it: only “writes *param, not param” is revisited, then you return to the mixed problem.',
    build: async (s, p) => {
      const ids = TECHNICAL.flatMap((o) => [`${o}-M1`, `${o}-M2`, `${o}-H1`, `${o}-H2`])
      await pass(s, ids, p, 0, ids.length + 1)
      await submit('2.7-M1', { kind: 'code', code: E_MISTAKE })
      p(ids.length + 1, ids.length + 1)
      saveDraft('2.7-M1', E_SECOND_TRY)
      return '/activity/2.7-M1'
    },
  },
]

/** Create the demo account (signing in to it) and replay its history. Returns the route to open. */
export async function launchDemo(id: Demo['id'], progress: (n: number, of: number) => void = () => {}): Promise<string> {
  const demo = DEMOS.find((d) => d.id === id)!
  // a build-time constant: in API mode the bundler drops the import, so the answers never ship to the browser
  if (import.meta.env.VITE_API_MODE === 'api') throw new Error('Demo scenarios are not available when CForge is connected to the server.')
  const s = await import('../content/server')
  await register({
    displayName: `Demo student ${id}`,
    email: `demo-${id.toLowerCase()}-${Date.now()}@cforge.demo`,
    password: globalThis.crypto.randomUUID(),
    demo: { scenario: id, title: demo.title },
  })
  return demo.build(s, progress)
}
