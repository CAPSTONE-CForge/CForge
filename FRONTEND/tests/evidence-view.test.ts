import { describe, expect, it } from 'vitest'
import type { Change } from '../src/adaptive/evidence'
import { delta, groupByObjective, isMove, outcome, partsOf, shortLine, summary } from '../src/adaptive/evidenceView'
import type { Decision } from '../src/adaptive/types'
import type { ObjectiveId } from '../src/services/api/types'

const at = (i: number) => new Date(Date.UTC(2026, 11, 1, 9, i)).toISOString()
const ch = (i: number, o: string, extra: Partial<Change> = {}): Change => ({ ts: at(i), objective: o as ObjectiveId, kinds: ['easier_activities'], reasons: [], before: null, after: null, ...extra })
const dec = (i: number, kind: Decision['kind'], o: string, reason: string) => ({ ts: at(i), kind, objective: o, reason }) as Decision

describe('result word', () => {
  it('improved only when the pass rate after is higher; same or lower is not improved yet', () => {
    expect(outcome(ch(1, '1.1', { before: { n: 1, d: 3 }, after: { n: 2, d: 3 } }))).toBe('improved')
    expect(outcome(ch(1, '1.1', { before: { n: 2, d: 3 }, after: { n: 2, d: 3 } }))).toBe('not_yet')
    expect(outcome(ch(1, '1.1', { before: { n: 3, d: 3 }, after: { n: 1, d: 3 } }))).toBe('not_yet')
    expect(outcome(ch(1, '1.1', { before: { n: 1, d: 3 }, after: { n: 1, d: 2 } }))).toBe('improved') // rates, not raw counts
  })
  it('kept passing when every submission passed on both sides', () => {
    expect(outcome(ch(1, '1.1', { before: { n: 2, d: 2 }, after: { n: 2, d: 2 } }))).toBe('kept')
    expect(outcome(ch(1, '1.1', { before: { n: 2, d: 2 }, after: { n: 3, d: 3 } }))).toBe('kept')
    expect(outcome(ch(1, '1.1', { before: { n: 2, d: 3 }, after: { n: 3, d: 3 } }))).toBe('improved')
  })
  it('too early to tell when a side has too few submissions', () => {
    expect(outcome(ch(1, '1.1', { before: { n: 1, d: 3 } }))).toBe('too_early')
    expect(outcome(ch(1, '1.1', { after: { n: 3, d: 3 } }))).toBe('too_early')
  })
  it('a harder level stays too early until later has data, then compares within the new level only', () => {
    const harder = (later: Change['after']) => ch(1, '1.4', { kinds: ['increase_difficulty'], before: { n: 3, d: 3 }, after: { n: 3, d: 3 }, harder: { from: 'easy', to: 'medium', after: { n: 1, d: 3 }, later } })
    expect(outcome(harder(null))).toBe('too_early')
    expect(outcome(harder({ n: 2, d: 3 }))).toBe('improved') // 1 of 3 at Medium, then 2 of 3; the Easy side is not compared
    expect(outcome(harder({ n: 1, d: 3 }))).toBe('not_yet')
  })
})

describe('status changes are results', () => {
  const st = (from: string, to: string, extra: Partial<Change> = {}) => ch(1, '1.1', { kinds: ['status_change'], reasons: [`SO 1.1 Declaration: ${from} → ${to} (independent success).`], before: { n: 2, d: 2 }, after: { n: 2, d: 2 }, ...extra })
  it('a row that is only a status change moved up or down, by the order of the statuses', () => {
    expect(outcome(st('Not Assessed', 'Applying Independently'))).toBe('up')
    expect(outcome(st('Applying Independently', 'Developing'))).toBe('down')
    expect(outcome(st('Demonstrated Competency', 'Needs Reinforcement'))).toBe('down') // entering Needs Reinforcement is down
    expect(outcome(st('Needs Reinforcement', 'Applying Independently'))).toBe('up')
  })
  it('a row with an intervention and a status change keeps the verdict on the intervention', () => {
    const c = st('Not Assessed', 'Developing', { kinds: ['easier_activities', 'status_change'], before: { n: 0, d: 3 }, after: { n: 2, d: 3 } })
    expect(outcome(c)).toBe('improved')
    expect(isMove(outcome(c))).toBe(false) // its before/after counts stay
  })
  it('only a status change on its own hides its before/after counts', () => {
    expect([outcome(st('Not Assessed', 'Developing')), outcome(st('Developing', 'Needs Reinforcement'))].map(isMove)).toEqual([true, true])
    expect(['improved', 'kept', 'not_yet', 'too_early'].map((o) => isMove(o as Parameters<typeof isMove>[0]))).toEqual([false, false, false, false])
  })
  it('the summary counts moved up and moved down apart from the verdicts', () => {
    expect(summary([st('Not Assessed', 'Developing'), st('Developing', 'Needs Reinforcement'), ch(2, '1.2', { before: { n: 2, d: 2 }, after: { n: 2, d: 2 } })]))
      .toBe('3 changes on 2 objectives: 1 kept passing, 1 moved up, 1 moved down.')
  })
})

describe('summary and groups', () => {
  const list = [ch(5, '1.4', { before: { n: 1, d: 3 }, after: { n: 3, d: 3 } }), ch(4, '1.3'), ch(3, '1.4', { before: { n: 2, d: 3 }, after: { n: 1, d: 3 } }), ch(2, '1.4')]
  it('one sentence with the counts, leaving out a result with none', () => {
    expect(summary(list)).toBe('4 changes on 2 objectives: 1 improved, 1 not yet improved, 2 too early to tell.')
    expect(summary([ch(1, '1.1')])).toBe('1 change on 1 objective: 1 too early to tell.')
  })
  it('groups by objective, each once, in the order of their newest change; changes stay newest first', () => {
    expect(groupByObjective(list).map((g) => [g.objective, g.changes.map((c) => c.ts)])).toEqual([['1.4', [at(5), at(3), at(2)]], ['1.3', [at(4)]]])
  })
})

describe('parts and short lines', () => {
  const decisions = [
    dec(1, 'explain_concept', '1.4', 'The same mistake about “returns a value on every path” appeared in two of your submissions, so an additional explanation of it is shown (R6).'),
    dec(1, 'easier_activities', '1.4', '2 medium activities in a row not completed on SO 1.4 Return Values → recommending easy activities with more guidance (R5).'),
    dec(1, 'interactive_demo', '1.4', 'An interactive demonstration in the laboratory is recommended for SO 1.4 Return Values.'),
    dec(1, 'status_change', '1.4', 'SO 1.4 Return Values: Not Assessed → Developing (independent success).'),
    dec(2, 'explain_concept', '1.4', 'Another moment (R9).'),
  ]
  const c = ch(1, '1.4', { kinds: ['explain_concept', 'easier_activities', 'interactive_demo', 'status_change'] })
  const parts = partsOf(c, decisions)
  it('each change type keeps its own rule, read from its own reason; a reason without one has none', () => {
    expect(parts.map((p) => [p.label, p.rule])).toEqual([['Extra explanation', 'R6'], ['Easier activities', 'R5'], ['Lab recommended', null], ['Status change', null]])
  })
  it('one plain line per type, with exact status names', () => {
    expect(parts.map((p) => shortLine(p, c))).toEqual([
      'An extra explanation of “returns a value on every path” was shown.',
      'The next activities are Easy, with more guidance.',
      'A lab was recommended.',
      'Now Developing, was Not Assessed.',
    ])
  })
  it('less help has its own line and the normal verdict', () => {
    const r = ch(1, '1.1', { kinds: ['reduce_assistance'], before: { n: 1, d: 3 }, after: { n: 3, d: 3 } })
    const [p] = partsOf(r, [{ ...dec(1, 'reduce_assistance', '1.1', 'Passed “Area” with a level 2 hint, so …'), activityId: '1.1-E1' } as Decision])
    expect([p.label, shortLine(p, r), outcome(r)]).toEqual(['Less help', 'The next activity allows less help.', 'improved'])
  })
  it('a harder level names the new level', () => {
    const h = ch(1, '1.4', { kinds: ['increase_difficulty'], harder: { from: 'easy', to: 'medium', after: null, later: null } })
    expect(shortLine(partsOf(h, [dec(1, 'increase_difficulty', '1.4', '2 independent successes … → increasing difficulty to medium (R3).')])[0], h)).toBe('The next activities moved up to Medium.')
  })
})

describe('first 10 vs last 10 change', () => {
  it('a count difference when the totals match, percentage points when they do not', () => {
    expect(delta({ n: 5, d: 10 }, { n: 9, d: 10 })).toBe('+4')
    expect(delta({ n: 10, d: 10 }, { n: 9, d: 10 })).toBe('−1')
    expect(delta({ n: 4, d: 10 }, { n: 4, d: 10 })).toBe('No change')
    expect(delta({ n: 5, d: 10 }, { n: 2, d: 5 })).toBe('−10 points')
  })
})
