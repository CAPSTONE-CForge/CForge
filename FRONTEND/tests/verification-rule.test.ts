// Independent Competency Verification (SRS FR-IV-01 to FR-IV-08; proposal Table 17, R8; decision D4): two unseen activities
// from the objective's reserved verification-eligible Hard activities, completed independently, CAR at least 70%, at most
// three evaluated submissions each. Reserved activities never appear in ordinary practice. With two reserved activities
// per objective (Hard Tasks 2 and 3, HARD_SELECTION in content/release.ts; for SO 1.1 they are H1 and H3, and H2 is the
// practice task), any failed verification try exhausts the pool: verification is then deferred and recorded, never waived.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/content/bank'
import { activityAccess, learningPath, pickActivity, recommend } from '../src/adaptive'
import { applyObjective, newStudent, secondTry, submit } from './helpers'

const starter = (id: string) => ({ kind: 'code' as const, code: ACT[id].starter })
type St = Awaited<ReturnType<typeof newStudent>>
const status = async (st: St, o: string) => (await st.model()).objectives[o as '1.1'].status
const open = (st: St, activityId: string) => st.s.progress.append([{ type: 'activity_opened', payload: { activityId } }])
const reasons = async (st: St) => (await st.model()).decisions.filter((d) => d.kind === 'verification').map((d) => d.reason)

describe('verification', () => {
  it('is offered at Applying Independently; the two reserved Hard activities, unseen, give Demonstrated', async () => {
    const st = await newStudent()
    let m = await st.model()
    expect(activityAccess(m, st.content, '1.1-H1').allowed).toBe(false) // reserved: closed before the offer
    await applyObjective(st, '1.1') // M1 + M2
    m = await st.model()
    expect(m.objectives['1.1'].status).toBe('applying')
    expect(m.objectives['1.1'].verification.offeredAt).toBeTruthy()
    // offered (R8), but R1 still ranks the unassessed 1.2 first; the path says verification is open
    expect(learningPath(m, st.content).find((p) => p.objective === '1.1')!.reason).toMatch(/^Verification offered/)
    expect(activityAccess(m, st.content, '1.1-H1').context).toBe('verification')
    expect(activityAccess(m, st.content, '1.1-H2').context).toBe('practice') // not reserved: ordinary Hard practice
    expect(activityAccess(m, st.content, '1.1-M3').context).toBe('practice')
    await submit(st, '1.1-M3')
    await submit(st, '1.1-H2')
    expect(await status(st, '1.1')).toBe('applying') // practice activities never verify
    await submit(st, '1.1-H1')
    expect(await status(st, '1.1')).toBe('applying') // one of two
    await submit(st, '1.1-H3')
    m = await st.model()
    expect(m.objectives['1.1'].status).toBe('demonstrated')
    expect(m.objectives['1.1'].verification.activities.sort()).toEqual(['1.1-H1', '1.1-H3'])
  })

  it('reserved activities are never picked for practice, and the service refuses them until they count', async () => {
    const st = await newStudent()
    const m = await st.model()
    for (const d of ['easy', 'medium', 'hard'] as const) for (let i = 0; i < 6; i++) expect(pickActivity(m, st.content, '1.1', d)?.reserved).toBeFalsy()
    await expect(st.s.content.activity('1.1-H1')).rejects.toMatchObject({ status: 403, details: { reason: 'RESERVED_FOR_VERIFICATION' } })
    expect((await st.s.content.activity('1.1-H2')).id).toBe('1.1-H2')
    // the catalogue withholds the reserved task's title and scenario
    const entry = st.catalog.activities.find((a) => a.id === '1.1-H1')!
    expect(entry.reserved).toBe(true)
    expect(entry.title).not.toBe(ACT['1.1-H1'].title)
    expect(entry.scenario).toBe('')
    await applyObjective(st, '1.1')
    expect((await st.s.content.activity('1.1-H1')).id).toBe('1.1-H1') // offered: served now
    expect(recommend(await st.model(), st.content).activityId).not.toBe('1.1-H1') // 1.2 (Not Assessed) ranks first (R1)
  })

  it('a reserved activity seen before the offer does not count: verification is deferred and recorded (FR-IV-08)', async () => {
    const st = await newStudent()
    await open(st, '1.1-H1')
    await applyObjective(st, '1.1')
    const m = await st.model()
    expect(m.objectives['1.1'].verification.offeredAt).toBeUndefined()
    expect(m.objectives['1.1'].verification.deferredAt).toBeTruthy()
    expect((await reasons(st)).some((r) => /deferred, not waived/.test(r))).toBe(true)
    expect(activityAccess(m, st.content, '1.1-H3').allowed).toBe(false) // no verification open
    expect(m.objectives['1.1'].status).toBe('applying') // not waived: no Demonstrated without verification
  })

  it('three unsuccessful submissions use up a reserved activity: not passed, then deferred after renewed evidence (FR-IV-06)', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1')
    const bad = starter('1.1-H1')
    await submit(st, '1.1-H1', bad)
    await submit(st, '1.1-H1', secondTry(bad))
    expect(activityAccess(await st.model(), st.content, '1.1-H1').context).toBe('verification')
    await submit(st, '1.1-H1', secondTry(secondTry(bad)))
    let m = await st.model()
    expect(m.objectives['1.1'].verification.offeredAt).toBeUndefined() // H3 alone cannot complete it
    expect(m.objectives['1.1'].verification.notPassedAt).toBeTruthy()
    expect(activityAccess(m, st.content, '1.1-H1')).toMatchObject({ allowed: true, readOnly: true }) // seen: viewable only
    expect(activityAccess(m, st.content, '1.1-H3').allowed).toBe(false)
    expect((await reasons(st)).some((r) => /was not passed this time/.test(r))).toBe(true)
    // targeted practice continues; renewed independent evidence re-offers it, but only H3 is unseen
    await submit(st, '1.1-M3')
    m = await st.model()
    expect(m.objectives['1.1'].verification.offeredAt).toBeUndefined()
    expect(m.objectives['1.1'].verification.deferredAt).toBeTruthy()
    expect(m.objectives['1.1'].status).toBe('applying')
  })

  it('help on a verification activity makes it not count', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1')
    await st.s.progress.append([{ type: 'assist', payload: { activityId: '1.1-H1', kind: 'reference', source: 'student' } }])
    await submit(st, '1.1-H1') // passed with help: guided, so it does not qualify, and H3 alone cannot complete it
    const m = await st.model()
    expect(m.attempts.at(-1)!.guided).toBe(true)
    expect(m.objectives['1.1'].status).toBe('applying')
    expect(m.objectives['1.1'].verification.notPassedAt).toBeTruthy()
    expect(activityAccess(m, st.content, '1.1-H3').allowed).toBe(false)
  })

  it('identical resubmissions are counted once toward the three', async () => {
    const st = await newStudent()
    await applyObjective(st, '1.1')
    const bad = starter('1.1-H1')
    for (let i = 0; i < 3; i++) await submit(st, '1.1-H1', bad) // one evaluated submission, repeated
    expect(activityAccess(await st.model(), st.content, '1.1-H1').context).toBe('verification')
    await submit(st, '1.1-H1')
    await submit(st, '1.1-H3')
    expect(await status(st, '1.1')).toBe('demonstrated')
  })

  it('an integrated objective is verified on its two reserved Hard activities', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5']) await applyObjective(st, so)
    await applyObjective(st, '1.7')
    expect(await status(st, '1.7')).toBe('applying')
    expect(activityAccess(await st.model(), st.content, '1.7-M3').context).toBe('practice')
    // 1.7: Hard Task 1 is H2 (practice); Hard Tasks 2 and 3 are H5 and H3 (verification)
    expect(activityAccess(await st.model(), st.content, '1.7-H2').context).toBe('practice')
    await submit(st, '1.7-H5')
    expect(await status(st, '1.7')).toBe('applying')
    await submit(st, '1.7-H3')
    expect(await status(st, '1.7')).toBe('demonstrated')
  })
})
