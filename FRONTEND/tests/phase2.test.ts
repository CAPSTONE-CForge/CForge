// Phase 2 (adaptive correctness): the Appendix B dependency model, Table A-2 transitions, R3, R5, R6, the reserved
// verification pool and the prerequisite-aware skill check, exercised through the real services, grader and engine.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { OBJECTIVES, SEQUENCE } from '../src/content/objectives'
import { RESERVED_IDS, RESERVED_PER_OBJECTIVE } from '../src/content/verificationPool'
import { MODEL_VERSION, activityAccess, diagnosticWithheld, isUnlocked, moduleUnlocked, practicePool, recommend, reinforcementPath, versionStamp } from '../src/adaptive'
import type { Submission } from '../src/services/api/types'
import { answerDiagnostic, applyObjective, correctItemResponse, item, newStudent, secondTry, submit, submitTwice, wrongItemResponse, type Student } from './helpers'
import { ITEM } from '../src/content/items'

const status = async (st: Student, so: string) => (await st.model()).objectives[so as '1.1'].status
const starter = (id: string): Submission => ({ kind: 'code', code: ACT[id].starter })
const C_CODE = (code: string) => ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', `// Write the function call and store the previous score in a variable named old\n    ${code}\n`)

/** SRS Appendix B, as written: genuine prerequisites (G) and sequencing gates (S). */
const APPENDIX_B: Record<string, [string[], string[]]> = {
  '1.1': [[], []], '1.2': [['1.1'], []], '1.3': [['1.1'], ['1.2']], '1.4': [['1.2', '1.3'], []], '1.5': [['1.3'], []],
  '1.6': [['1.3', '1.4', '1.5'], []], '1.7': [['1.2', '1.3', '1.4', '1.5'], []], '1.8': [['1.3', '1.4', '1.5'], []],
  '3.1': [[], ['1.3', '1.5']], '3.2': [['3.1'], []], '3.3': [['3.1', '1.4'], ['3.2']], '3.4': [['3.1'], ['3.3']],
  '3.5': [['3.1', '3.2', '3.3', '1.5'], []], '3.6': [['3.2', '3.3'], []], '3.7': [['3.3', '1.5'], ['3.5']],
  '2.1': [['1.3', '1.5'], ['3.1']], '2.2': [['2.1', '3.1'], []], '2.3': [['2.2'], []], '2.4': [['2.1', '3.2'], []],
  '2.5': [['2.2'], []], '2.6': [['1.1', '2.1', '3.1'], []], '2.7': [['2.2', '2.4'], ['2.3', '2.5']], '2.8': [['2.2', '1.1'], []],
}

describe('Prerequisite Dependency Model (FR-PDM-01 to -09)', () => {
  it('encodes Appendix B exactly, with all gates enabled by default', () => {
    expect(OBJECTIVES).toHaveLength(23)
    for (const o of OBJECTIVES) {
      expect([[...o.genuine].sort(), [...o.gates].sort()], o.id).toEqual([[...APPENDIX_B[o.id][0]].sort(), [...APPENDIX_B[o.id][1]].sort()])
      expect(o.prereqs.sort(), o.id).toEqual([...o.genuine, ...o.gates].sort())
    }
  })
  it('is acyclic: every prerequisite comes earlier in the sequence (FR-PDM-02)', () => {
    for (const o of OBJECTIVES) for (const p of o.prereqs) expect(SEQUENCE.indexOf(p), `${o.id} ← ${p}`).toBeLessThan(SEQUENCE.indexOf(o.id))
  })
  it('stamps the model version on every server-recorded event (FR-PDM-09)', async () => {
    expect(MODEL_VERSION).toMatch(/^pdm-appendixB-/)
    expect(versionStamp().model).toBe(MODEL_VERSION)
    const st = await newStudent()
    await submit(st, '1.1-E2')
    const ev = (await st.s.progress.events()).find((e) => e.type === 'attempt')!
    expect((ev.payload as { provenance?: { versions?: { model?: string } } }).provenance?.versions?.model).toBe(MODEL_VERSION)
  })
  it('opens SO 3.1 on its sequencing gates alone, and Pointers with it (R9, FR-PDM-05, FR-PDM-06)', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3']) await applyObjective(st, so)
    let m = await st.model()
    expect(isUnlocked(m, st.content, '3.1')).toBe(false) // gate 1.5 not satisfied
    expect(moduleUnlocked(m, st.content, 'pointers')).toBe(false)
    await applyObjective(st, '1.5')
    m = await st.model()
    expect(isUnlocked(m, st.content, '3.1')).toBe(true)
    expect(moduleUnlocked(m, st.content, 'pointers')).toBe(true)
    expect(isUnlocked(m, st.content, '1.4')).toBe(true) // G 1.2, 1.3
    expect(isUnlocked(m, st.content, '1.6')).toBe(false) // G 1.4 still missing
  })
  it('a gate is satisfied by the skill-check fast-track flag only when the release enables it (FR-PDM-04; default off)', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1')
    await answerDiagnostic(st, { '1.2': 'right' })
    const m = await st.model()
    expect(m.objectives['1.2'].verification.fastTrack).toBe(true)
    expect(isUnlocked(m, st.content, '1.3')).toBe(false) // default: diagnostic evidence alone does not satisfy gate 1.2
    expect(isUnlocked(m, { ...st.content, gatesByDiagnosticFastTrack: true }, '1.3')).toBe(true)
    expect(isUnlocked(m, { ...st.content, gatesByDiagnosticFastTrack: true }, '1.4')).toBe(false) // never a genuine prerequisite
  })
})

describe('reserved verification pool (FR-IV-02, D4)', () => {
  it('reserves two Hard activities per objective, none of them in any reinforcement pool', async () => {
    const st = await newStudent()
    expect(RESERVED_IDS.size).toBe(23 * RESERVED_PER_OBJECTIVE)
    for (const id of RESERVED_IDS) expect(ACT[id].diff).toBe('hard')
    for (const s of Object.keys(st.content.subSkills)) {
      for (const o of SEQUENCE) {
        const p = practicePool(st.content, s, o)
        expect([...p.own, ...p.contextual].some((a) => a.reserved), `${s} in ${o}`).toBe(false)
      }
    }
  })
  it('the server refuses a submission on a reserved activity before verification is offered', async () => {
    const st = await newStudent()
    await expect(st.s.evaluation.evaluate({ activityId: '1.1-H1', submission: { kind: 'code', code: ACT['1.1-H1'].ref }, context: 'verification' })).rejects.toMatchObject({ status: 403, details: { reason: 'ACTIVITY_LOCKED' } })
  })
})

describe('difficulty rules (R3, R5)', () => {
  it('R3: two independent successes on the same activity do not raise the level; on distinct activities they do', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2')
    await submit(st, '1.1-E2', secondTry({ kind: 'code', code: ACT['1.1-E2'].ref }))
    expect((await st.model()).objectives['1.1'].recommendedDifficulty).toBe('easy')
    await submit(st, '1.1-E3')
    const m = await st.model()
    expect(m.objectives['1.1'].recommendedDifficulty).toBe('medium')
    expect(m.decisions.find((d) => d.kind === 'increase_difficulty')!.reason).toMatch(/different easy activities.*\(R3\)/)
  })
  it('R5 (a): three unsuccessful submissions on one activity without improvement lower the level; two do not', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2')
    await submit(st, '1.1-E3')
    expect((await st.model()).objectives['1.1'].recommendedDifficulty).toBe('medium')
    await submit(st, '1.1-M2', starter('1.1-M2'))
    await submit(st, '1.1-M2', secondTry(starter('1.1-M2')))
    expect((await st.model()).objectives['1.1'].recommendedDifficulty).toBe('medium') // one activity, two submissions
    await submit(st, '1.1-M2', secondTry(secondTry(starter('1.1-M2'))))
    const m = await st.model()
    expect(m.objectives['1.1'].recommendedDifficulty).toBe('easy')
    expect(m.decisions.find((d) => d.kind === 'easier_activities')!.reason).toMatch(/three unsuccessful submissions on .* without improvement .*\(R5\)/i)
  })
  it('R5 at Easy: two unsuccessful Easy activities recommend the laboratory', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E1', { kind: 'trace', lines: ['x'] })
    await submit(st, '1.1-E3', { kind: 'build', tokens: [] })
    const m = await st.model()
    expect(m.objectives['1.1'].recommendedDifficulty).toBe('easy')
    expect(m.objectives['1.1'].playground).toMatchObject({ module: 'functions', experiment: 'proto' })
    expect(m.decisions.some((d) => d.kind === 'interactive_demo' && /\(R5\)/.test(d.reason))).toBe(true)
    expect(recommend(m, st.content).kind).toBe('playground')
  })
})

describe('remediation and reinforcement (R6, FR-CPR-05, FR-RM-11)', () => {
  async function confirmedC() {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
    await submitTwice(st, '2.2-E1', { kind: 'code', code: C_CODE('int old = update(score);') })
    const rem = (await st.model()).remediation!
    await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
    return st
  }
  it('R6: the same misconception signature in two submissions within the objective gives an additional explanation', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
    await submit(st, '2.2-E1', { kind: 'code', code: C_CODE('int old = update(score);') })
    expect((await st.model()).decisions.some((d) => d.kind === 'explain_concept' && /\(R6\)/.test(d.reason))).toBe(false)
    await submit(st, '2.2-E1', { kind: 'code', code: C_CODE('int old = update(score); // again') })
    expect((await st.model()).decisions.filter((d) => d.kind === 'explain_concept' && /\(R6\)/.test(d.reason))).toHaveLength(1)
  })
  it('a resumption solved with guidance ends the remediation, but the objective needs an unseen independent success', async () => {
    const st = await confirmedC()
    for (let i = 0; i < 2; i++) await submit(st, recommend(await st.model(), st.content).activityId!)
    expect((await st.model()).remediation!.stage).toBe('resume')
    await st.s.tutor.hint({ activityId: '2.2-E1', level: 1 })
    await submit(st, '2.2-E1')
    let m = await st.model()
    expect(m.remediation).toBeNull()
    expect(m.remediations.at(-1)!.outcome).toMatch(/with guidance/)
    expect(m.decisions.some((d) => d.kind === 'integration_confirmed')).toBe(false)
    expect(m.objectives['3.1'].status).toBe('needs_reinforcement')
    expect(isUnlocked(m, st.content, '2.2')).toBe(false)
    const fresh = st.content.byObjective['3.1'].find((a) => !a.reserved && a.difficulty === 'easy' && !m.firstSeen.has(a.id))!
    await submit(st, fresh.id)
    m = await st.model()
    expect(m.objectives['3.1'].status).toBe('applying')
    expect(isUnlocked(m, st.content, '2.2')).toBe(true)
  })
  it('reinforcement paths never offer a reserved activity', async () => {
    const st = await confirmedC()
    expect(reinforcementPath(await st.model(), st.content, true).some((a) => a.reserved)).toBe(false)
  })
})

describe('skill check (FR-DIAG-04, FR-DIAG-07)', () => {
  it('does not present the items of an objective whose genuine prerequisite was failed in the run; the server refuses them', async () => {
    const st = await newStudent()
    for (const it of Object.values(ITEM).filter((i) => i.purpose === 'diagnostic' && i.so === '1.1')) await st.s.evaluation.evaluateItem({ itemId: it.id, response: wrongItemResponse(it) })
    const m = await st.model()
    const withheld = diagnosticWithheld(m, st.content)
    expect([...withheld].sort()).toEqual(['1.2', '1.3', '2.6', '2.8']) // every objective with G 1.1 (2.8 has no items)
    const it12 = Object.values(ITEM).find((i) => i.purpose === 'diagnostic' && i.so === '1.2')!
    await expect(st.s.evaluation.evaluateItem({ itemId: it12.id, response: correctItemResponse(it12) })).rejects.toMatchObject({ status: 403, code: 'DIAGNOSTIC_ITEM_WITHHELD' })
    // not transitive: 1.4 (G 1.2, 1.3) is presented, because neither of its prerequisites was failed
    expect(withheld.has('1.4')).toBe(false)
    expect(m.objectives['1.2'].status).toBe('not_assessed')
  })
  it('sets the fast-track flag only when every item is correct across at least two formats', async () => {
    const st = await newStudent()
    await answerDiagnostic(st, { '1.1': 'right', '1.5': 'right' })
    const m = await st.model()
    expect(m.objectives['1.1'].diagnostic?.strong).toBe(true) // build + order
    expect(m.objectives['1.5'].diagnostic?.strong).toBe(false) // memory items only
    expect(m.objectives['1.5'].verification.fastTrack).toBe(false)
  })
})

describe('access to a reserved activity follows verification', () => {
  it('is read-only after it stops counting', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1')
    await submit(st, '1.1-H1')
    await submit(st, '1.1-H3')
    const m = await st.model()
    expect(m.objectives['1.1'].status).toBe('demonstrated')
    expect(activityAccess(m, st.content, '1.1-H1')).toMatchObject({ allowed: true, readOnly: true })
  })
})
