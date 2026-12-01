// The correct submission for an activity: what "passing it" means when tests replay real work.
// Needs the internal content (reference solutions), so it is only usable where that content is loaded.
import type { Submission } from '../../src/services/api/types'
import type { Activity } from '../../src/content/dsl'
import { referenceRun } from '../../src/engine/grading/evaluate'
import type { ItemResponse } from '../../src/services/api/types'
import type { Item } from '../../src/content/items'

export function correctSubmission(a: Activity): Submission {
  if (a.kind === 'trace') return { kind: 'trace', lines: referenceRun(a).output.replace(/\n+$/, '').split('\n') }
  if (a.kind === 'build') return { kind: 'build', tokens: a.build!.answer }
  if (a.kind === 'memory') return { kind: 'memory', cells: Object.fromEntries(a.memory!.cells.map((c) => [c.name, c.answer])) }
  return { kind: 'code', code: a.ref }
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
