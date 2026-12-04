// The adaptive engine's core: a pure fold over the append-only event log.
//   buildModel(events, content, thresholds) → LearnerModel
// Every status, difficulty change, remediation stage and decision is derived from events, so the same
// log always produces the same model (and the backend can run the same rules).
// All thresholds are PROVISIONAL — subject to research and instructor validation.
import type {
  CompetencyStatus,
  Difficulty,
  AssistHelp,
  ObjectiveId,
  ProgressEventDTO,
  SubSkillId,
  Thresholds,
} from '../services/api/types'
import { practicePool, rubricCriteria } from './content'
import type {
  AttemptView,
  CompetencyRecord,
  Decision,
  DiagnosticObjective,
  EngineContent,
  LearnerModel,
  MisconceptionRecord,
  MisconceptionRules,
  Remediation,
  SubSkillRecord,
} from './types'

/** Proposed by the team, NOT from the proposal: pending team confirmation (docs/PROPOSAL_EXCERPTS.md, "Proposed transitions"). */
const HELP_LABEL: Record<AssistHelp, string> = { tutor: 'a tutor question', narration: 'narration', reference: 'a concept reference' }

export const MISCONCEPTION_RULES: MisconceptionRules = { occurrencesForProbable: 2, resolveNeedsReinforcement: true }

export const STATUS_RANK: Record<CompetencyStatus, number> = {
  not_assessed: 0,
  needs_development: 1,
  needs_reinforcement: 2,
  developing: 2,
  applying: 3,
  demonstrated: 4,
}
export const STATUS_LABEL: Record<CompetencyStatus, string> = {
  not_assessed: 'Not Assessed',
  needs_development: 'Needs Development',
  developing: 'Developing',
  applying: 'Applying Independently',
  demonstrated: 'Demonstrated Competency',
  needs_reinforcement: 'Needs Reinforcement',
}
const DIFFS: Difficulty[] = ['easy', 'medium', 'hard']
export const ACTIVE_STAGES = new Set(['confirm', 'reinforce', 'integration', 'resume'])

function emptyRecord(id: ObjectiveId, prereqs: ObjectiveId[]): CompetencyRecord {
  return {
    objective: id,
    status: 'not_assessed',
    recommendedDifficulty: 'easy',
    activitiesAttempted: 0,
    attempts: 0,
    successes: 0,
    failures: 0,
    independentSuccesses: 0,
    guidedSuccesses: 0,
    independentByDifficulty: { easy: [], medium: [], hard: [] },
    frequentErrors: [],
    hintUsage: { tries: 0, maxLevel: 0 },
    prerequisites: prereqs,
    integrated: { resumed: 0, resumedPassed: 0 },
    reachedApplying: false,
    verification: { fastTrack: false, activities: [] },
    reinforcement: { active: false, needed: 0, achieved: 0 },
    reinforcementHistory: [],
  }
}

export function buildModel(events: ProgressEventDTO[], content: EngineContent, T: Thresholds, MR: MisconceptionRules = MISCONCEPTION_RULES): LearnerModel {
  const objectives = Object.fromEntries(content.sequence.map((id) => [id, emptyRecord(id, content.objectives[id].prereqs)])) as Record<ObjectiveId, CompetencyRecord>
  const subSkills: Record<SubSkillId, SubSkillRecord & { lastIndependentAt?: string }> = Object.fromEntries(
    Object.keys(content.subSkills).map((id) => [id, { id, independentSuccesses: 0, guidedSuccesses: 0, errors: 0, status: 'not_seen' as const }]),
  )
  const attempts: AttemptView[] = []
  const byObjective = Object.fromEntries(content.sequence.map((id) => [id, [] as AttemptView[]])) as Record<ObjectiveId, AttemptView[]>
  const levelRun = Object.fromEntries(content.sequence.map((id) => [id, [] as AttemptView[]])) as Record<ObjectiveId, AttemptView[]>
  const errorCounts = Object.fromEntries(content.sequence.map((id) => [id, new Map<SubSkillId, number>()])) as Record<ObjectiveId, Map<SubSkillId, number>>
  const decisions: Decision[] = []
  const remediations: Remediation[] = []
  const R: { active: Remediation | null } = { active: null }
  /** `${objective}|${suspect}` → attempts left on that objective before a first-time prerequisite suspicion expires. */
  const watch = new Map<string, number>()
  const passed = new Set<string>()
  const revealed = new Set<string>()
  const traceFails = new Map<string, number>()
  const pendingAssist: LearnerModel['pendingAssist'] = {}
  const diagResponses = new Map<string, LearnerModel['diagnostic']['responses'][number]>()
  let diagDone = false
  let assistance: LearnerModel['diagnostic']['assistance'] = null
  const quickCheckAnswers = { correct: 0, total: 0 }
  // timestamped evidence for the research indicators and their measurement window (FR-CCA-06, FR-CCA-12)
  const quickChecks: LearnerModel['quickChecks'] = []
  // every skill-check run, kept apart (D15: research uses the first completed run; later runs stay recorded)
  const diagnosticRuns: LearnerModel['diagnosticRuns'] = []
  let diagRun = 1
  const currentRun = () => diagnosticRuns.find((r) => r.run === diagRun) ?? diagnosticRuns[diagnosticRuns.push({ run: diagRun, responses: [] }) - 1]
  // near-transfer assignments (D6): the unseen, unassisted check of each reinforcement cycle, as it was tried
  const transfers: LearnerModel['transfers'] = []
  const hintRequests: LearnerModel['hintRequests'] = []
  let labRuns = 0
  // ---- evidence records (item 11)
  const firstSeen = new Map<string, string>()
  const seen = (activityId: string, ts: string) => { if (!firstSeen.has(activityId)) firstSeen.set(activityId, ts) }
  const presence = new Map<string, { kind: 'opened' | 'left'; ts: string }>()
  const activeMs: Record<string, number> = {}
  const misconceptions = new Map<string, MisconceptionRecord>()
  const signatureOf = (d: { status: string; errorPattern?: string; subSkill: SubSkillId | null }) =>
    d.status !== 'identified' ? null : d.errorPattern ?? (d.subSkill ? `subskill:${d.subSkill}` : null)
  /** The objective a misconception belongs to: for a challenge, the diagnosed sub-skill's objective (the anchor is display only). */
  const evidenceObjective = (activityId: string, o: ObjectiveId, s: SubSkillId | null): ObjectiveId => (content.activities[activityId]?.challenge && s && content.subSkills[s] ? objOf(s)! : o)
  /** Signature key (objective|signature) of the attempt that opened each remediation. */
  const remSignature = new Map<string, string>()
  const noteMisconception = (o: ObjectiveId, signature: string, subSkill: SubSkillId | null, ts: string, kind: 'attempt' | 'diagnostic', ref: string) => {
    const key = `${o}|${signature}`
    let r = misconceptions.get(key)
    if (!r) { r = { objective: o, signature, subSkill, state: 'suspected', occurrences: 0, firstAt: ts, lastAt: ts, evidence: [] }; misconceptions.set(key, r) }
    r.evidence.push({ ts, kind, ref })
    if (kind === 'diagnostic') return key // a skill-check answer only ever makes a record suspected
    r.occurrences++
    r.lastAt = ts
    if (r.state === 'resolved') { r.state = 'probable'; r.resolvedAt = undefined; r.reinforcedAt = undefined } // it came back
    else if (r.state === 'suspected' && r.occurrences >= MR.occurrencesForProbable) r.state = 'probable'
    return key
  }

  const log = (d: Decision) => decisions.push(d)
  const title = (o: ObjectiveId) => `SO ${o} ${content.objectives[o]?.title ?? ''}`
  const label = (s: SubSkillId) => content.subSkills[s]?.label ?? s
  const objOf = (s: SubSkillId) => content.subSkills[s]?.objective

  const diagFor = (o: ObjectiveId): DiagnosticObjective | undefined => {
    const rs = [...diagResponses.values()].filter((r) => r.objective === o)
    if (!rs.length) return undefined
    const answered = rs.filter((r) => !r.skipped)
    const correct = answered.filter((r) => r.correct).length
    // FR-DIAG-07: the fast-track flag needs every item of the objective correct, across at least two item formats
    const formats = new Set(answered.filter((r) => r.correct).map((r) => content.items[r.itemId]?.type).filter(Boolean))
    return { total: rs.length, answered: answered.length, correct, skipped: rs.length - answered.length, strong: rs.length >= 2 && correct === rs.length && formats.size >= 2 }
  }

  /** The objective's reserved verification activities (FR-IV-02). */
  const reservedOf = (o: ObjectiveId) => (content.byObjective[o] ?? []).filter((a) => a.reserved)
  /** FR-IV-06: renewed independent evidence after `since`, an independent success on a Medium or Hard practice activity. */
  const renewed = (o: ObjectiveId, since: string) => byObjective[o].some((a) => a.ts > since && a.independent && a.difficulty !== 'easy' && a.context === 'practice' && !content.activities[a.activityId]?.reserved)
  /** R8: offer verification when enough unseen reserved activities remain; otherwise defer it and record that (FR-IV-08). */
  const offerVerification = (o: ObjectiveId, ts: string, fastTrack: boolean) => {
    const v = objectives[o].verification
    const unseen = reservedOf(o).filter((a) => !firstSeen.has(a.id))
    if (unseen.length < T.verificationActivities) {
      if (!v.deferredAt) log({ ts, kind: 'verification', objective: o, reason: `Independent Competency Verification for ${title(o)} is deferred, not waived: ${unseen.length ? `only ${unseen.length} reserved verification ${unseen.length === 1 ? 'activity is' : 'activities are'}` : 'no reserved verification activity is'} still unseen, and ${T.verificationActivities} are needed. Talk with your instructor; Demonstrated Competency needs a verification on activities you have not seen.` })
      v.deferredAt = ts
      return false
    }
    v.offeredAt = ts
    v.deferredAt = undefined
    v.notPassedAt = undefined
    log({ ts, kind: 'verification', objective: o, reason: `${fastTrack ? `The skill check set the fast-track flag for ${title(o)}.` : `${title(o)} reached Applying Independently.`} Independent Competency Verification is offered: ${T.verificationActivities} reserved Hard activities you have not seen, without any help, within ${T.verificationMaxSubmissions} submissions each.` })
    return true
  }

  /** Independent Competency Verification (Table 17, Evaluation D), decided from facts in the log, never from `context`:
   *  unseen activities (first opened or attempted after verification was offered), each completed independently within
   *  the allowed evaluated submissions, at least one Hard (all Hard for integrated objectives), and CAR at the threshold. */
  const checkVerification = (o: ObjectiveId, ts: string) => {
    const v = objectives[o].verification
    if (!v.offeredAt || v.passedAt) return
    const integrated = content.objectives[o].kind === 'integrated'
    const per = new Map<string, AttemptView[]>()
    for (const a of byObjective[o]) (per.get(a.activityId) ?? per.set(a.activityId, []).get(a.activityId)!).push(a)
    const qualifying: AttemptView[] = []
    for (const [id, list] of per) {
      const act = content.activities[id]
      if (!act.reserved || (integrated && act.difficulty !== 'hard') || !(firstSeen.get(id)! > v.offeredAt)) continue
      const first = list.findIndex((a) => a.passed)
      if (first >= 0 && first < T.verificationMaxSubmissions && list[first].independent) qualifying.push(list[first])
    }
    // CAR condition (Table 17: CAR at the threshold): applicable rubric criteria satisfied over the qualifying submissions, as
    // the indicator computes it (rubricCriteria, criteria recorded at evaluation). A qualifying pass meets every mandatory
    // criterion; supplementary criteria can still be unmet, so CAR may be below 100. Evidence is the qualifying submission,
    // or, when it recorded no criteria, a later independent pass of the same activity within the allowed submissions that did.
    // Missing evidence is neither 0% nor 100%: the condition is not satisfied until the evidence exists.
    const evidenceOf = (q: AttemptView) => (per.get(q.activityId) ?? []).slice(0, T.verificationMaxSubmissions).find((a) => a.ts >= q.ts && a.passed && a.independent && rubricCriteria(a).applicable > 0)
    const pending = qualifying.filter((q) => !evidenceOf(q))
    // an activity whose evidence can no longer be supplied (no submission left) does not qualify
    const exhausted = pending.filter((q) => (per.get(q.activityId)?.length ?? 0) >= T.verificationMaxSubmissions)
    for (const q of exhausted) qualifying.splice(qualifying.indexOf(q), 1)
    const waiting = pending.filter((q) => !exhausted.includes(q))
    const hard = qualifying.filter((a) => a.difficulty === 'hard').length
    const crit = qualifying.filter((q) => !waiting.includes(q)).map((q) => rubricCriteria(evidenceOf(q)!))
    const applicable = crit.reduce((t, x) => t + x.applicable, 0)
    const car = applicable ? (crit.reduce((t, x) => t + x.satisfied, 0) / applicable) * 100 : null
    const carMet = !waiting.length && car !== null && car >= T.verificationCar
    if (waiting.length && qualifying.length >= T.verificationActivities && hard >= (integrated ? T.verificationActivities : 1)) {
      // everything else is met: the CAR condition waits for its evidence (no pass, no failure, no permanent block)
      if (!v.carPendingAt) {
        v.carPendingAt = ts
        log({ ts, kind: 'verification', objective: o, reason: `Independent Competency Verification for ${title(o)} is not decided yet: ${waiting.map((q) => q.activityId).join(', ')} ${waiting.length === 1 ? 'was' : 'were'} completed, but no code-accuracy (rubric) result was recorded for ${waiting.length === 1 ? 'it' : 'them'}, so the code-accuracy condition (${T.verificationCar}%) cannot be checked. Submit ${waiting.length === 1 ? 'that activity' : 'those activities'} again, without help, to record it.` })
      }
      return
    }
    const countsMet = qualifying.length >= T.verificationActivities && hard >= (integrated ? T.verificationActivities : 1)
    if (!countsMet || !carMet) {
      // the activities are completed but their code accuracy is below the threshold: the qualifying submissions are fixed,
      // so this offer cannot be passed any more
      const lowCar = countsMet && car !== null && car < T.verificationCar
      // FR-IV-06: when the reserved activities still usable cannot complete it, this offer is not passed
      const usable = reservedOf(o).filter((a) => !qualifying.some((q) => q.activityId === a.id) && !passed.has(a.id) && (!firstSeen.has(a.id) || firstSeen.get(a.id)! > v.offeredAt!) && (per.get(a.id)?.length ?? 0) < T.verificationMaxSubmissions)
      if (lowCar || qualifying.length + usable.length < T.verificationActivities) {
        v.offeredAt = undefined
        v.notPassedAt = ts
        v.carPendingAt = undefined
        const why = lowCar
          ? `the activities were completed, but code accuracy on them was ${Math.round(car!)}%, below the ${T.verificationCar}% needed`
          : `an activity was not completed without help within ${T.verificationMaxSubmissions} submissions`
        log({ ts, kind: 'verification', objective: o, reason: `Independent Competency Verification for ${title(o)} was not passed this time (${why}). Targeted practice continues; verification is offered again after renewed independent evidence.` })
      }
      return
    }
    v.passedAt = ts
    v.carPendingAt = undefined
    v.activities = qualifying.map((a) => a.activityId)
    log({ ts, kind: 'verification', objective: o, reason: `Independent Competency Verification passed for ${title(o)}: ${qualifying.length} activities you had not seen before (${hard} Hard), completed without help within ${T.verificationMaxSubmissions} submissions each.` })
  }

  const computeStatus = (o: ObjectiveId, ts: string): CompetencyStatus => {
    const rec = objectives[o]
    const at = byObjective[o]
    // after Applying Independently → Developing, the evidence for Applying Independently counts again from that time
    const indepMH = new Set(at.filter((a) => a.independent && a.difficulty !== 'easy' && (!rec.evidenceSince || a.ts > rec.evidenceSince)).map((a) => a.activityId))
    const diag = rec.diagnostic
    checkVerification(o, ts)
    let st: CompetencyStatus
    if (rec.verification.passedAt) st = 'demonstrated'
    else if (indepMH.size >= T.indepForApplying) st = 'applying'
    else {
      // No single response changes a status by itself: at least two pieces of evidence are needed.
      const evidence = at.length + (diag?.answered ?? 0)
      const anySuccess = at.some((a) => a.passed) || (diag?.correct ?? 0) > 0
      // Table A-2: three consecutive unsuccessful Easy activities give Needs Development until the next success
      const nd = rec.needsDevelopmentSince && !at.some((a) => a.passed && a.ts > rec.needsDevelopmentSince!)
      st = evidence < 2 ? 'not_assessed' : nd || !anySuccess ? 'needs_development' : 'developing'
    }
    if (STATUS_RANK[st] >= 3) rec.reachedApplying = true
    // R8: verification is offered once the objective reaches Applying Independently; after an offer that was not passed
    // or a deferral, only after renewed independent evidence (FR-IV-06)
    const v = rec.verification
    if (st === 'applying' && !v.offeredAt && !v.passedAt) {
      const since = v.notPassedAt ?? v.deferredAt
      if (!since || renewed(o, since)) offerVerification(o, ts, false)
    }
    return rec.reinforcement.active ? 'needs_reinforcement' : st
  }

  const refreshStatuses = (ts: string, why: (o: ObjectiveId) => string | undefined) => {
    for (const o of content.sequence) {
      const rec = objectives[o]
      rec.diagnostic = diagFor(o)
      const next = computeStatus(o, ts)
      if (next !== rec.status) {
        log({ ts, kind: 'status_change', objective: o, reason: `${title(o)}: ${STATUS_LABEL[rec.status]} → ${STATUS_LABEL[next]}${why(o) ? ` (${why(o)})` : ''}.` })
        rec.status = next
      }
    }
  }

  /** Does this activity count as practice of sub-skill s? Same pool as the reinforcement path. */
  const exercises = (activityId: string, rem: Remediation) => {
    const p = practicePool(content, rem.subSkill, rem.originObjective, rem.originActivityId)
    return [...p.own, ...p.contextual].some((a) => a.id === activityId)
  }

  /** The check of a reinforcement cycle counts only on an activity first seen after the check became due (unless every
   *  activity in the pool had been seen by then). */
  const isCheckTry = (activityId: string, rem: Remediation) => {
    if (rem.phase !== 'check' || !rem.checkSince) return false
    if (firstSeen.get(activityId)! >= rem.checkSince) return true
    const p = practicePool(content, rem.subSkill, rem.originObjective, rem.originActivityId)
    return [...p.own, ...p.contextual].every((x) => (firstSeen.get(x.id) ?? '9') < rem.checkSince!)
  }

  const pickQuickCheck = (s: SubSkillId): string[] => {
    const answered = new Set(diagResponses.keys())
    const used = new Set(remediations.flatMap((r) => r.quickCheck.items))
    const all = Object.values(content.items).filter((i) => i.subSkills.includes(s))
    const ordered = [
      ...all.filter((i) => i.purpose === 'quickcheck' && !used.has(i.id)),
      ...all.filter((i) => i.purpose === 'quickcheck' && used.has(i.id)),
      ...all.filter((i) => i.purpose === 'diagnostic' && !answered.has(i.id)),
      ...all.filter((i) => i.purpose === 'diagnostic' && answered.has(i.id)),
    ]
    return [...new Set(ordered.map((i) => i.id))].slice(0, Math.max(1, Math.min(2, T.quickCheckItems)))
  }

  const confirmWeakness = (rem: Remediation, ts: string) => {
    rem.stage = 'reinforce'
    const rec = objectives[rem.objective]
    const reason = `weakness in “${label(rem.subSkill)}” confirmed during the ${title(rem.originObjective)} challenge`
    rec.reinforcement = { active: true, reason, since: ts, source: 'remediation', needed: rem.needed, achieved: 0 }
    rec.reinforcementHistory.push({ remediationId: rem.id, subSkill: rem.subSkill, reason, startedAt: ts })
    rec.recommendedDifficulty = 'easy'
    levelRun[rem.objective] = []
    log({ ts, kind: 'revisit_prerequisite', objective: rem.objective, subSkill: rem.subSkill, remediationId: rem.id, reason: `Weakness confirmed: “${label(rem.subSkill)}” (${title(rem.objective)}). Progress is paused while you develop only this sub-skill — not the whole module. Your original challenge and code are saved.` })
    log({ ts, kind: 'explain_concept', objective: rem.objective, subSkill: rem.subSkill, remediationId: rem.id, reason: `A targeted explanation of “${label(rem.subSkill)}” is shown before the reinforcement activities.` })
    if (content.subSkills[rem.subSkill]?.demo) log({ ts, kind: 'interactive_demo', objective: rem.objective, subSkill: rem.subSkill, remediationId: rem.id, reason: `An interactive demonstration (laboratory) for “${label(rem.subSkill)}” is available as part of the reinforcement.` })
  }

  /** The reinforcement cycle is over (check passed, or the R12 cycle limit). The objective stays at Needs Reinforcement
   *  until the interrupted challenge is resumed (FR-CPR-05). */
  const finishReinforcement = (rem: Remediation, ts: string, outcome: string) => {
    const mc = misconceptions.get(remSignature.get(rem.id) ?? '')
    if (mc && mc.state !== 'resolved') { mc.reinforcedAt = ts; mc.evidence.push({ ts, kind: 'reinforced', ref: rem.id }) }
    const h = objectives[rem.objective].reinforcementHistory.find((x) => x.remediationId === rem.id)
    if (h) h.outcome = `${outcome}; resumption of the interrupted challenge pending`
  }
  /** Ends Needs Reinforcement (FR-CPR-05): the status returns to what the evidence supports (Demonstrated if verified). */
  const endReinforcement = (o: ObjectiveId, ts: string, outcome: string, remediationId?: string) => {
    const rec = objectives[o]
    if (!rec.reinforcement.active) return
    const h = remediationId ? rec.reinforcementHistory.find((x) => x.remediationId === remediationId) : [...rec.reinforcementHistory].reverse().find((x) => !x.endedAt)
    if (h) { h.endedAt = ts; h.outcome = outcome }
    rec.reinforcement = { active: false, needed: 0, achieved: 0 }
  }
  /** No remediation is pending on the objective, but it still needs reinforcement: an independent success on an activity
   *  first seen after now ends it (FR-CPR-05 "an unseen independent success"). */
  const awaitUnseenSuccess = (o: ObjectiveId, ts: string) => {
    const r = objectives[o].reinforcement
    if (r.active) { r.unseenSince = ts; r.needed = 1; r.achieved = 0 }
  }

  const openRemediation = (a: AttemptView, suspect: SubSkillId, ts: string) => {
    const o = objOf(suspect)!
    const items = pickQuickCheck(suspect)
    const rem: Remediation = {
      id: `rem-${a.eventId}`,
      originAttemptId: a.eventId,
      originActivityId: a.activityId,
      originObjective: a.objective,
      originCode: a.code ?? '',
      subSkill: suspect,
      objective: o,
      diagnosedSubSkill: a.diagnosis.subSkill ?? suspect,
      reason: a.diagnosis.reason,
      stage: items.length ? 'confirm' : 'reinforce',
      quickCheck: { items, responses: [] },
      contextual: objectives[o].reachedApplying,
      needed: T.reinforceRoundPasses,
      achieved: 0,
      integrationNeeded: T.integrationSuccesses,
      integrationAchieved: 0,
      resumeAttempts: 0,
      phase: 'practice',
      round: { attempted: [], passed: [] },
      failedCycles: 0,
      startedAt: ts,
    }
    remediations.push(rem)
    R.active = rem
    const sig = signatureOf(a.diagnosis)
    if (sig) remSignature.set(rem.id, `${evidenceObjective(a.activityId, a.objective, a.diagnosis.subSkill)}|${sig}`)
    log({ ts, kind: 'revisit_prerequisite', objective: o, subSkill: suspect, activityId: a.activityId, remediationId: rem.id, reason: `This mistake is about “${label(suspect)}” (from SO ${o}). ${items.length ? 'Let’s do a quick check on it first.' : 'Let’s review it with a few practice activities.'} Your original challenge and code are saved.`.replace(/\s+/g, ' ').trim() })
    if (!items.length) confirmWeakness(rem, ts)
  }

  /** The prerequisite sub-skill that explains a diagnosis, or null if the cause is in the activity's own objective. */
  const suspectFor = (activityObjective: ObjectiveId, s: SubSkillId | null, activityId?: string): SubSkillId | null => {
    if (!s || !content.subSkills[s]) return null
    // an integrated challenge has no objective of its own: every competency it combines is a prerequisite
    const ch = activityId ? content.activities[activityId]?.challenge : undefined
    if (ch) {
      const objs = new Set([...ch.requires, ...ch.recommended].flatMap((x) => [x, ...(content.closure[x] ?? [])]))
      return objs.has(objOf(s)!) ? s : null
    }
    const closure = content.closure[activityObjective]
    const o = objOf(s)!
    if (o !== activityObjective && closure.has(o)) return s
    const f = content.subSkills[s].foundation
    if (f && content.subSkills[f] && closure.has(objOf(f)!)) return f
    return null
  }

  const ordered = events.map((e, i) => ({ e, i })).sort((x, y) => (x.e.ts < y.e.ts ? -1 : x.e.ts > y.e.ts ? 1 : x.i - y.i)).map((x) => x.e)
  // Reset progress: the record stays, and only what came after the last reset counts
  const resets = ordered.filter((e) => e.type === 'progress_reset').map((e) => e.ts)
  const lastReset = ordered.map((e) => e.type).lastIndexOf('progress_reset')
  const sorted = ordered.slice(lastReset + 1)

  for (const ev of sorted) {
    const ts = ev.ts
    switch (ev.type) {
      case 'lab_run':
        labRuns++
        for (const rec of Object.values(objectives)) if (rec.playground?.experiment === ev.payload.experimentId && rec.playground.module === ev.payload.module) rec.playground = undefined
        break
      case 'activity_opened':
        seen(ev.payload.activityId, ts)
        presence.set(ev.payload.activityId, { kind: 'opened', ts })
        break
      case 'activity_left':
        presence.set(ev.payload.activityId, { kind: 'left', ts })
        activeMs[ev.payload.activityId] = (activeMs[ev.payload.activityId] ?? 0) + Math.max(0, ev.payload.activeMs || 0)
        break
      case 'progress_reset':
        break // only events after the last reset are folded (see `sorted`)
      case 'assist': {
        const p = ev.payload
        if (p.kind === 'reveal') { revealed.add(p.activityId); break }
        const cur = (pendingAssist[p.activityId] ??= { hintMax: 0, visualizer: false, help: [] })
        if (p.kind === 'hint' && p.level) { cur.hintMax = Math.max(cur.hintMax, p.level) as 0 | 1 | 2 | 3; hintRequests.push({ activityId: p.activityId, level: p.level, ts }) }
        if (p.kind === 'visualizer') cur.visualizer = true
        if ((p.kind === 'tutor' || p.kind === 'narration' || p.kind === 'reference') && !cur.help.includes(p.kind)) cur.help.push(p.kind)
        break
      }
      case 'diagnostic_reset':
        diagRun++
        diagResponses.clear()
        diagDone = false
        assistance = null
        refreshStatuses(ts, () => 'skill check restarted')
        break
      case 'diagnostic_response': {
        const p = ev.payload
        diagResponses.set(p.itemId, { itemId: p.itemId, objective: p.objective, subSkills: p.subSkills, correct: p.correct, skipped: p.skipped, ts })
        const runRec = currentRun()
        if (!runRec.responses.some((r) => r.itemId === p.itemId)) runRec.responses.push({ itemId: p.itemId, objective: p.objective, correct: p.correct, skipped: p.skipped, ts })
        if (!p.correct && !p.skipped) for (const s of p.subSkills) if (subSkills[s]) { subSkills[s].errors++; subSkills[s].lastErrorAt = ts; noteMisconception(p.objective, `subskill:${s}`, s, ts, 'diagnostic', ev.id) }
        refreshStatuses(ts, () => 'skill check evidence')
        break
      }
      case 'diagnostic_completed': {
        diagDone = true
        { const runRec = currentRun(); runRec.completedAt ??= ts }
        let c = 0
        let n = 0
        for (const o of content.sequence) {
          const d = diagFor(o)
          if (!d) continue
          n += d.answered
          c += d.correct
          if (byObjective[o].length === 0) {
            objectives[o].recommendedDifficulty = d.strong ? 'hard' : d.answered >= 2 && d.correct / d.answered >= 0.5 ? 'medium' : 'easy'
            levelRun[o] = []
          }
        }
        const pct = n ? c / n : 0
        assistance = pct < 0.4 ? 'full' : pct < 0.75 ? 'moderate' : 'light'
        const strong = content.sequence.filter((o) => diagFor(o)?.strong)
        log({ ts, kind: 'diagnostic', reason: `Skill check finished: ${c} of ${n} answered items correct. Starting points were set per objective; nothing was marked as mastered.${strong.length ? ` Strong evidence in ${strong.map((o) => `SO ${o}`).join(', ')}: verification is offered at once (fast track), so you do not repeat easier activities.` : ''}` })
        // R8 fast track: a strong skill check offers verification before Applying Independently; passing it goes straight to Demonstrated
        for (const o of strong) {
          const v = objectives[o].verification
          v.fastTrack = true
          if (!v.offeredAt && !v.passedAt) offerVerification(o, ts, true)
        }
        refreshStatuses(ts, () => 'skill check')
        break
      }
      case 'quickcheck_response': {
        const p = ev.payload
        quickCheckAnswers.total++
        if (p.correct) quickCheckAnswers.correct++
        quickChecks.push({ ts, correct: p.correct })
        const rem = remediations.find((r) => r.id === p.remediationId)
        if (!rem || rem !== R.active || rem.stage !== 'confirm') break
        rem.quickCheck.responses.push({ itemId: p.itemId, correct: p.correct })
        if (!p.correct) {
          const mc = misconceptions.get(remSignature.get(rem.id) ?? '')
          if (mc && mc.state !== 'resolved') { mc.state = 'supported'; mc.evidence.push({ ts, kind: 'probe_failed', ref: ev.id }) }
          log({ ts, kind: 'quick_check', objective: rem.objective, subSkill: rem.subSkill, remediationId: rem.id, reason: `Quick check on “${label(rem.subSkill)}” was not passed — the weakness is confirmed.` })
          confirmWeakness(rem, ts)
        } else if (rem.quickCheck.responses.length >= rem.quickCheck.items.length) {
          rem.stage = 'slip'
          rem.endedAt = ts
          rem.outcome = 'Quick check passed — treated as a slip.'
          R.active = null
          // a verification try allows no help (Table 15), so a slip there gets no hint and the next try can stay independent
          const hard = attempts.find((x) => x.eventId === rem.originAttemptId)?.context === 'verification'
          if (!hard) {
            const cur = (pendingAssist[rem.originActivityId] ??= { hintMax: 0, visualizer: false, help: [] })
            cur.hintMax = Math.max(cur.hintMax, 1) as 0 | 1 | 2 | 3
          }
          log({ ts, kind: 'quick_check', objective: rem.originObjective, subSkill: rem.subSkill, activityId: rem.originActivityId, remediationId: rem.id, reason: `Quick check on “${label(rem.subSkill)}” passed, so the error looks like a slip in the ${title(rem.originObjective)} challenge, not a gap in ${title(rem.objective)}. ${hard ? 'You stay on the original challenge (a verification try: no hints).' : 'You stay on the original challenge with a targeted Level 1 hint (this try now counts as guided).'}` })
        }
        refreshStatuses(ts, () => undefined)
        break
      }
      case 'attempt': {
        const p = ev.payload
        const act = content.activities[p.activityId]
        if (!act) break
        const o = p.objective
        const rec = objectives[o]
        seen(act.id, ts)
        const isRevealed = revealed.has(p.activityId) || p.assistance.revealed
        const hintMax = Math.max(p.assistance.hintMax, pendingAssist[p.activityId]?.hintMax ?? 0)
        // proposal, Evaluation B: independent = no hints, AI explanations, narration or concept references; the visualizer
        // counts only on predict activities (trace, memory), where it shows the answer (Table 15 allows it elsewhere)
        const visualizer = (act.kind === 'trace' || act.kind === 'memory') && (p.assistance.visualizerBeforePass || !!pendingAssist[p.activityId]?.visualizer)
        const help = [...new Set([...(p.assistance.help ?? []), ...(pendingAssist[p.activityId]?.help ?? [])])]
        const unassisted = hintMax === 0 && !visualizer && !isRevealed && help.length === 0
        const independent = p.passed && unassisted
        const a: AttemptView = { ...p, eventId: ev.id, ts, independent, unassisted, guided: p.passed && !independent, duplicate: !!p.duplicateOf }
        let why: string | undefined
        // identical resubmissions are counted once: listed, but no new evidence (assistance opened stays pending)
        if (a.duplicate) { attempts.push(a); break }
        delete pendingAssist[p.activityId]
        attempts.push(a)
        // an integrated challenge never changes an objective's record (Table 18: it is separate from the objective-level activities)
        const ic = !!act.challenge
        if (!ic) byObjective[o]?.push(a)
        // per-objective counters
        if (!ic) {
        rec.attempts++
        rec.activitiesAttempted = new Set(byObjective[o].map((x) => x.activityId)).size
        if (p.passed) rec.successes++
        else rec.failures++
        if (independent) {
          rec.independentSuccesses++
          if (!rec.independentByDifficulty[act.difficulty].includes(act.id)) rec.independentByDifficulty[act.difficulty].push(act.id)
        } else if (p.passed) rec.guidedSuccesses++
        if (hintMax > 0) { rec.hintUsage.tries++; rec.hintUsage.maxLevel = Math.max(rec.hintUsage.maxLevel, hintMax) }
        }
        if (p.passed) passed.add(p.activityId)
        const sig = p.passed ? null : signatureOf(p.diagnosis)
        if (sig) {
          const key = noteMisconception(evidenceObjective(act.id, o, p.diagnosis.subSkill), sig, p.diagnosis.subSkill, ts, 'attempt', ev.id)
          // R6: the same misconception signature in two submissions within the objective → an additional explanation
          const mc = misconceptions.get(key)!
          if (mc.occurrences === 2) log({ ts, kind: 'explain_concept', objective: mc.objective, subSkill: mc.subSkill ?? undefined, activityId: act.id, reason: `The same mistake${mc.subSkill ? ` about “${label(mc.subSkill)}”` : ''} appeared in two of your submissions in ${title(mc.objective)}, so an additional explanation of it is shown (R6).` })
        }
        if (independent && !ic) {
          for (const mc of misconceptions.values()) {
            if (mc.objective !== o || mc.state === 'resolved') continue
            const since = mc.reinforcedAt ?? (MR.resolveNeedsReinforcement ? undefined : mc.lastAt)
            // unseen: first opened or attempted after reinforcement; no recurrence since then
            if (since && firstSeen.get(act.id)! >= since && mc.lastAt <= since) { mc.state = 'resolved'; mc.resolvedAt = ts; mc.evidence.push({ ts, kind: 'unseen_success', ref: ev.id }) }
          }
        }
        if (!p.passed && p.diagnosis.subSkill && !ic) {
          const m = errorCounts[o]
          m.set(p.diagnosis.subSkill, (m.get(p.diagnosis.subSkill) ?? 0) + 1)
          rec.frequentErrors = [...m.entries()].sort((x, y) => y[1] - x[1]).map(([subSkill, count]) => ({ subSkill, count }))
          const sr = subSkills[p.diagnosis.subSkill]
          if (sr) { sr.errors++; sr.lastErrorAt = ts }
        }
        if (p.passed) {
          for (const s of content.activitySkills[act.id] ?? []) {
            const sr = subSkills[s]
            if (!sr) continue
            if (independent) { sr.independentSuccesses++; sr.lastIndependentAt = ts } else sr.guidedSuccesses++
          }
        }
        // trace reveal: after two wrong predictions the visualizer unlocks and the answer counts as revealed
        if ((act.kind === 'trace' || act.kind === 'memory') && !p.passed) {
          const n = (traceFails.get(act.id) ?? 0) + 1
          traceFails.set(act.id, n)
          if (n >= 2) revealed.add(act.id)
        }
        if (p.passed && !independent) {
          const why = hintMax ? `hints up to level ${hintMax}` : visualizer ? 'the visualizer was used before a correct prediction' : help.length ? help.map((h) => HELP_LABEL[h]).join(', ') : 'the answer had been revealed'
          log({ ts, kind: 'guided_success', objective: o, activityId: act.id, reason: `Passed “${act.title}” with guidance (${why}). It counts as a guided success, not as independent competency.` })
        }

        // ---- remediation progress
        const rem = R.active as Remediation | null
        if (rem) {
          if (rem.stage === 'reinforce' && p.context === 'remediation' && exercises(act.id, rem) && rem.phase === 'practice') {
            // a round of 1–3 short activities; help is allowed here
            if (!rem.round.attempted.includes(act.id)) rem.round.attempted.push(act.id)
            if (p.passed && !rem.round.passed.includes(act.id)) rem.round.passed.push(act.id)
            rem.achieved = rem.round.passed.length
            objectives[rem.objective].reinforcement.achieved = rem.achieved
            if (rem.round.passed.length >= T.reinforceRoundPasses || rem.round.attempted.length >= T.reinforceRoundMax) {
              rem.phase = 'check'
              rem.checkSince = ts
              log({ ts, kind: 'verification', objective: rem.objective, subSkill: rem.subSkill, remediationId: rem.id, reason: `Reinforcement check for “${label(rem.subSkill)}”: one activity you have not seen, with no help. Passing it reopens your original challenge.` })
            }
          } else if (rem.stage === 'reinforce' && p.context === 'remediation' && exercises(act.id, rem) && isCheckTry(act.id, rem)) {
            transfers.push({
              remediationId: rem.id, cycle: rem.failedCycles + 1, subSkill: rem.subSkill, reinforcedObjective: rem.objective,
              originActivityId: rem.originActivityId, originObjective: rem.originObjective, activityId: act.id, objective: act.objective,
              assignedAt: rem.checkSince!, firstSeenAt: firstSeen.get(act.id)!, attemptId: ev.id, ts, passed: p.passed, independent, distance: 'near',
            })
            if (independent) {
              rem.stage = 'resume'
              rem.checkPassedAt = ts
              finishReinforcement(rem, ts, `verified by an unseen check after ${rem.failedCycles + 1} cycle${rem.failedCycles ? 's' : ''}`)
              log({ ts, kind: 'resume_challenge', objective: rem.originObjective, subSkill: rem.subSkill, activityId: rem.originActivityId, remediationId: rem.id, reason: `“${label(rem.subSkill)}” verified: you passed an activity you had not seen, without help. Resume your original ${title(rem.originObjective)} challenge — your saved code is restored — to show you can apply it in context.` })
            } else if (++rem.failedCycles >= T.remediationCycles) {
              // R12: limit remediation cycles. The "flag for instructor consultation" (FR-RM-12; how it is surfaced is pending in
              // the SRS) is a recommendation shown to the student only, on the learning path: no instructor dashboard, e-mail or
              // notification exists. The student may return to the challenge at once, as R12 requires.
              rem.cycleLimit = true
              finishReinforcement(rem, ts, `not verified after ${T.remediationCycles} cycles (R12)`)
              rem.stage = 'resume'
              log({ ts, kind: 'instructor_consultation', objective: rem.objective, subSkill: rem.subSkill, remediationId: rem.id, reason: `“${label(rem.subSkill)}” was not verified after ${T.remediationCycles} reinforcement cycles. You may benefit from discussing this programming concept with your instructor. Your original ${title(rem.originObjective)} challenge is open again whenever you are ready.` })
            } else {
              rem.phase = 'practice'
              rem.round = { attempted: [], passed: [] }
              rem.achieved = 0
              objectives[rem.objective].reinforcement.achieved = 0
              log({ ts, kind: 'continue_practice', objective: rem.objective, subSkill: rem.subSkill, remediationId: rem.id, reason: `The check on “${label(rem.subSkill)}” was not passed${p.passed ? ' without help' : ''}. Another short round, then a new check (cycle ${rem.failedCycles + 1} of ${T.remediationCycles}).` })
            }
          } else if (rem.stage === 'integration' && p.context === 'integration' && independent && exercises(act.id, rem)) {
            rem.integrationAchieved++
            if (rem.integrationAchieved >= rem.integrationNeeded) {
              rem.stage = 'resume'
              log({ ts, kind: 'resume_challenge', objective: rem.originObjective, activityId: rem.originActivityId, remediationId: rem.id, reason: `Integration practice complete. Try your original ${title(rem.originObjective)} challenge again.` })
            }
          } else if (rem.stage === 'resume' && p.context === 'resume' && act.id === rem.originActivityId) {
            rem.resumeAttempts++
            objectives[rem.originObjective].integrated.resumed++
            if (p.passed) {
              rem.stage = 'done'
              rem.endedAt = ts
              objectives[rem.originObjective].integrated.resumedPassed++
              R.active = null
              if (independent && rem.checkPassedAt) {
                // FR-CPR-05 / FR-RM-11: reinforcement, an unseen independent success (the check) and an independent resumption
                rem.outcome = `Integrated competency confirmed: “${label(rem.subSkill)}” applied inside the ${title(rem.originObjective)} challenge, without help.`
                endReinforcement(rem.objective, ts, 'reinforced: unseen check passed and the interrupted challenge solved without help', rem.id)
                log({ ts, kind: 'integration_confirmed', objective: rem.originObjective, subSkill: rem.subSkill, activityId: act.id, remediationId: rem.id, reason: rem.outcome })
              } else {
                rem.outcome = independent
                  ? `The interrupted challenge was solved without help, but “${label(rem.subSkill)}” was not verified on an unseen activity (cycle limit).`
                  : `The interrupted challenge was solved with guidance, so integration is not confirmed yet.`
                awaitUnseenSuccess(rem.objective, ts)
                log({ ts, kind: 'continue_practice', objective: rem.objective, subSkill: rem.subSkill, activityId: act.id, remediationId: rem.id, reason: `${rem.outcome} ${title(rem.objective)} stays at Needs Reinforcement until you pass one of its activities that you have not seen, without help.` })
              }
            } else {
              const other = suspectFor(o, p.diagnosis.subSkill, act.id)
              if (other && other !== rem.subSkill) {
                rem.stage = 'superseded'
                rem.endedAt = ts
                rem.outcome = `The resumed challenge failed on a different sub-skill (“${label(other)}”).`
                R.active = null
                awaitUnseenSuccess(rem.objective, ts)
                openRemediation({ ...a, code: a.code ?? rem.originCode }, other, ts)
              } else if (rem.cycleLimit) {
                // R12: after the cycle limit the challenge is returned without another cycle
                rem.stage = 'released'
                rem.endedAt = ts
                rem.outcome = `Returned to the challenge after ${T.remediationCycles} reinforcement cycles; instructor consultation suggested for “${label(rem.subSkill)}”.`
                R.active = null
                awaitUnseenSuccess(rem.objective, ts)
                log({ ts, kind: 'instructor_consultation', objective: rem.objective, subSkill: rem.subSkill, activityId: act.id, remediationId: rem.id, reason: `You returned to the challenge after ${T.remediationCycles} reinforcement cycles. You may benefit from discussing “${label(rem.subSkill)}” with your instructor. The challenge is open as ordinary practice.` })
              } else {
                rem.stage = 'integration'
                rem.integrationAchieved = 0
                log({ ts, kind: 'continue_practice', objective: rem.originObjective, subSkill: rem.subSkill, remediationId: rem.id, reason: `The original challenge still fails after reinforcement, so the difficulty is in combining “${label(rem.subSkill)}” with ${title(rem.originObjective)}. Integration-focused practice comes next, then the challenge reopens.` })
              }
            }
          }
        }
        // ---- R4 / R14: fading guidance (Table 12)
        if (p.passed && !ic) {
          if (rec.assistanceLimit && act.id !== rec.assistanceLimit.fromActivity) rec.assistanceLimit = undefined // the next activity is done
          const r4 = !independent && hintMax >= 2
          const recent = byObjective[o].filter((x) => x.passed).slice(-4)
          const r14 = !independent && recent.filter((x) => !x.independent).length >= 3
          if (r4 || r14) {
            const prev = rec.assistanceLimit
            const reason = r14 ? 'three of your last four successes here used help' : `you needed a level ${hintMax} hint`
            rec.assistanceLimit = { lower: r4 || !!prev?.lower, levelOne: r14 || !!prev?.levelOne, fromActivity: act.id, since: ts, reason }
            if (r4) log({ ts, kind: 'reduce_assistance', objective: o, activityId: act.id, reason: `Passed “${act.title}” with a level ${hintMax} hint, so you stay at ${act.difficulty} level and the next ${title(o)} activity allows one hint level fewer.` })
            if (r14) {
              const demo = Object.values(content.subSkills).find((s) => s.objective === o && s.demo)?.demo
              if (demo) { const [module, experiment] = demo.split('/'); rec.playground = { module, experiment, since: ts } }
              log({ ts, kind: 'interactive_demo', objective: o, activityId: act.id, reason: `Three of your last four successes in ${title(o)} used help. ${demo ? 'Try the Concept Playground experiment for it, then' : 'There is no playground for an integrated objective, so'} the next activity allows Level 1 hints only.` })
            }
          }
        }
        if (rec.playground && rec.playground.since < ts) rec.playground = undefined // the next submission after the suggestion

        // ---- cross-module remediation trigger
        const canTrigger = !R.active && !p.passed && (p.context === 'practice' || p.context === 'verification') && p.diagnosis.status === 'identified'
        const suspect = canTrigger ? suspectFor(o, p.diagnosis.subSkill, act.id) : null
        // Watched suspects on this objective: the same one again escalates; otherwise each attempt uses one up.
        let recurred = false
        for (const [k, left] of watch) {
          if (!k.startsWith(`${o}|`)) continue
          if (suspect && k === `${o}|${suspect}`) { recurred = true; watch.delete(k) }
          else if (left <= 1) watch.delete(k)
          else watch.set(k, left - 1)
        }
        if (canTrigger) {
          if (suspect) {
            const prereq = objOf(suspect)!
            // A prerequisite already applied independently is not sent back on the first occurrence.
            if (STATUS_RANK[objectives[prereq].status] < 3 || recurred) openRemediation(a, suspect, ts)
            else {
              watch.set(`${o}|${suspect}`, 2)
              log({ ts, kind: 'continue_practice', objective: o, subSkill: suspect, activityId: act.id, reason: `This mistake is about “${label(suspect)}” (from SO ${prereq}). You’ve already shown SO ${prereq}, so here’s a hint first. If it happens again, we’ll review it with a quick check.` })
            }
          } else if (p.diagnosis.subSkill) log({ ts, kind: 'continue_practice', objective: o, subSkill: p.diagnosis.subSkill, activityId: act.id, reason: `The evidence points to “${label(p.diagnosis.subSkill)}”, which belongs to this objective. Keep practising it here with targeted feedback.` })
        }

        // ---- difficulty adaptation (per objective, at the current level)
        if (!ic && p.context !== 'resume' && act.difficulty === rec.recommendedDifficulty) {
          levelRun[o].push(a)
          const run = levelRun[o]
          const di = DIFFS.indexOf(rec.recommendedDifficulty)
          const lastWins = run.slice(-T.successesToStepUp)
          // R5 (a): three unsuccessful submissions on one activity without improvement in satisfied criteria
          const sat = (x: AttemptView) => x.testsPassed + x.checksPassed
          const onActivity = run.filter((x) => x.activityId === act.id).slice(-3)
          const stuck = !p.passed && onActivity.length === 3 && onActivity.every((x) => !x.passed) && sat(onActivity[1]) <= sat(onActivity[0]) && sat(onActivity[2]) <= Math.max(sat(onActivity[0]), sat(onActivity[1]))
          // R5 (b): the last T.failsToStepDown activities attempted at this level (distinct) all unsuccessful or abandoned
          const recentActs = [...new Set([...run].reverse().map((x) => x.activityId))].slice(0, T.failsToStepDown)
          const failedActs = !p.passed && recentActs.length === T.failsToStepDown && recentActs.every((id) => !run.some((x) => x.activityId === id && x.passed))
          if (stuck || failedActs) {
            const cause = stuck ? `three unsuccessful submissions on “${act.title}” without improvement` : `${T.failsToStepDown} ${DIFFS[di]} activities in a row not completed`
            levelRun[o] = []
            if (di > 0) {
              rec.recommendedDifficulty = DIFFS[di - 1]
              log({ ts, kind: 'easier_activities', objective: o, reason: `${cause[0].toUpperCase()}${cause.slice(1)} on ${title(o)} → recommending ${rec.recommendedDifficulty} activities with more guidance (R5).` })
              log({ ts, kind: 'explain_concept', objective: o, reason: `A conceptual explanation of ${title(o)} is shown before the next activity.` })
              log({ ts, kind: 'interactive_demo', objective: o, reason: `An interactive demonstration in the laboratory is recommended for ${title(o)}.` })
            } else {
              // at Easy there is no easier activity: R5 recommends the laboratory
              const demo = Object.values(content.subSkills).find((s) => s.objective === o && s.demo)?.demo
              if (demo) { const [module, experiment] = demo.split('/'); rec.playground = { module, experiment, since: ts } }
              log({ ts, kind: 'interactive_demo', objective: o, reason: `${cause[0].toUpperCase()}${cause.slice(1)} on ${title(o)} at Easy level → ${demo ? 'the Concept Playground experiment for it is recommended' : 'a conceptual explanation is recommended (no playground for an integrated objective)'} before the next activity (R5).` })
            }
          } else if (di < 2 && lastWins.length === T.successesToStepUp && lastWins.every((x) => x.independent) && new Set(lastWins.map((x) => x.activityId)).size === T.successesToStepUp) {
            rec.recommendedDifficulty = DIFFS[di + 1]
            levelRun[o] = []
            log({ ts, kind: 'increase_difficulty', objective: o, reason: `${T.successesToStepUp} independent successes in a row on different ${DIFFS[di]} activities of ${title(o)} → increasing difficulty to ${rec.recommendedDifficulty} (R3).` })
            log({ ts, kind: 'reduce_assistance', objective: o, reason: `Assistance is reduced at ${rec.recommendedDifficulty} level${rec.recommendedDifficulty === 'hard' ? ' (Level 1 hint only, no voiceover)' : ' (hint levels 1–2)'}.` })
          }
        }

        // ---- status transitions (Table A-2, R13). Challenges never change an objective's record (FR-IC-06).
        if (!ic) {
          const r = rec.reinforcement
          if (r.active && r.unseenSince && independent && p.context === 'practice' && firstSeen.get(act.id)! > r.unseenSince) {
            // FR-CPR-05: no remediation pending, and an activity first seen after it was passed without help
            endReinforcement(o, ts, `reinforced: “${act.title}”, an activity not seen before, passed without help`)
            why = 'an unseen activity passed without help'
          }
          // two consecutive independent failures, on ordinary practice (verification tries follow FR-IV-06 instead)
          const practice = byObjective[o].filter((x) => x.context === 'practice')
          const last2 = practice.slice(-2)
          const twoFails = p.context === 'practice' && last2.length === 2 && last2.every((x) => !x.passed && x.unassisted)
          const v = rec.verification
          if (twoFails && v.passedAt && !r.active && last2.every((x) => firstSeen.get(x.activityId)! > v.passedAt!)) {
            // R13 / FR-CPR-05: Demonstrated → Needs Reinforcement after two consecutive independent failures on unseen items
            const reason = 'two consecutive unsuccessful submissions without help on activities you had not seen, after Demonstrated Competency'
            rec.reinforcement = { active: true, reason, since: ts, source: 'regression', needed: 1, achieved: 0, unseenSince: ts }
            rec.reinforcementHistory.push({ remediationId: '', subSkill: last2[1].diagnosis.subSkill ?? '', reason, startedAt: ts })
            why = 'two consecutive independent failures on unseen activities'
          } else if (twoFails && !v.passedAt && rec.status === 'applying') {
            // Table A-2: Applying Independently → Developing; Applying Independently must be shown again from here
            rec.evidenceSince = ts
            if (v.offeredAt) {
              v.offeredAt = undefined
              v.notPassedAt = ts
              log({ ts, kind: 'verification', objective: o, reason: `Independent Competency Verification for ${title(o)} is withdrawn for now: two consecutive unsuccessful submissions without help. It is offered again once you apply the objective independently again.` })
            }
            why = 'two consecutive unsuccessful submissions without help'
          }
          // Table A-2: three consecutive unsuccessful Easy activities → Needs Development (until the next success)
          if (!p.passed && act.difficulty === 'easy') {
            const ids = new Set<string>()
            for (let i = byObjective[o].length - 1; i >= 0; i--) {
              const x = byObjective[o][i]
              if (x.passed || x.difficulty !== 'easy') break
              ids.add(x.activityId)
            }
            const active = rec.needsDevelopmentSince && !byObjective[o].some((x) => x.passed && x.ts > rec.needsDevelopmentSince!)
            if (ids.size >= 3 && !active) { rec.needsDevelopmentSince = ts; why = 'three Easy activities in a row not completed' }
          }
        }
        refreshStatuses(ts, (x) => (x === o ? why ?? (p.passed ? (independent ? 'independent success' : 'guided success') : 'unsuccessful attempt') : undefined))
        break
      }
    }
  }

  // sub-skill status
  const act = R.active as Remediation | null
  for (const sr of Object.values(subSkills)) {
    const lastInd = sr.lastIndependentAt
    if (act && act.subSkill === sr.id && (act.stage === 'reinforce' || act.stage === 'integration')) sr.status = 'reinforcing'
    else if (sr.lastErrorAt && (!lastInd || lastInd < sr.lastErrorAt)) sr.status = 'weak'
    else if (sr.independentSuccesses >= T.reinforceSuccesses) sr.status = 'developed'
    else if (sr.independentSuccesses + sr.guidedSuccesses > 0) sr.status = 'shown'
    else sr.status = 'not_seen'
    delete sr.lastIndependentAt
  }

  const responses = [...diagResponses.values()]
  const weakSubSkills = [...new Set(responses.filter((r) => !r.correct && !r.skipped).flatMap((r) => r.subSkills))]
  const perObjective: LearnerModel['diagnostic']['perObjective'] = {}
  for (const o of content.sequence) { const d = diagFor(o); if (d) perObjective[o] = d }
  const missingPrerequisites = content.sequence.filter((o) => {
    const d = perObjective[o]
    return d && d.answered > 0 && d.correct === 0 && content.sequence.some((x) => content.objectives[x].genuine.includes(o))
  })

  const abandoned = new Set<string>()
  const abandonedAt: Record<string, string> = {}
  for (const [id, at] of [...attempts.reduce((m, a) => (a.duplicate ? m : m.set(a.activityId, a.ts)), new Map<string, string>())]) {
    const last = presence.get(id)
    if (!passed.has(id) && last?.kind === 'left' && last.ts > at) { abandoned.add(id); abandonedAt[id] = last.ts }
  }

  return {
    thresholds: T,
    attempts,
    objectives,
    subSkills,
    diagnostic: { done: diagDone, responses, perObjective, weakSubSkills, missingPrerequisites, assistance },
    remediations,
    remediation: R.active && ACTIVE_STAGES.has((R.active as Remediation).stage) ? R.active : null,
    decisions,
    passedActivities: passed,
    revealed,
    pendingAssist,
    quickCheckAnswers,
    quickChecks,
    hintRequests,
    diagnosticRuns,
    transfers,
    labRuns,
    misconceptions: [...misconceptions.values()],
    firstSeen,
    abandoned,
    abandonedAt,
    activeMs,
    resets,
  }
}
