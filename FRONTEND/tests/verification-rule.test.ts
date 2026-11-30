// Independent Competency Verification (item 4b; proposal Table 17, Evaluation D, R8): two unseen activities, at least one Hard
// (both Hard for integrated objectives), completed independently, CAR at least 70%, at most three evaluated submissions each.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { activityAccess, learningPath } from '../src/adaptive'
import { applyObjective, newStudent, secondTry, submit } from './helpers'

const starter = (id: string) => ({ kind: 'code' as const, code: ACT[id].starter })
type St = Awaited<ReturnType<typeof newStudent>>
const status = async (st: St, o: string) => (await st.model()).objectives[o as '1.1'].status
const open = (st: St, activityId: string) => st.s.progress.append([{ type: 'activity_opened', payload: { activityId } }])

describe('verification', () => {
  it('is offered at Applying Independently; two unseen activities, one Hard, give Demonstrated', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1') // M1 + M2
    let m = await st.model()
    expect(m.objectives['1.1'].status).toBe('applying')
    expect(m.objectives['1.1'].verification.offeredAt).toBeTruthy()
    // offered (R8), but R1 still ranks the unassessed 1.2 first; the path says verification is open
    expect(learningPath(m, st.content).find((p) => p.objective === '1.1')!.reason).toMatch(/^Verification offered/)
    expect(activityAccess(m, st.content, '1.1-H1').context).toBe('verification')
    expect(activityAccess(m, st.content, '1.1-E2').context).toBe('practice') // Easy never verifies
    await submit(st, '1.1-M3')
    expect(await status(st, '1.1')).toBe('applying') // no Hard yet
    await submit(st, '1.1-H1')
    m = await st.model()
    expect(m.objectives['1.1'].status).toBe('demonstrated')
    expect(m.objectives['1.1'].verification.activities.sort()).toEqual(['1.1-H1', '1.1-M3'])
  })
  it('an activity seen before the offer does not count', async () => {
    const st = await newStudent()
    await open(st, '1.1-H1')
    await applyObjective(st, '1.1')
    expect(activityAccess(await st.model(), st.content, '1.1-H1').context).toBe('practice')
    await submit(st, '1.1-H1')
    await submit(st, '1.1-M3')
    expect(await status(st, '1.1')).toBe('applying')
    await submit(st, '1.1-H2')
    expect(await status(st, '1.1')).toBe('demonstrated')
  })
  it('more than three evaluated submissions, or any help, and the activity does not count', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1')
    const bad = starter('1.1-H1')
    await submit(st, '1.1-H1', bad)
    await submit(st, '1.1-H1', secondTry(bad))
    await submit(st, '1.1-H1', secondTry(secondTry(bad)))
    expect(activityAccess(await st.model(), st.content, '1.1-H1').context).toBe('practice') // three tries used
    await submit(st, '1.1-H1') // fourth: passed, but too late for verification
    await st.s.progress.append([{ type: 'assist', payload: { activityId: '1.1-M3', kind: 'reference', source: 'student' } }])
    await submit(st, '1.1-M3') // passed with help
    expect(await status(st, '1.1')).toBe('applying')
    await submit(st, '1.1-H2')
    await submit(st, '1.1-H3')
    expect(await status(st, '1.1')).toBe('demonstrated')
  })
  it('identical resubmissions are counted once toward the three', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1')
    const bad = starter('1.1-H1')
    for (let i = 0; i < 3; i++) await submit(st, '1.1-H1', bad) // one evaluated submission, repeated
    expect(activityAccess(await st.model(), st.content, '1.1-H1').context).toBe('verification')
    await submit(st, '1.1-H1')
    await submit(st, '1.1-M3')
    expect(await status(st, '1.1')).toBe('demonstrated')
  })
  it('an integrated objective needs both verification activities at Hard', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5']) await applyObjective(st, so)
    await applyObjective(st, '1.7')
    expect(await status(st, '1.7')).toBe('applying')
    expect(activityAccess(await st.model(), st.content, '1.7-M3').context).toBe('practice')
    await submit(st, '1.7-M3')
    await submit(st, '1.7-H1')
    expect(await status(st, '1.7')).toBe('applying')
    await submit(st, '1.7-H2')
    expect(await status(st, '1.7')).toBe('demonstrated')
  })
})
