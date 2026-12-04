// Read-only questions asked of a LearnerModel: locks, access, context, recommendations, path, indicators.
// Pure functions of (model, content).
import type { ActivityKind, AttemptContext, ChallengeCategory, Difficulty, ModuleId, ObjectiveId, SubSkillId } from '../services/api/types'
import { dependentsOf, practicePool, rubricCriteria } from './content'
import { STATUS_LABEL, STATUS_RANK } from './fold'
import type { ActivityAccess, AttemptView, EngineActivity, EngineContent, LearnerModel, Recommendation } from './types'

const DIFFS: Difficulty[] = ['easy', 'medium', 'hard']
const title = (c: EngineContent, o: ObjectiveId) => `SO ${o} ${c.objectives[o]?.title ?? ''}`
const label = (c: EngineContent, s: SubSkillId) => c.subSkills[s]?.label ?? s
export const statusOf = (m: LearnerModel, o: ObjectiveId) => m.objectives[o]?.status ?? 'not_assessed'
export const atLeastApplying = (m: LearnerModel, o: ObjectiveId) => STATUS_RANK[statusOf(m, o)] >= 3

/** Objectives locked because they build on the sub-skill being reinforced. */
export function blockedByRemediation(m: LearnerModel, c: EngineContent): Set<ObjectiveId> {
  const r = m.remediation
  if (!r) return new Set()
  return new Set(dependentsOf(c, r.objective))
}

/** A sequencing gate (Appendix B, S) is satisfied like a prerequisite, or, when the release enables it, by the skill
 *  check's fast-track flag on the gate objective (FR-PDM-04). */
export const gateSatisfied = (m: LearnerModel, c: EngineContent, g: ObjectiveId) => atLeastApplying(m, g) || (c.gatesByDiagnosticFastTrack && !!m.objectives[g]?.verification.fastTrack)

/** R9 / FR-PDM-05: every genuine prerequisite at Applying Independently or higher (FR-PDM-03) and every enabled
 *  sequencing gate satisfied. Objective level, not module level (FR-PDM-06). */
export function isUnlocked(m: LearnerModel, c: EngineContent, o: ObjectiveId): boolean {
  if (blockedByRemediation(m, c).has(o)) return false
  const obj = c.objectives[o]
  if (!obj) return false
  if (!obj.genuine.every((p) => atLeastApplying(m, p))) return false
  if (!obj.gates.every((g) => gateSatisfied(m, c, g))) return false
  // A genuine prerequisite anywhere below that needs reinforcement keeps its dependents locked.
  for (const p of c.genuineClosure[o]) if (statusOf(m, p) === 'needs_reinforcement') return false
  return true
}

export function missingPrereqs(m: LearnerModel, c: EngineContent, o: ObjectiveId): ObjectiveId[] {
  const obj = c.objectives[o]
  if (!obj) return []
  return [...obj.genuine.filter((p) => !atLeastApplying(m, p)), ...obj.gates.filter((g) => !gateSatisfied(m, c, g))]
}

export function lockReason(m: LearnerModel, c: EngineContent, o: ObjectiveId): string {
  if (isUnlocked(m, c, o)) return ''
  const r = m.remediation
  if (r && blockedByRemediation(m, c).has(o)) return `Locked while you reinforce “${label(c, r.subSkill)}” (${title(c, r.objective)}) — ${title(c, o)} builds on it.`
  const missing = missingPrereqs(m, c, o)
  if (missing.length) return `Needs ${missing.map((p) => `SO ${p}${c.objectives[o].gates.includes(p) ? ' (sequencing gate)' : ''} (now ${STATUS_LABEL[statusOf(m, p)]})`).join(', ')} at Applying Independently or higher.`
  const weak = [...c.genuineClosure[o]].filter((p) => statusOf(m, p) === 'needs_reinforcement')
  return `Locked until ${weak.map((p) => `SO ${p}`).join(', ')} is reinforced.`
}

export function moduleUnlocked(m: LearnerModel, c: EngineContent, module: string) {
  return c.sequence.some((o) => c.objectives[o].module === module && isUnlocked(m, c, o))
}

const diffRank = (d: Difficulty) => DIFFS.indexOf(d)

/** Activities offered while reinforcing the active remediation's sub-skill. */
export function reinforcementPath(m: LearnerModel, c: EngineContent, all = false): EngineActivity[] {
  const r = m.remediation
  if (!r) return []
  const { own, contextual } = practicePool(c, r.subSkill, r.originObjective, r.originActivityId)
  // The sub-skill's own objective first; activities from objectives the student has not unlocked are left out.
  const reachable = (a: EngineActivity) => a.objective === r.objective || a.objective === r.originObjective || c.objectives[a.objective].prereqs.every((p) => atLeastApplying(m, p) || p === r.objective)
  const ownFirst = [...own.filter((a) => a.objective === r.objective), ...own.filter((a) => a.objective !== r.objective && reachable(a))]
  // Prefer contextualized activities when the skill was already demonstrated in isolation.
  let pool = r.contextual ? [...contextual, ...ownFirst] : [...ownFirst, ...contextual]
  pool = pool.filter((a) => a.difficulty !== 'hard' || pool.every((x) => x.difficulty === 'hard'))
  const seen = new Set<string>()
  return pool
    .filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)))
    .sort((x, y) => Number(m.passedActivities.has(x.id)) - Number(m.passedActivities.has(y.id)) || Number(m.revealed.has(x.id)) - Number(m.revealed.has(y.id)) || diffRank(x.difficulty) - diffRank(y.difficulty))
    .slice(0, all ? undefined : 6)
}

/** Integration-focused practice: the reinforced sub-skill combined with the original objective. */
export function integrationPath(m: LearnerModel, c: EngineContent, all = false): EngineActivity[] {
  const r = m.remediation
  if (!r) return []
  // the reinforced sub-skill applied inside the original objective (the fold counts successes on the same pool)
  const { contextual, own } = practicePool(c, r.subSkill, r.originObjective, r.originActivityId)
  let pool = contextual.length ? contextual : own.filter((a) => a.objective === r.originObjective)
  if (!pool.length) pool = own
  return [...pool].sort((x, y) => Number(m.passedActivities.has(x.id)) - Number(m.passedActivities.has(y.id)) || diffRank(x.difficulty) - diffRank(y.difficulty)).slice(0, all ? undefined : 4)
}

/** Whether the student may open / submit an activity right now, and with which context. */
export function activityAccess(m: LearnerModel, c: EngineContent, activityId: string): ActivityAccess {
  const a = c.activities[activityId]
  if (!a) return { allowed: false, readOnly: true, context: null, reason: 'Unknown activity.' }
  const r = m.remediation
  if (r) {
    const sk = `“${label(c, r.subSkill)}”`
    if (activityId === r.originActivityId) {
      if (r.stage === 'resume') return { allowed: true, readOnly: false, context: 'resume', reason: 'Resume your original challenge — your saved code is restored.' }
      return { allowed: true, readOnly: true, context: null, reason: `Your original challenge is saved and read-only. It reopens after you develop ${sk}.` }
    }
    if (r.stage === 'confirm') return { allowed: false, readOnly: true, context: null, reason: `Complete the quick check on ${sk} first.` }
    if (r.stage === 'reinforce') {
      if (reinforcementPath(m, c, true).some((x) => x.id === activityId)) return { allowed: true, readOnly: false, context: 'remediation', reason: `Reinforcement activity for ${sk}.` }
      return { allowed: false, readOnly: true, context: null, reason: `Progress is paused until you develop ${sk}. Only the reinforcement activities are open.` }
    }
    if (r.stage === 'integration' && integrationPath(m, c, true).some((x) => x.id === activityId)) return { allowed: true, readOnly: false, context: 'integration', reason: `Integration practice: combine ${sk} with ${title(c, r.originObjective)}.` }
    // practice already finished in this remediation stays viewable (read-only), so its feedback does not vanish
    const done = r.stage === 'resume' ? 'Reinforcement complete — resume your original challenge.' : `Reinforcement complete — finish the integration practice for ${sk}.`
    if (reinforcementPath(m, c, true).some((x) => x.id === activityId) || integrationPath(m, c, true).some((x) => x.id === activityId)) return { allowed: true, readOnly: true, context: null, reason: done }
    return { allowed: false, readOnly: true, context: null, reason: r.stage === 'resume' ? 'Resume your original challenge first.' : `Finish the integration practice for ${sk} first.` }
  }
  if (a.challenge) {
    const missing = a.challenge.requires.filter((o) => !atLeastApplying(m, o))
    return missing.length
      ? { allowed: false, readOnly: true, context: null, reason: `This integrated challenge opens when ${missing.map((o) => `SO ${o}`).join(', ')} ${missing.length === 1 ? 'is' : 'are'} at Applying Independently or better (R10).` }
      : { allowed: true, readOnly: false, context: 'practice', reason: '' }
  }
  if (!isUnlocked(m, c, a.objective)) return { allowed: false, readOnly: true, context: null, reason: lockReason(m, c, a.objective) }
  // FR-IV-02 / D4: a reserved activity opens only while it counts toward verification; once seen it stays viewable
  if (a.reserved && !verificationActivity(m, c, a.id)) {
    return m.firstSeen.has(a.id)
      ? { allowed: true, readOnly: true, context: null, reason: 'This verification activity is closed: it no longer counts toward verification.' }
      : { allowed: false, readOnly: true, context: null, reason: 'Reserved for Independent Competency Verification. It opens when verification is offered.' }
  }
  return { allowed: true, readOnly: false, context: contextFor(m, c, a), reason: '' }
}

/** Whether the full activity (task, starter code) may be served to the student (FR-IV-02, D4): any non-reserved activity;
 *  a reserved one only while it counts toward verification or after the student has seen it. */
export function activityVisible(m: LearnerModel, c: EngineContent, activityId: string): boolean {
  const a = c.activities[activityId]
  return !!a && (!a.reserved || verificationActivity(m, c, activityId) || m.firstSeen.has(activityId))
}

/** FR-DIAG-04: objectives whose skill-check items are not presented, because a direct genuine prerequisite was failed in
 *  this run (every one of its items answered or skipped, at least one answered, none correct). They stay Not Assessed. */
export function diagnosticWithheld(m: LearnerModel, c: EngineContent): Set<ObjectiveId> {
  const itemsOf = (o: ObjectiveId) => Object.values(c.items).filter((i) => i.purpose === 'diagnostic' && i.objective === o).length
  const failed = (o: ObjectiveId) => {
    const d = m.diagnostic.perObjective[o]
    return !!d && d.answered > 0 && d.correct === 0 && d.total >= itemsOf(o)
  }
  return new Set(c.sequence.filter((o) => c.objectives[o].genuine.some(failed)))
}

function contextFor(m: LearnerModel, c: EngineContent, a: EngineActivity): AttemptContext {
  return verificationActivity(m, c, a.id) ? 'verification' : 'practice'
}

/** Verification is offered (R8) and not passed yet. */
export const inVerification = (m: LearnerModel, o: ObjectiveId) => !!m.objectives[o]?.verification.offeredAt && !m.objectives[o].verification.passedAt

/** Can this activity still count toward verification? A reserved verification activity of the objective (FR-IV-02),
 *  unseen when verification was offered, not passed, and fewer than the allowed evaluated submissions so far. The engine
 *  decides Demonstrated from the log; this only tells the student which tries count. */
export function verificationActivity(m: LearnerModel, c: EngineContent, activityId: string): boolean {
  const a = c.activities[activityId]
  if (!a || a.challenge || !a.reserved || !inVerification(m, a.objective) || (c.objectives[a.objective].kind === 'integrated' && a.difficulty !== 'hard')) return false
  const seen = m.firstSeen.get(activityId)
  if (seen && seen <= m.objectives[a.objective].verification.offeredAt!) return false
  return !m.passedActivities.has(activityId) && verificationTries(m, activityId) < m.thresholds.verificationMaxSubmissions
}
/** The highest hint level open on an activity now (Table 15): Easy 3, Medium 2, Hard practice 1; none during verification;
 *  one level lower after R4; at most Level 1 after R14. The server's T1 must refuse anything above it. */
export function hintCap(m: LearnerModel, c: EngineContent, activityId: string): 0 | 1 | 2 | 3 {
  const a = c.activities[activityId]
  if (!a || verificationActivity(m, c, activityId) || reinforcementCheck(m, c, activityId)) return 0
  let cap = a.difficulty === 'easy' ? 3 : a.difficulty === 'medium' ? 2 : 1
  const limit = a.challenge ? undefined : m.objectives[a.objective]?.assistanceLimit
  if (limit?.lower) cap = Math.max(1, cap - 1)
  if (limit?.levelOne) cap = 1
  return cap as 1 | 2 | 3
}

/** Would a try on this activity be the check of the current reinforcement cycle? An unseen activity of the reinforcement
 *  path once the round is done (any path activity if all were seen before the check). No help on it (Table 15). */
export function reinforcementCheck(m: LearnerModel, c: EngineContent, activityId: string): boolean {
  const r = m.remediation
  if (!r || r.stage !== 'reinforce' || r.phase !== 'check' || !r.checkSince) return false
  const path = reinforcementPath(m, c, true)
  if (!path.some((a) => a.id === activityId)) return false
  const unseen = (id: string) => (m.firstSeen.get(id) ?? '9') >= r.checkSince!
  return unseen(activityId) || !path.some((a) => unseen(a.id))
}

/** Evaluated submissions on an activity (identical resubmissions counted once). */
export const verificationTries = (m: LearnerModel, activityId: string) => m.attempts.filter((x) => x.activityId === activityId && !x.duplicate).length

/** Next activity for an objective at a difficulty: fresh first, then previously failed, avoiding revealed traces. */
export function pickActivity(m: LearnerModel, c: EngineContent, o: ObjectiveId, diff?: Difficulty, exclude?: string): EngineActivity | undefined {
  const d = diff ?? m.objectives[o]?.recommendedDifficulty ?? 'easy'
  const tried = new Map<string, string>()
  for (const at of m.attempts) if (at.objective === o) tried.set(at.activityId, at.ts)
  const weak = new Set((m.objectives[o]?.frequentErrors ?? []).map((e) => e.subSkill).concat(m.diagnostic.weakSubSkills))
  const order = [...DIFFS].sort((x, y) => Math.abs(diffRank(x) - diffRank(d)) - Math.abs(diffRank(y) - diffRank(d)))
  for (const dd of order) {
    const list = (c.byObjective[o] ?? []).filter((a) => a.difficulty === dd && a.id !== exclude && !a.reserved && !m.revealed.has(a.id))
    const targeted = (a: EngineActivity) => [...(c.activitySkills[a.id] ?? [])].some((s) => weak.has(s))
    const fresh = list.filter((a) => !tried.has(a.id))
    const pick = fresh.find(targeted) ?? fresh[0]
    if (pick) return pick
    const failed = list.filter((a) => !m.passedActivities.has(a.id)).sort((x, y) => (tried.get(x.id) ?? '').localeCompare(tried.get(y.id) ?? ''))
    if (failed[0]) return failed[0]
  }
  return (c.byObjective[o] ?? []).find((a) => a.id !== exclude && !a.reserved)
}

const PRIORITY: Record<string, number> = { needs_reinforcement: 0, needs_development: 1, developing: 2, not_assessed: 3, applying: 4 }

/** Objectives in the order this student should work on them (R1: weakest unlocked skill first). Demonstrated objectives
 *  are skipped (R15); Applying Independently comes last, for verification (R8). */
export function prioritizedObjectives(m: LearnerModel, c: EngineContent): ObjectiveId[] {
  return c.sequence
    .filter((o) => isUnlocked(m, c, o) && statusOf(m, o) !== 'demonstrated')
    .sort((x, y) => (PRIORITY[statusOf(m, x)] ?? 9) - (PRIORITY[statusOf(m, y)] ?? 9) || Number(c.objectives[x].kind === 'integrated') - Number(c.objectives[y].kind === 'integrated') || c.sequence.indexOf(x) - c.sequence.indexOf(y))
}

export function recommend(m: LearnerModel, c: EngineContent): Recommendation {
  const r = m.remediation
  if (r) {
    const sk = label(c, r.subSkill)
    const origin = c.objectives[r.originObjective]?.title.toLowerCase()
    if (r.stage === 'confirm') return { kind: 'quick_check', decision: 'revisit_prerequisite', title: `Quick check: ${sk}`, reason: `This mistake is about “${sk}” (from SO ${r.objective}). Let’s do a quick check on it first. Your original challenge and code are saved.`, action: 'Start the quick check', route: '/check', objective: r.objective, subSkill: r.subSkill }
    if (r.stage === 'reinforce') {
      const path = reinforcementPath(m, c, true)
      const next = r.phase === 'check'
        ? path.find((a) => reinforcementCheck(m, c, a.id) && !m.firstSeen.has(a.id)) ?? path.find((a) => reinforcementCheck(m, c, a.id))
        : path.find((a) => !m.passedActivities.has(a.id) && !r.round.attempted.includes(a.id)) ?? path.find((a) => !m.passedActivities.has(a.id)) ?? path[0]
      const cycle = `cycle ${r.failedCycles + 1} of ${m.thresholds.remediationCycles}`
      const reason = r.phase === 'check'
        ? `Check (${cycle}): one activity you have not seen, without hints or other help. Passing it shows “${sk}” is developed and reopens your original challenge.`
        : `Your recent ${origin} activity indicates a possible weakness in “${sk}”. Practise it with a short round (${cycle}; hints are fine here), then one check on an activity you have not seen, without help.`
      return { kind: 'reinforce', decision: 'revisit_prerequisite', title: next?.title ?? sk, reason, action: r.phase === 'check' ? 'Start the check' : 'Continue reinforcement', route: next ? `/activity/${next.id}` : `/so/${r.objective}`, activityId: next?.id, objective: r.objective, subSkill: r.subSkill }
    }
    if (r.stage === 'integration') {
      const next = integrationPath(m, c)[0]
      return { kind: 'integration', decision: 'continue_practice', title: next?.title ?? 'Integration practice', reason: `You developed “${sk}” on its own, but the original challenge still failed. This practice combines it with ${title(c, r.originObjective)} before the challenge reopens.`, action: 'Start integration practice', route: next ? `/activity/${next.id}` : `/so/${r.originObjective}`, activityId: next?.id, objective: r.originObjective, subSkill: r.subSkill }
    }
    return { kind: 'resume', decision: 'resume_challenge', title: c.activities[r.originActivityId]?.title ?? 'Original challenge', reason: r.cycleLimit ? `“${sk}” was not verified after ${m.thresholds.remediationCycles} reinforcement cycles. You may benefit from discussing this programming concept with your instructor. Your original challenge is open again, with your saved code.` : `You developed “${sk}”. Your original code is saved — resume the challenge to show you can integrate the skill.`, action: 'Resume original challenge', route: `/activity/${r.originActivityId}`, activityId: r.originActivityId, objective: r.originObjective, subSkill: r.subSkill }
  }
  // R14: a Concept Playground experiment after too much help, until it is run or the next submission in that objective
  const pg = c.sequence.filter((o) => m.objectives[o].playground).sort((x, y) => (m.objectives[y].playground!.since > m.objectives[x].playground!.since ? 1 : -1))[0]
  if (pg) {
    const { module, experiment } = m.objectives[pg].playground!
    return { kind: 'playground', decision: 'interactive_demo', title: 'Concept Playground', reason: `Three of your last four successes in ${title(c, pg)} used help. A playground experiment shows the idea step by step; your next activity allows Level 1 hints only.`, action: 'Open the experiment', route: `/labs/${module}/${experiment}`, objective: pg }
  }
  if (!m.diagnostic.done && m.attempts.length === 0) {
    return { kind: 'diagnostic', decision: 'continue_practice', title: 'Interactive skill check', reason: 'CForge has no information about your current skills yet. A short hands-on check (no multiple-choice questions) finds what you already know, so you do not repeat it.', action: 'Start skill check', route: '/diagnostic' }
  }
  // a slip on an integrated challenge: contextualized feedback and another challenge of the same category (Table 18)
  const last = m.remediations.at(-1)
  const slipped = last?.stage === 'slip' ? c.activities[last.originActivityId]?.challenge : undefined
  if (slipped) {
    const next = c.challenges.find((x) => x.challenge!.category === slipped.category && x.id !== last!.originActivityId && !m.passedActivities.has(x.id) && activityAccess(m, c, x.id).allowed)
    if (next && !m.attempts.some((x) => x.activityId === next.id)) return { kind: 'integrated', decision: 'integrated_challenge', title: next.title, reason: `The quick check showed every combined skill works on its own, so the difficulty was in putting them together. Try another ${slipped.category} challenge that combines the same skills.`, action: 'Open the challenge', route: `/activity/${next.id}`, activityId: next.id }
  }
  const [o] = prioritizedObjectives(m, c)
  if (!o) {
    // R10: every unlocked objective is demonstrated; offer an integrated challenge that is open and not yet completed
    const ch = c.challenges.find((x) => activityAccess(m, c, x.id).allowed && !challengeDone(m, x.id))
    if (ch) return { kind: 'integrated', decision: 'integrated_challenge', title: ch.title, reason: `Integrated challenge ${ch.challenge!.category}: it combines ${ch.challenge!.requires.map((x) => `SO ${x}`).join(', ')} in one problem you have not practised.`, action: 'Open the challenge', route: `/activity/${ch.id}`, activityId: ch.id }
  }
  if (!o) return { kind: 'done', decision: 'integrated_challenge', title: 'Every unlocked objective is demonstrated', reason: 'Keep the skills sharp with Hard integrated challenges; they check transfer to unfamiliar problems.', action: 'Open integrated challenges', route: '/integrated' }
  const rec = m.objectives[o]
  const obj = c.objectives[o]
  // R8: verification is offered at Applying Independently, or earlier on the skill-check fast track
  const verification = inVerification(m, o) && (rec.status === 'applying' || rec.verification.fastTrack)
  const left = verification ? m.thresholds.verificationActivities - (c.byObjective[o] ?? []).filter((x) => x.reserved && m.passedActivities.has(x.id) && (m.firstSeen.get(x.id) ?? '') > rec.verification.offeredAt!).length : 0
  const a = verification ? verificationPick(m, c, o) : pickActivity(m, c, o)
  const diff = verification ? a?.difficulty ?? 'hard' : rec.recommendedDifficulty
  let reason: string
  let kind: Recommendation['kind'] = obj.kind === 'integrated' ? 'integrated' : 'practice'
  let decision: Recommendation['decision'] = obj.kind === 'integrated' ? 'integrated_challenge' : 'continue_practice'
  if (verification) {
    kind = 'verification'
    decision = 'increase_difficulty'
    reason = `${rec.verification.fastTrack && rec.status !== 'applying' ? `The skill check suggests you already understand ${obj.title.toLowerCase()}.` : `You apply ${obj.title.toLowerCase()} independently.`} Verify it: ${Math.max(1, left)} more reserved Hard ${left === 1 ? 'activity' : 'activities'} you have not seen, with no help and at most ${m.thresholds.verificationMaxSubmissions} submissions each. Passing it marks the objective Demonstrated Competency.`
  } else if (rec.status === 'needs_reinforcement') reason = `${title(c, o)} needs reinforcement: ${rec.reinforcement.reason ?? 'recent attempts were unsuccessful'}. Dependent objectives stay locked until it is reinforced.`
  else if (obj.kind === 'integrated') reason = `You have the prerequisite skills for this integrated objective. It combines ${obj.genuine.map((p) => `SO ${p}`).join(', ')} in one problem.`
  else if (rec.status === 'needs_development') reason = `${rec.diagnostic && rec.diagnostic.correct < rec.diagnostic.answered ? 'The skill check' : 'Your recent attempts'} showed gaps in ${obj.title.toLowerCase()}, and later skills build on it. It comes first, at ${diff} level with more guidance.`
  else if (rec.status === 'developing') reason = `You have ${rec.successes} successful attempt(s) in ${title(c, o)}, but not yet ${m.thresholds.indepForApplying} independent successes on different Medium or Hard activities. Recommended level: ${diff}.`
  else reason = `This is the next skill in the sequence and its prerequisites are in place. Starting at ${diff} level.`
  return { kind, decision, title: a?.title ?? obj.title, reason, action: verification ? 'Verify this skill' : 'Continue learning', route: a ? `/activity/${a.id}` : `/so/${o}`, activityId: a?.id, objective: o }
}

/** The next reserved verification activity: one already started first, then an unopened one. */
function verificationPick(m: LearnerModel, c: EngineContent, o: ObjectiveId): EngineActivity | undefined {
  const open = (c.byObjective[o] ?? []).filter((a) => verificationActivity(m, c, a.id))
  return open.find((a) => m.firstSeen.has(a.id)) ?? open[0]
}

/** A challenge counts as completed only when passed independently (Hard practice rules: a hint makes it guided). */
export const challengeDone = (m: LearnerModel, id: string) => m.attempts.some((a) => a.activityId === id && a.independent)

/** Per category (Table 18): eligibility (R10), the three challenges and whether each is completed independently. */
export function challengeProgress(m: LearnerModel, c: EngineContent) {
  return c.challengeCategories.map((cat) => {
    const list = c.challenges.filter((x) => x.challenge!.category === cat.id)
    return {
      category: cat,
      missing: cat.requires.filter((o) => !atLeastApplying(m, o)),
      challenges: list.map((x) => ({ activity: x, access: activityAccess(m, c, x.id), done: challengeDone(m, x.id), tried: m.attempts.some((a) => a.activityId === x.id) })),
    }
  })
}

export type PathEntry = { objective: ObjectiveId; status: LearnerModel['objectives'][ObjectiveId]['status']; unlocked: boolean; skipped: boolean; difficulty: Difficulty; priority: number | null; reason: string }

/** Every objective with its status, lock reason and skipped-because-demonstrated marker. */
export function learningPath(m: LearnerModel, c: EngineContent): PathEntry[] {
  const order = prioritizedObjectives(m, c)
  return c.sequence.map((o) => {
    const rec = m.objectives[o]
    const unlocked = isUnlocked(m, c, o)
    const skipped = rec.status === 'demonstrated' // R15
    const reason = !unlocked
      ? lockReason(m, c, o)
      : skipped
        ? `Demonstrated: verification passed${rec.verification.fastTrack ? ' on the skill-check fast track' : ''} — skipped; it is revisited only if later work shows a weakness.`
        : inVerification(m, o) && (rec.status === 'applying' || rec.verification.fastTrack)
          ? `Verification offered: ${m.thresholds.verificationActivities} reserved Hard activities you have not seen, with no help.`
          : rec.status === 'needs_reinforcement'
          ? `Reinforcement needed: ${rec.reinforcement.reason ?? ''}`
          : 'Open for practice.'
    return { objective: o, status: rec.status, unlocked, skipped, difficulty: rec.recommendedDifficulty, priority: order.indexOf(o) >= 0 ? order.indexOf(o) + 1 : null, reason }
  })
}

/** Weighted by competency status of the 23 objectives — a progress indicator, not a validated measure. */
export function overall(m: LearnerModel, c: EngineContent) {
  const W: Record<string, number> = { not_assessed: 0, needs_development: 0.15, needs_reinforcement: 0.4, developing: 0.4, applying: 0.75, demonstrated: 1 }
  const statuses = c.sequence.map((o) => statusOf(m, o))
  return {
    demonstrated: statuses.filter((s) => s === 'demonstrated').length,
    applying: statuses.filter((s) => s === 'applying').length,
    completed: [...m.passedActivities].filter((id) => !c.activities[id]?.challenge).length,
    total: c.totalActivities,
    objectives: c.sequence.length,
    progress: statuses.reduce((acc, s) => acc + W[s], 0) / c.sequence.length,
  }
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null)

// ---------------------------------------------------------------- research indicators (proposal Evaluation B; SRS FR-CCA-05/06/12)
// One implementation serves the app (Learning Analytics) and the research recomputation (grading-service
// scripts/recompute-indicators.ts), so both read the same raw evidence the same way. Indicators are computed from the event
// log alone and never change a status. A rate whose denominator is zero is "not available" (`pct: null`), never 0.

/** Measurement window ("the formal intervention period", Evaluation B): evidence recorded at or after `from` and before `to`
 *  (ISO times; a missing end is open). The app passes none (everything after the last reset); the research recomputation
 *  passes the study period and folds the log only up to `to`. */
export type MeasurementWindow = { from?: string; to?: string }
export function inWindow(ts: string | undefined, w?: MeasurementWindow): boolean {
  if (!w || (!w.from && !w.to)) return true
  if (!ts) return false
  const t = Date.parse(ts)
  return (!w.from || t >= Date.parse(w.from)) && (!w.to || t < Date.parse(w.to))
}

/** A rate: n ÷ d. `pct` (rounded whole percent) is null when d is 0: reported as "not available". */
export type Ratio = { n: number; d: number; pct: number | null }
const rate = (n: number, d: number): Ratio => ({ n, d, pct: pct(n, d) })
/** A mean rounded to two decimals; null (not available) when there is nothing to average. */
const mean = (total: number, d: number) => (d ? Math.round((total / d) * 100) / 100 : null)
const before = (a: string, b: string) => Date.parse(a) < Date.parse(b)

/** Evidence records (item 11): abandonment, response time, identical resubmissions, resets, misconception records. */
export function evidence(m: LearnerModel, c?: EngineContent) {
  const real = m.attempts.filter((a) => !a.duplicate)
  // abandonment uses the same activities as SCR and ARC (objective-level; integrated challenges are reported apart)
  const scope = new Set(real.filter((a) => !c?.activities[a.activityId]?.challenge).map((a) => a.activityId))
  const abandoned = [...m.abandoned].filter((id) => scope.has(id)).length
  const times = real.map((a) => a.responseMs).filter((x): x is number => typeof x === 'number').sort((x, y) => x - y)
  const median = times.length ? (times[(times.length - 1) >> 1] + times[times.length >> 1]) / 2 : null
  return {
    attempted: scope.size,
    abandoned,
    abandonmentRate: pct(abandoned, scope.size),
    medianResponseSec: median === null ? null : Math.round(median / 1000),
    timedSubmissions: times.length,
    duplicates: m.attempts.length - real.length,
    resets: m.resets,
    misconceptions: m.misconceptions,
  }
}

/** Provisional benchmarks from the proposal (Table 23). Indicators, not grades; they need instructor validation. */
export const BENCHMARKS = { scr: 80, car: 70, hlcr: 70, arc: 2, rta: 70 } as const

/** One attempted activity, classified with the terms of Evaluation B:
 *  - attempted: at least one evaluated submission in the window (Run is not a submission); identical resubmissions count once;
 *  - completed: a submission passed every test and every mandatory concept check (`completedAt` = the first such submission);
 *  - guided: assistance (hints, tutor questions, narration, concept references; on predict activities the visualizer before
 *    passing or a revealed answer) was used on a submission up to the first success, or on any submission when the activity
 *    was not completed; otherwise independent. Submissions made after the activity was completed do not change it;
 *  - unsuccessfulBeforeSuccess: unsuccessful submissions before the first success (ARC); all of them when not completed;
 *  - satisfied / applicable: rubric (concept-specific) criteria met on the final evaluated submission in the window (CAR;
 *    D10). Test cases decide completion and are kept apart (`testsPassed` / `testsTotal` of that submission);
 *  - abandoned: attempted, not completed, and left (FR-CCA-08), with the leave inside the window. */
export type ActivityRecord = {
  id: string
  objective: ObjectiveId
  module: ModuleId
  difficulty: Difficulty
  kind: ActivityKind
  challenge: { category: ChallengeCategory; transfer: 'near' | 'far' } | null
  submissions: number
  firstAt: string
  completedAt: string | null
  completed: boolean
  guided: boolean
  independentlyCompleted: boolean
  unsuccessful: number
  unsuccessfulBeforeSuccess: number
  satisfied: number
  applicable: number
  testsPassed: number
  testsTotal: number
  abandoned: boolean
}

export function activityRecords(m: LearnerModel, c: EngineContent, w?: MeasurementWindow): ActivityRecord[] {
  const acts = new Map<string, AttemptView[]>()
  for (const a of m.attempts) {
    if (a.duplicate || !c.activities[a.activityId] || !inWindow(a.ts, w)) continue
    const list = acts.get(a.activityId)
    if (list) list.push(a)
    else acts.set(a.activityId, [a])
  }
  return [...acts].map(([id, list]) => {
    const act = c.activities[id]
    const first = list.findIndex((a) => a.passed)
    const counted = first >= 0 ? list.slice(0, first + 1) : list
    const completed = first >= 0
    const guided = counted.some((a) => !a.unassisted)
    const final = list.at(-1)!
    return {
      id,
      objective: act.objective,
      module: c.objectives[act.objective].module,
      difficulty: act.difficulty,
      kind: act.kind,
      challenge: act.challenge ? { category: act.challenge.category, transfer: act.challenge.transfer } : null,
      submissions: list.length,
      firstAt: list[0].ts,
      completedAt: completed ? list[first].ts : null,
      completed,
      guided,
      independentlyCompleted: completed && !guided,
      unsuccessful: list.filter((a) => !a.passed).length,
      unsuccessfulBeforeSuccess: counted.filter((a) => !a.passed).length,
      ...rubricCriteria(final),
      testsPassed: final.testsPassed,
      testsTotal: final.testsTotal,
      abandoned: m.abandoned.has(id) && inWindow(m.abandonedAt?.[id], w),
    }
  })
}

/** RTA when no eligible near-transfer activity was attempted in the window. */
export const RTA_NOT_AVAILABLE = 'Not available: no near-transfer activity assigned after reinforcement has been attempted yet.'

/** Near-transfer assignments (D6) with their eligibility. The near-transfer activity of a reinforcement cycle is its check:
 *  a released practice activity (not a reserved verification task, not a challenge) that exercises the reinforced
 *  sub-skill (tagged with it, or with a sub-skill founded on it and applied in the original objective's context, the same
 *  test as the reinforcement pool), other than the interrupted activity (a different scenario), given after the quick check and a practice round,
 *  to be solved without help. It is eligible only when the student had never opened or attempted it before the check
 *  became due; otherwise it is reported, not counted. When no unseen activity of the sub-skill was left at that time (the
 *  pool was exhausted; the engine then gives a seen one), the reason says so. Window: the try's time. `unseenAtAssignment`
 *  counts the activities of the reinforcement pool (own and contextual, the interrupted one excluded) not yet seen when
 *  the check fell due (computed only with the content). */
export function transferAssignments(m: LearnerModel, w?: MeasurementWindow, c?: EngineContent) {
  return m.transfers.filter((t) => inWindow(t.ts, w)).map((t) => {
    const unseen = Date.parse(t.firstSeenAt) >= Date.parse(t.assignedAt)
    const act = c?.activities[t.activityId]
    const exercises = c ? [...(c.activitySkills[t.activityId] ?? [])].some((x) => x === t.subSkill || c.subSkills[x]?.foundation === t.subSkill) : true
    const released = c ? !!act && !act.reserved && !act.challenge : true
    const unseenAtAssignment = c ? reinforcementPool(c, t.subSkill, t.originObjective, t.originActivityId).filter((a) => (m.firstSeen.get(a.id) ?? '9') >= t.assignedAt).length : null
    const reason =
      t.activityId === t.originActivityId ? 'the resumed (interrupted) activity, not a transfer activity'
      : !released ? 'not a released practice activity (verification task or integrated challenge)'
      : !exercises ? 'does not exercise the reinforced sub-skill'
      : !unseen ? (unseenAtAssignment === 0 ? 'pool exhausted: every released practice activity of the sub-skill had been seen before the check fell due' : 'seen before the assignment (not unseen)')
      : null
    return { ...t, eligible: reason === null, reason, exercisesSubSkill: exercises, unseenAtAssignment, completedIndependently: t.passed && t.independent }
  })
}

/** The reinforcement pool of a cycle, own and contextual (the activities a check may be given on). */
const reinforcementPool = (c: EngineContent, s: SubSkillId, origin: ObjectiveId, exclude: string) => { const p = practicePool(c, s, origin, exclude); return [...new Map([...p.own, ...p.contextual].map((a) => [a.id, a])).values()] }

/** The current reinforcement check, due but not tried yet, when no unseen activity of its sub-skill is left (exhausted). */
export function transferUnavailable(m: LearnerModel, c: EngineContent): { remediationId: string; subSkill: SubSkillId; since: string; reason: string } | null {
  const r = m.remediation
  if (!r || r.stage !== 'reinforce' || r.phase !== 'check' || !r.checkSince) return null
  if (m.transfers.some((t) => t.remediationId === r.id && t.cycle === r.failedCycles + 1)) return null
  const left = reinforcementPool(c, r.subSkill, r.originObjective, r.originActivityId).filter((a) => (m.firstSeen.get(a.id) ?? '9') >= r.checkSince!)
  return left.length ? null : { remediationId: r.id, subSkill: r.subSkill, since: r.checkSince, reason: 'pool exhausted: no unseen released practice activity of the reinforced sub-skill is left, so this cycle cannot give an eligible transfer activity' }
}

/** The five primary indicators, as Table 22 of the proposal (Evaluation B) defines them, on the published objective-level
 *  activities (integrated challenges are reported apart). SCR-Independent/Guided and CAR follow the operational reading
 *  of D10: SCR per activity, completed ÷ attempted, separately over independent and guided attempts; CAR over rubric
 *  criteria. */
export function primaryIndicators(m: LearnerModel, c: EngineContent, w?: MeasurementWindow) {
  const stats = activityRecords(m, c, w).filter((x) => !x.challenge)
  const modules = [...new Set(c.sequence.map((o) => c.objectives[o].module))]
  // SCR: (successfully completed activities ÷ attempted activities) × 100, per module; independent and guided reported apart
  const scr = modules.map((module) => {
    const all = stats.filter((x) => x.module === module)
    const ind = all.filter((x) => !x.guided)
    const gui = all.filter((x) => x.guided)
    return { module, all: rate(all.filter((x) => x.completed).length, all.length), independent: rate(ind.filter((x) => x.completed).length, ind.length), guided: rate(gui.filter((x) => x.completed).length, gui.length) }
  })
  // CAR: (Σ satisfied applicable rubric criteria ÷ Σ applicable rubric criteria) × 100 on the final submission of each
  // attempted activity, per objective; the primary value uses independent activities. An activity without rubric criteria
  // adds nothing to either sum (`withoutCriteria`); an objective with none applicable is not available.
  const sum = (xs: typeof stats) => rate(xs.reduce((t, x) => t + x.satisfied, 0), xs.reduce((t, x) => t + x.applicable, 0))
  const car = c.sequence.map((objective) => {
    const all = stats.filter((x) => x.objective === objective)
    return { objective, activities: all.length, withoutCriteria: all.filter((x) => x.applicable === 0).length, independent: sum(all.filter((x) => !x.guided)), all: sum(all) }
  }).filter((x) => x.activities > 0)
  // HLCR: (Hard activities completed independently ÷ Hard activities attempted) × 100
  const hard = stats.filter((x) => x.difficulty === 'hard')
  const hlcr = rate(hard.filter((x) => x.independentlyCompleted).length, hard.length)
  // ARC: Σ unsuccessful submissions on completed activities ÷ completed activities. Only the submissions before the first
  // success count: once completed, later submissions are not retries. Read with the abandonment rate.
  const done = stats.filter((x) => x.completed)
  const unsuccessful = done.reduce((t, x) => t + x.unsuccessfulBeforeSuccess, 0)
  const arc = { unsuccessful, completed: done.length, value: mean(unsuccessful, done.length) }
  // RTA: (transfer activities completed independently ÷ transfer activities assigned) × 100 after corrective guidance or
  // reinforcement. Assigned = eligible near-transfer activities attempted in the window (unattempted ones are excluded from
  // denominators, Evaluation B); reported apart: assignments not counted (seen before) and checks due but not tried yet.
  const transfers = transferAssignments(m, w, c)
  const eligible = transfers.filter((t) => t.eligible)
  const ratio = rate(eligible.filter((t) => t.completedIndependently).length, eligible.length)
  const pending = m.remediation?.stage === 'reinforce' && m.remediation.phase === 'check' && !m.transfers.some((t) => t.remediationId === m.remediation!.id && t.cycle === m.remediation!.failedCycles + 1) ? 1 : 0
  const unavailable = transferUnavailable(m, c)
  const rta = { ...ratio, available: eligible.length > 0, reason: eligible.length ? null : RTA_NOT_AVAILABLE, notCounted: transfers.length - eligible.length, pending, exhausted: transfers.filter((t) => t.reason?.startsWith('pool exhausted')).length + (unavailable ? 1 : 0) }
  return { scr, car, hlcr, arc, rta }
}

/** The eleven supplementary indicators (proposal, "Supplementary Adaptive Performance Indicators"; SRS FR-CCA-06), each as
 *  its definition states. They enrich interpretation and are kept apart from the five primary indicators. Where a
 *  definition leaves an operational choice open, the choice is stated here and listed for researcher confirmation. */
export function supplementaryIndicators(m: LearnerModel, c: EngineContent, w?: MeasurementWindow) {
  const records = activityRecords(m, c, w)
  const acts = records.filter((x) => !x.challenge)
  const challenges = records.filter((x) => x.challenge)
  const attempts = m.attempts.filter((a) => !a.duplicate && c.activities[a.activityId] && inWindow(a.ts, w))

  // 1. Independent Completion Rate: independently completed ÷ attempted activities × 100, all levels
  const independentCompletion = rate(acts.filter((x) => x.independentlyCompleted).length, acts.length)

  // 2. Guided vs. independent performance: counts and rates of guided and independent successes per objective. Over time:
  //    the research recomputation lists every activity with its completion time (activityRecords).
  const guidedVsIndependent = c.sequence.map((objective) => {
    const xs = acts.filter((x) => x.objective === objective)
    return { objective, attempted: xs.length, independent: rate(xs.filter((x) => x.independentlyCompleted).length, xs.length), guided: rate(xs.filter((x) => x.completed && x.guided).length, xs.length) }
  }).filter((x) => x.attempted > 0)

  // 3. Hint dependency: mean hints and mean highest hint level per attempted activity (the student's hint requests in the
  //    window on the attempted activities, up to the activity's first success; an activity without hints counts as 0).
  //    Hints asked after completion (review) are reported apart and do not count (D31-a, D31-b).
  const byId = new Map(acts.map((x) => [x.id, x]))
  const windowed = m.hintRequests.filter((h) => byId.has(h.activityId) && inWindow(h.ts, w))
  const afterDone = (h: (typeof windowed)[number]) => { const done = byId.get(h.activityId)!.completedAt; return !!done && Date.parse(h.ts) > Date.parse(done) }
  const hints = windowed.filter((h) => !afterDone(h))
  const highest = new Map<string, number>()
  for (const h of hints) highest.set(h.activityId, Math.max(highest.get(h.activityId) ?? 0, h.level))
  const hintDependency = {
    activities: acts.length,
    hints: hints.length,
    meanHints: mean(hints.length, acts.length),
    meanHighestLevel: mean([...highest.values()].reduce((t, x) => t + x, 0), acts.length),
    hintsAfterCompletion: windowed.length - hints.length,
  }

  // 4. Conceptual understanding: correct prediction/explanation items ÷ items presented. Items: the research skill-check run
  //    (D15: the first completed run in the window; a skipped item was presented and is not correct; an item never
  //    presented is not counted) and the quick-check (probe) items in the window.
  const skillCheck = researchSkillCheck(m, c, w)
  const probes = m.quickChecks.filter((q) => inWindow(q.ts, w))
  const conceptual = {
    all: rate(skillCheck.correct + probes.filter((q) => q.correct).length, skillCheck.presented + probes.length),
    diagnostic: rate(skillCheck.correct, skillCheck.presented),
    quickCheck: rate(probes.filter((q) => q.correct).length, probes.length),
    skillCheck,
  }

  // 5. Execution tracing accuracy: correct step/value predictions ÷ prediction prompts, over the evaluated submissions of
  //    predict activities (trace: output lines; memory: memory values). Submissions recorded without the counts are
  //    excluded and reported as `missing`.
  const predict = attempts.filter((a) => a.kind === 'trace' || a.kind === 'memory')
  const counted = predict.filter((a) => a.predictions)
  const tracing = {
    ...rate(counted.reduce((t, a) => t + a.predictions!.correct, 0), counted.reduce((t, a) => t + a.predictions!.prompts, 0)),
    submissions: counted.length,
    missing: predict.length - counted.length,
  }

  // 6. Error correction ability: independently fixed errors ÷ error opportunities. Seeded: each attempted fix (seeded-error)
  //    activity. Own: each other activity with an unsuccessful submission before it was completed (or never completed).
  //    Fixed independently = the activity was then completed independently.
  const seeded = acts.filter((x) => x.kind === 'fix')
  const own = acts.filter((x) => x.kind !== 'fix' && x.unsuccessfulBeforeSuccess > 0)
  const fixed = (xs: ActivityRecord[]) => xs.filter((x) => x.independentlyCompleted).length
  const errorCorrection = { all: rate(fixed(seeded) + fixed(own), seeded.length + own.length), seeded: rate(fixed(seeded), seeded.length), own: rate(fixed(own), own.length) }

  // 7. Performance consistency: independent successes on distinct activities of one objective
  const consistency = c.sequence.map((objective) => ({ objective, distinctIndependent: acts.filter((x) => x.objective === objective && x.independentlyCompleted).length, attempted: acts.filter((x) => x.objective === objective).length }))
    .filter((x) => x.attempted > 0)

  // 8. Misconception recurrence: signature occurrences ÷ opportunities, before vs. after reinforcement. Opportunity = an
  //    evaluated submission on an activity that exercises the signature's sub-skill (or, without one, on an activity of its
  //    objective). Split at the first reinforcement of the signature; `after` is not available until then.
  const misconceptionRecurrence = m.misconceptions.map((r) => {
    const split = r.evidence.find((e) => e.kind === 'reinforced')?.ts ?? null
    const opp = attempts.filter((a) => (r.subSkill ? c.activitySkills[a.activityId]?.has(r.subSkill) : c.activities[a.activityId]?.objective === r.objective))
    const occ = new Set(r.evidence.filter((e) => e.kind === 'attempt').map((e) => e.ref))
    const part = (xs: AttemptView[]) => rate(xs.filter((a) => occ.has(a.eventId)).length, xs.length)
    return {
      objective: r.objective, signature: r.signature, state: r.state, reinforcedAt: split,
      before: part(split ? opp.filter((a) => before(a.ts, split)) : opp),
      after: split ? part(opp.filter((a) => !before(a.ts, split))) : null,
    }
  })

  // 9. Skill integration performance: independent successes ÷ attempts on integrated challenges, by category
  const skillIntegration = {
    all: rate(challenges.filter((x) => x.independentlyCompleted).length, challenges.length),
    byCategory: c.challengeCategories.map((cat) => {
      const xs = challenges.filter((x) => x.challenge!.category === cat.id)
      return { category: cat.id, ...rate(xs.filter((x) => x.independentlyCompleted).length, xs.length) }
    }),
  }

  // 10. Knowledge transfer: independent successes ÷ attempts on transfer tasks, by distance. The practice tasks with a
  //     recorded transfer distance are the integrated challenges (FR-IC-05); objective-level activities do not record one yet.
  const byDistance = (d: 'near' | 'far') => {
    const xs = challenges.filter((x) => x.challenge!.transfer === d)
    return rate(xs.filter((x) => x.independentlyCompleted).length, xs.length)
  }
  const knowledgeTransfer = { near: byDistance('near'), far: byDistance('far') }

  // 11. Abandonment rate: abandoned ÷ attempted activities (context for ARC and SCR)
  const abandonment = rate(acts.filter((x) => x.abandoned).length, acts.length)

  return { independentCompletion, guidedVsIndependent, hintDependency, conceptual, tracing, errorCorrection, consistency, misconceptionRecurrence, skillIntegration, knowledgeTransfer, abandonment }
}

/** D15: the skill-check run used for research: the first completed run whose answers and completion all fall in the window.
 *  Later runs stay recorded and are never preferred, even with a better score; runs are never combined. Not available
 *  (run null) when no completed run qualifies. Counts keep correct, incorrect and skipped answers apart; items of the skill
 *  check that the run never presented are reported as `notPresented`, not as incorrect. */
export function researchSkillCheck(m: LearnerModel, c: EngineContent, w?: MeasurementWindow) {
  const completed = m.diagnosticRuns.filter((r) => r.completedAt)
  const chosen = completed.find((r) => inWindow(r.completedAt, w) && r.responses.every((x) => inWindow(x.ts, w)))
  const bank = Object.values(c.items).filter((i) => i.purpose === 'diagnostic').length
  const rs = chosen?.responses ?? []
  return {
    run: chosen?.run ?? null,
    completedAt: chosen?.completedAt ?? null,
    runsRecorded: m.diagnosticRuns.length,
    runsCompleted: completed.length,
    presented: rs.length,
    correct: rs.filter((x) => x.correct).length,
    incorrect: rs.filter((x) => !x.correct && !x.skipped).length,
    skipped: rs.filter((x) => x.skipped).length,
    notPresented: chosen ? Math.max(0, bank - rs.length) : 0,
    reason: chosen ? null : completed.length ? 'Not available: no completed skill check inside the measurement window.' : 'Not available: no completed skill check.',
  }
}

/** Functional correctness: tests passed ÷ tests run on code submissions. Shown in Learning Analytics; not one of the
 *  proposal's indicators. Compilation alone never counts. */
export function functionalCorrectness(m: LearnerModel, w?: MeasurementWindow): Ratio {
  const code = m.attempts.filter((a) => !a.duplicate && (a.kind === 'code' || a.kind === 'fix') && inWindow(a.ts, w))
  return rate(code.reduce((x, a) => x + a.testsPassed, 0), code.reduce((x, a) => x + a.testsTotal, 0))
}
