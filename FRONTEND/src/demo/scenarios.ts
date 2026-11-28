// Demo scenarios — "Demo data — simulated student". Each one creates a SEPARATE demo account and builds its
// history by replaying real submissions (reference solutions and real mistakes) through the store, the
// grader and the adaptive engine, exactly as a student would. No status is ever set directly.
// Mock mode only: replaying needs the reference solutions, which only the mock content has.
import type { DemoTag } from '../services/api/types'
import { register, saveDraft, submit } from '../state/store'
import { correctSubmission } from './replay'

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
  const mistake = with22Call(s, line)
  await submit('2.2-E1', { kind: 'code', code: mistake })
  progress(ids.length + 1, ids.length + 1)
  saveDraft('2.2-E1', mistake)
  return '/activity/2.2-E1'
}

export const DEMOS: Demo[] = [
  {
    id: 'C',
    title: 'Cross-module pointer reinforcement',
    summary: 'Prerequisites are applied; the student has already answered 2.2-E1 once with int old = update(score);. Press Check My Skill again: the repeated mistake is traced to 3.1 “gets an address with &”, confirmed by a quick check, reinforced while progress is locked, then you resume the saved challenge.',
    build: (s, p) => crossModule(s, p, 'int old = update(score);'),
  },
  {
    id: 'D',
    title: 'Cross-module return-value reinforcement',
    summary: 'The address is passed correctly — update(&score); — but the returned value is never stored. Press Check My Skill again: CForge traces it to 1.4 “stores or uses a returned value”, confirms, reinforces, resumes and reassesses integration.',
    build: (s, p) => crossModule(s, p, 'update(&score);'),
  },
]

/** Create the demo account (signing in to it) and replay its history. Returns the route to open. */
export async function launchDemo(id: Demo['id'], progress: (n: number, of: number) => void = () => {}): Promise<string> {
  const demo = DEMOS.find((d) => d.id === id)!
  const s = await import('../content/server')
  await register({
    displayName: `Demo student ${id}`,
    email: `demo-${id.toLowerCase()}-${Date.now()}@cforge.demo`,
    password: globalThis.crypto.randomUUID(),
    demo: { scenario: id, title: demo.title },
  })
  return demo.build(s, progress)
}
