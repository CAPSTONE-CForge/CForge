// Primary indicators (item 7): SCR, CAR, HLCR, ARC and RTA exactly as Table 22 defines them, on designed histories.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { primaryIndicators, recommend } from '../src/adaptive'
import { applyObjective, item, newStudent, secondTry, submit, submitTwice, wrongItemResponse } from './helpers'

const starter = (id: string) => ({ kind: 'code' as const, code: ACT[id].starter })
const pri = async (st: Awaited<ReturnType<typeof newStudent>>) => primaryIndicators(await st.model(), st.content)

describe('primary indicators (Table 22)', () => {
  it('SCR: completed ÷ attempted per module, independent and guided apart', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2') // independent, completed
    await st.s.tutor.hint({ activityId: '1.1-M2', level: 1 })
    await submit(st, '1.1-M2') // guided, completed
    await submit(st, '1.1-H1', starter('1.1-H1')) // independent, not completed
    const f = (await pri(st)).scr.find((r) => r.module === 'functions')!
    expect(f.all).toEqual({ n: 2, d: 3, pct: 67 })
    expect(f.independent).toEqual({ n: 1, d: 2, pct: 50 })
    expect(f.guided).toEqual({ n: 1, d: 1, pct: 100 })
    expect((await pri(st)).scr.find((r) => r.module === 'pointers')!.all.pct).toBeNull() // nothing attempted
  })
  it('a hint on a failed try makes the whole activity guided, even if the pass comes later without one', async () => {
    const st = await newStudent()
    await st.s.tutor.hint({ activityId: '1.1-E2', level: 1 })
    await submit(st, '1.1-E2', starter('1.1-E2'))
    await submit(st, '1.1-E2')
    const f = (await pri(st)).scr.find((r) => r.module === 'functions')!
    expect(f.guided).toEqual({ n: 1, d: 1, pct: 100 })
    expect(f.independent.d).toBe(0)
  })
  it('CAR: criteria met on the final submission of each activity; independent is the primary value', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2', starter('1.1-E2'))
    await submit(st, '1.1-E2') // final: everything met
    await submit(st, '1.1-H1', starter('1.1-H1')) // final: the starter
    const r = (await st.model()).attempts.at(-1)!
    const applicable = ACT['1.1-H1'].tests.length + ACT['1.1-H1'].checks.length
    const car = (await pri(st)).car.find((x) => x.objective === '1.1')!
    const e2 = ACT['1.1-E2'].tests.length + ACT['1.1-E2'].checks.length
    expect(car.independent).toEqual({ n: e2 + r.testsPassed + r.checksPassed, d: e2 + applicable, pct: Math.round(((e2 + r.testsPassed + r.checksPassed) / (e2 + applicable)) * 100) })
    expect(car.activities).toBe(2)
  })
  it('HLCR: Hard activities completed independently ÷ Hard activities attempted', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1')
    await submit(st, '1.1-H1')
    await submit(st, '1.1-H2', starter('1.1-H2'))
    expect((await pri(st)).hlcr).toEqual({ n: 1, d: 2, pct: 50 })
  })
  it('ARC: unsuccessful submissions on completed activities ÷ completed activities; identical repeats count once', async () => {
    const st = await newStudent()
    await submit(st, '1.1-E2', starter('1.1-E2'))
    await submit(st, '1.1-E2', starter('1.1-E2')) // identical: counted once
    await submit(st, '1.1-E2', secondTry(starter('1.1-E2')))
    await submit(st, '1.1-E2') // completed after 2 unsuccessful submissions
    await submit(st, '1.1-M2') // completed at once
    await submit(st, '1.1-H1', starter('1.1-H1')) // not completed: its failure does not count
    expect((await pri(st)).arc).toEqual({ unsuccessful: 2, completed: 2, value: 1 })
  })
  it('RTA: the interrupted challenge, resumed after reinforcement and completed independently', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5', '3.1', '2.1']) await applyObjective(st, so)
    await submitTwice(st, '2.2-E1', { kind: 'code', code: ACT['2.2-E1'].starter.replace('// Write the function call and store the previous score in a variable named old\n', '// Write the function call and store the previous score in a variable named old\n    int old = update(score);\n') })
    const rem = (await st.model()).remediation!
    await st.s.evaluation.evaluateItem({ itemId: rem.quickCheck.items[0], response: wrongItemResponse(item(rem.quickCheck.items[0])), remediationId: rem.id })
    expect((await pri(st)).rta.d).toBe(0) // not assigned until reinforcement is done
    for (let i = 0; i < 2; i++) await submit(st, recommend(await st.model(), st.content).activityId!)
    expect((await pri(st)).rta).toEqual({ n: 0, d: 1, pct: 0 })
    await submit(st, '2.2-E1')
    expect((await pri(st)).rta).toEqual({ n: 1, d: 1, pct: 100 })
  })
})
