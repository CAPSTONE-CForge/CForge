// Research data integrity in the grading service: what an attempt or an item answer is comes from the student's own log,
// never from the client; every recorded event carries its provenance and versions.
import { describe, expect, it } from 'vitest'
import { dispatch, Failure } from '../src/dispatch'
import { ACT } from '../src/content/bank'
import { ITEM } from '../src/content/items'
import { correctItemResponse, correctSubmission } from '../../../FRONTEND/tests/support/replay'

type Ev = { id: string; ts: string; type: string; payload: any }

/** A student whose events go through dispatch, as the backend would store them. */
function student() {
  const events: Ev[] = []
  let n = 0
  const store = (type: string, payload: any) => { const e = { id: `e${++n}`, ts: new Date(Date.UTC(2026, 11, 1, 0, 0, n)).toISOString(), type, payload }; events.push(e); return e }
  return {
    events,
    store,
    submit(activityId: string, extra: Record<string, unknown> = {}, submission = correctSubmission(ACT[activityId] as never)) {
      const r = dispatch('/evaluate', { request: { activityId, submission, ...extra }, events })
      store(r.type, r.payload)
      return r
    },
    answer(itemId: string, response: unknown, extra: Record<string, unknown> = {}) {
      const r = dispatch('/item', { request: { itemId, response, ...extra }, events })
      store(r.type, r.payload)
      return r
    },
  }
}
const refused = (fn: () => unknown) => { try { fn() } catch (e) { if (e instanceof Failure) return e } throw new Error('expected a refusal') }

describe('server-derived context and remediation', () => {
  it('ignores a forged context: a practice submission sent as "verification" is recorded as practice, with the claim kept for audit', () => {
    const st = student()
    const r = st.submit('1.1-E2', { context: 'verification' })
    expect(r.payload.context).toBe('practice')
    expect(r.payload.clientContext).toBe('verification')
  })
  it('ignores a remediation id that the student does not have', () => {
    const st = student()
    const r = st.submit('1.1-E2', { remediationId: 'rem-forged' })
    expect(r.payload.remediationId).toBeUndefined()
  })
  it('still refuses a locked activity', () => {
    const st = student()
    expect(refused(() => st.submit('3.1-E1')).status).toBe(403)
  })
})

describe('skill-check and quick-check answers', () => {
  const diag = Object.values(ITEM).find((i) => i.purpose === 'diagnostic')!
  it('accepts one answer per item per run and refuses a second one', () => {
    const st = student()
    const first = st.answer(diag.id, { kind: 'skip' })
    expect(first.type).toBe('diagnostic_response')
    expect(first.payload.run).toBe(1)
    expect(refused(() => st.answer(diag.id, correctItemResponse(diag as never))).code).toBe('ALREADY_ANSWERED')
  })
  it('refuses answers after the skill check is finished, and numbers the run after a retake', () => {
    const st = student()
    st.store('diagnostic_completed', {})
    expect(refused(() => st.answer(diag.id, { kind: 'skip' })).code).toBe('DIAGNOSTIC_COMPLETED')
    st.store('diagnostic_reset', {})
    expect(st.answer(diag.id, { kind: 'skip' }).payload.run).toBe(2)
  })
  it('refuses a quick-check item when no quick check is open, whatever remediation id the client sends', () => {
    const st = student()
    const qc = Object.values(ITEM).find((i) => i.purpose === 'quickcheck')!
    expect(refused(() => st.answer(qc.id, correctItemResponse(qc as never), { remediationId: 'rem-forged' })).status).toBe(403)
  })
})

describe('an open quick check (Scenario C)', () => {
  it('records the answer under the server’s remediation, not the one the client names', () => {
    const st = student()
    for (const o of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) for (const lvl of ['M1', 'M2']) st.submit(`${o}-${lvl}`)
    const mark = '// Write the function call and store the previous score in a variable named old\n'
    const wrong = (note: string) => ({ kind: 'code', code: (ACT['2.2-E1'] as { starter: string }).starter.replace(mark, `${mark}    int old = update(score);${note}\n`) })
    st.submit('2.2-E1', {}, wrong('') as never)
    const second = st.submit('2.2-E1', {}, wrong(' // second try') as never)
    expect(second.payload.context).toBe('practice')
    const qc = Object.values(ITEM).find((i) => i.subSkills.includes('3.1.address-of') && i.purpose === 'quickcheck')!
    const r = st.answer(qc.id, correctItemResponse(qc as never), { remediationId: 'rem-forged' })
    expect(r.type).toBe('quickcheck_response')
    expect(r.payload.remediationId).toMatch(/^rem-/)
    expect(r.payload.remediationId).not.toBe('rem-forged')
  })
})

describe('provenance', () => {
  it('stamps server events with versions and names the client-supplied fields', () => {
    const st = student()
    const r = st.submit('1.1-E2', { activeMs: 5000, clientSubmittedAt: '2026-12-01T00:00:00.000Z' })
    expect(r.payload.provenance.reportedBy).toBe('server')
    expect(r.payload.provenance.clientFields).toEqual(['clientSubmittedAt', 'responseMs'])
    expect(Object.keys(r.payload.provenance.versions).sort()).toEqual(['content', 'engine', 'model', 'release', 'software', 'thresholds'])
  })
  it('exposes the version stamp for the backend to put on client-reported events', () => {
    expect(dispatch('/versions', {}).engine).toMatch(/^engine-/)
  })
})

describe('reserved verification activities (FR-IV-02, D4)', () => {
  it('serves a reserved activity only while it counts toward verification; the catalogue withholds its title', () => {
    const st = student()
    const catalog = dispatch('/catalog', {})
    const entry = catalog.activities.find((a: { id: string }) => a.id === '1.1-H1')
    expect(entry).toMatchObject({ reserved: true, scenario: '' })
    expect(entry.title).not.toBe(ACT['1.1-H1'].title)
    expect(refused(() => dispatch('/activity', { id: '1.1-H1', events: st.events }))).toMatchObject({ status: 403, details: { reason: 'RESERVED_FOR_VERIFICATION' } })
    expect(dispatch('/activity', { id: '1.1-H2', events: st.events }).id).toBe('1.1-H2') // ordinary Hard practice
    // a forged "verification" context does not open it either
    expect(refused(() => st.submit('1.1-H1', { context: 'verification' }))).toMatchObject({ status: 403 })
    st.submit('1.1-M1')
    st.submit('1.1-M2') // Applying Independently: verification offered (R8)
    expect(dispatch('/activity', { id: '1.1-H1', events: st.events }).title).toBe(ACT['1.1-H1'].title)
    expect(st.submit('1.1-H1').payload.context).toBe('verification')
  })
  it('publishes the 207-activity initial release only; unreleased bank activities are unknown (proposal 7.2.4)', () => {
    const st = student()
    const catalog = dispatch('/catalog', {})
    expect(catalog.activities).toHaveLength(207)
    expect(catalog.activities.some((a: { id: string }) => a.id === '1.1-E4' || a.id === '1.1-H5')).toBe(false)
    expect(refused(() => dispatch('/activity', { id: '1.1-E4', events: st.events }))).toMatchObject({ status: 404 })
    expect(refused(() => st.submit('1.1-E4'))).toMatchObject({ status: 404 })
    expect(dispatch('/versions', {}).release).toMatch(/^initial-207-/)
  })
  it('FR-EXE-09: a submission that loops forever is recorded as unsuccessful with the timeout flag', () => {
    const st = student()
    const code = ACT['1.1-E2'].ref.replace('int main(void) {', 'int main(void) {\n    while (1) { }')
    const r = st.submit('1.1-E2', {}, { kind: 'code', code } as never)
    expect(r.payload).toMatchObject({ passed: false, timedOut: true })
  })
  it('stamps the Appendix B dependency model version', () => {
    expect(dispatch('/versions', {}).model).toMatch(/^pdm-appendixB-/)
  })
})

describe('Hard activities: no AI service, one predefined hint on Hard Task 1', () => {
  it('Hard Task 1 gives its predefined Level 1 hint with no AI context; higher levels and tutor questions are refused', () => {
    const r = dispatch('/hint', { request: { activityId: '1.1-H2', level: 1 }, events: [] })
    expect(r.hint.level).toBe(1)
    expect(r.hint.text.length).toBeGreaterThan(0)
    expect(r.aiContext).toBe('')
    for (const level of [2, 3]) expect(() => dispatch('/hint', { request: { activityId: '1.1-H2', level }, events: [] })).toThrow(Failure)
    expect(() => dispatch('/ask', { request: { activityId: '1.1-H2', question: 'why' }, events: [] })).toThrow(Failure)
    // Easy and Medium still prepare a context for the AI service
    expect(dispatch('/hint', { request: { activityId: '1.1-E1', level: 1 }, events: [] }).aiContext).toMatch(/^Hint level 1: /)
  })

  it('every released Hard Task 1 has a predefined Level 1 hint', async () => {
    const { HARD_SELECTION } = await import('../src/content/release')
    const { activityHints } = await import('../src/content/server')
    const practice = Object.values(HARD_SELECTION).map((s) => s.practice)
    expect(practice).toHaveLength(23)
    for (const id of practice) expect((activityHints(ACT[id] as never)[0] ?? '').trim().length, id).toBeGreaterThan(0)
  })
})

describe('server visualization (Phase 7)', () => {
  it('runs only the supplied C program with deterministic output and steps', () => {
    const r = dispatch('/visualize', { request: { activityId: '1.1-E2', code: '#include <stdio.h>\nint main(void) { int x=2; printf("%d", x); return 0; }' }, events: [] })
    expect(r.output).toBe('2')
    expect(r.steps.length).toBeGreaterThan(0)
    expect(r.errors).toEqual([])
  })
  it('refuses a locked or Hard activity and oversized code', () => {
    const run = (activityId: string, code = 'int main(void) { return 0; }') => dispatch('/visualize', { request: { activityId, code }, events: [] })
    expect(refused(() => run('3.1-E1')).status).toBe(403)
    expect(refused(() => run('1.1-H2')).status).toBe(403)
    expect(refused(() => run('1.1-E2', 'x'.repeat(20001))).status).toBe(422)
  })
})
