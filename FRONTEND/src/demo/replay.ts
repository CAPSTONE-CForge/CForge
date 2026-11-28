// The correct submission for an activity: what "passing it" means when demos or tests replay real work.
// Needs the internal content (reference solutions), so it is only usable where that content is loaded.
import type { Submission } from '../services/api/types'
import type { Activity } from '../content/dsl'
import { referenceRun } from '../engine/grading/evaluate'

export function correctSubmission(a: Activity): Submission {
  if (a.kind === 'trace') return { kind: 'trace', lines: referenceRun(a).output.replace(/\n+$/, '').split('\n') }
  if (a.kind === 'build') return { kind: 'build', tokens: a.build!.answer }
  if (a.kind === 'memory') return { kind: 'memory', cells: Object.fromEntries(a.memory!.cells.map((c) => [c.name, c.answer])) }
  return { kind: 'code', code: a.ref }
}
