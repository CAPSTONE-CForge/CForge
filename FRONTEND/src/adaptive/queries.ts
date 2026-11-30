// Read-only questions asked of a LearnerModel: locks, access, context, recommendations, path, indicators.
// Pure functions of (model, content).
import type { AttemptContext, Difficulty, ObjectiveId, SubSkillId } from '../services/api/types'
import { dependentsOf, practicePool } from './content'
import { STATUS_LABEL, STATUS_RANK } from './fold'
import type { ActivityAccess, EngineActivity, EngineContent, LearnerModel, Recommendation } from './types'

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

/** Prerequisites (objectives, not modules) must be at Applying Independently or higher. */
export function isUnlocked(m: LearnerModel, c: EngineContent, o: ObjectiveId): boolean {
  if (blockedByRemediation(m, c).has(o)) return false
  const obj = c.objectives[o]
  if (!obj) return false
  if (!obj.prereqs.every((p) => atLeastApplying(m, p))) return false
  // A prerequisite anywhere below that needs reinforcement keeps its dependents locked.
  for (const p of c.closure[o]) if (statusOf(m, p) === 'needs_reinforcement') return false
  return true
}

export function missingPrereqs(m: LearnerModel, c: EngineContent, o: ObjectiveId): ObjectiveId[] {
  return (c.objectives[o]?.prereqs ?? []).filter((p) => !atLeastApplying(m, p))
}

export function lockReason(m: LearnerModel, c: EngineContent, o: ObjectiveId): string {
  if (isUnlocked(m, c, o)) return ''
  const r = m.remediation
  if (r && blockedByRemediation(m, c).has(o)) return `Locked while you reinforce “${label(c, r.subSkill)}” (${title(c, r.objective)}) — ${title(c, o)} builds on it.`
  const missing = missingPrereqs(m, c, o)
  if (missing.length) return `Needs ${missing.map((p) => `SO ${p} (now ${STATUS_LABEL[statusOf(m, p)]})`).join(', ')} at Applying Independently or higher.`
  const weak = [...c.closure[o]].filter((p) => statusOf(m, p) === 'needs_reinforcement')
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
  return { allowed: true, readOnly: false, context: contextFor(m, c, a), reason: '' }
}

function contextFor(m: LearnerModel, c: EngineContent, a: EngineActivity): AttemptContext {
  return verificationActivity(m, c, a.id) ? 'verification' : 'practice'
}

/** Verification is offered (R8) and not passed yet. */
export const inVerification = (m: LearnerModel, o: ObjectiveId) => !!m.objectives[o]?.verification.offeredAt && !m.objectives[o].verification.passedAt

/** Can this activity still count toward verification? Unseen when verification was offered, Medium or Hard (Hard only for
 *  integrated objectives), not passed, and fewer than the allowed evaluated submissions so far. The engine decides
 *  Demonstrated from the log; this only tells the student which tries count. */
export function verificationActivity(m: LearnerModel, c: EngineContent, activityId: string): boolean {
  const a = c.activities[activityId]
  if (!a || a.challenge || !inVerification(m, a.objective) || a.difficulty === 'easy' || (c.objectives[a.objective].kind === 'integrated' && a.difficulty !== 'hard')) return false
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
    const list = (c.byObjective[o] ?? []).filter((a) => a.difficulty === dd && a.id !== exclude && !m.revealed.has(a.id))
    const targeted = (a: EngineActivity) => [...(c.activitySkills[a.id] ?? [])].some((s) => weak.has(s))
    const fresh = list.filter((a) => !tried.has(a.id))
    const pick = fresh.find(targeted) ?? fresh[0]
    if (pick) return pick
    const failed = list.filter((a) => !m.passedActivities.has(a.id)).sort((x, y) => (tried.get(x.id) ?? '').localeCompare(tried.get(y.id) ?? ''))
    if (failed[0]) return failed[0]
  }
  return (c.byObjective[o] ?? []).find((a) => a.id !== exclude)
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
    return { kind: 'resume', decision: 'resume_challenge', title: c.activities[r.originActivityId]?.title ?? 'Original challenge', reason: r.cycleLimit ? `“${sk}” was not verified after ${m.thresholds.remediationCycles} reinforcement cycles, so CForge suggests talking with your instructor about it. Your original challenge is open again, with your saved code.` : `You developed “${sk}”. Your original code is saved — resume the challenge to show you can integrate the skill.`, action: 'Resume original challenge', route: `/activity/${r.originActivityId}`, activityId: r.originActivityId, objective: r.originObjective, subSkill: r.subSkill }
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
  const left = verification ? m.thresholds.verificationActivities - (c.byObjective[o] ?? []).filter((x) => m.passedActivities.has(x.id) && (m.firstSeen.get(x.id) ?? '') > rec.verification.offeredAt!).length : 0
  const a = verification ? verificationPick(m, c, o) : pickActivity(m, c, o)
  const diff = verification ? a?.difficulty ?? 'hard' : rec.recommendedDifficulty
  let reason: string
  let kind: Recommendation['kind'] = obj.kind === 'integrated' ? 'integrated' : 'practice'
  let decision: Recommendation['decision'] = obj.kind === 'integrated' ? 'integrated_challenge' : 'continue_practice'
  if (verification) {
    kind = 'verification'
    decision = 'increase_difficulty'
    reason = `${rec.verification.fastTrack && rec.status !== 'applying' ? `The skill check suggests you already understand ${obj.title.toLowerCase()}.` : `You apply ${obj.title.toLowerCase()} independently.`} Verify it: ${Math.max(1, left)} more ${left === 1 ? 'activity' : 'activities'} you have not seen, at least one Hard${obj.kind === 'integrated' ? ' (all Hard here)' : ''}, with no help and at most ${m.thresholds.verificationMaxSubmissions} submissions each. Passing it marks the objective Demonstrated Competency.`
  } else if (rec.status === 'needs_reinforcement') reason = `${title(c, o)} needs reinforcement: ${rec.reinforcement.reason ?? 'recent attempts were unsuccessful'}. Dependent objectives stay locked until it is reinforced.`
  else if (obj.kind === 'integrated') reason = `You have the prerequisite skills for this integrated objective. It combines ${obj.prereqs.map((p) => `SO ${p}`).join(', ')} in one problem.`
  else if (rec.status === 'needs_development') reason = `${rec.diagnostic && rec.diagnostic.correct < rec.diagnostic.answered ? 'The skill check' : 'Your recent attempts'} showed gaps in ${obj.title.toLowerCase()}, and later skills build on it. It comes first, at ${diff} level with more guidance.`
  else if (rec.status === 'developing') reason = `You have ${rec.successes} successful attempt(s) in ${title(c, o)}, but not yet ${m.thresholds.indepForApplying} independent successes on different Medium or Hard activities. Recommended level: ${diff}.`
  else reason = `This is the next skill in the sequence and its prerequisites are in place. Starting at ${diff} level.`
  return { kind, decision, title: a?.title ?? obj.title, reason, action: verification ? 'Verify this skill' : 'Continue learning', route: a ? `/activity/${a.id}` : `/so/${o}`, activityId: a?.id, objective: o }
}

/** An unseen verification activity: Hard first while no Hard one has been verified, then Medium (Hard only for integrated). */
function verificationPick(m: LearnerModel, c: EngineContent, o: ObjectiveId): EngineActivity | undefined {
  const open = (c.byObjective[o] ?? []).filter((a) => verificationActivity(m, c, a.id))
  const offered = m.objectives[o].verification.offeredAt!
  const hardDone = (c.byObjective[o] ?? []).some((a) => a.difficulty === 'hard' && m.passedActivities.has(a.id) && (m.firstSeen.get(a.id) ?? '') > offered)
  return open.find((a) => a.difficulty === 'hard' && !m.firstSeen.has(a.id)) ?? (hardDone ? open.find((a) => !m.firstSeen.has(a.id)) : undefined) ?? open[0]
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
          ? `Verification offered: ${m.thresholds.verificationActivities} activities you have not seen, at least one Hard, with no help.`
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

/** Evidence records (item 11): abandonment, response time, identical resubmissions, resets, misconception records. */
export function evidence(m: LearnerModel) {
  const real = m.attempts.filter((a) => !a.duplicate)
  const attempted = new Set(real.map((a) => a.activityId)).size
  const times = real.map((a) => a.responseMs).filter((x): x is number => typeof x === 'number').sort((x, y) => x - y)
  const median = times.length ? (times[(times.length - 1) >> 1] + times[times.length >> 1]) / 2 : null
  return {
    attempted,
    abandoned: m.abandoned.size,
    abandonmentRate: pct(m.abandoned.size, attempted),
    medianResponseSec: median === null ? null : Math.round(median / 1000),
    timedSubmissions: times.length,
    duplicates: m.attempts.length - real.length,
    resets: m.resets,
    misconceptions: m.misconceptions,
  }
}

/** Provisional benchmarks from the proposal (Table 23). Indicators, not grades; they need instructor validation. */
export const BENCHMARKS = { scr: 80, car: 70, hlcr: 70, arc: 2, rta: 70 } as const

const rate = (n: number, d: number) => ({ n, d, pct: pct(n, d) })

/** The five primary indicators, exactly as Table 22 of the proposal (Evaluation B) defines them.
 *  - Attempted activity: at least one evaluated submission; identical resubmissions are counted once.
 *  - Successfully completed: a submission passed every test and every mandatory concept check.
 *  - Independent: no assistance was used on the activity at all (hints, tutor questions, narration, concept references,
 *    and on predict activities the visualizer before passing or a revealed answer); otherwise the activity is guided.
 *  - Measurement window: everything after the last reset. */
export function primaryIndicators(m: LearnerModel, c: EngineContent) {
  // the 345 activities only: integrated challenges are reported apart (challengeProgress)
  const real = m.attempts.filter((a) => !a.duplicate && !c.activities[a.activityId]?.challenge)
  const assisted = (a: (typeof real)[number]) => (a.passed ? !a.independent : a.assistance.hintMax > 0 || a.assistance.visualizerBeforePass || a.assistance.revealed || !!a.assistance.help?.length)
  const acts = new Map<string, typeof real>()
  for (const a of real) (acts.get(a.activityId) ?? acts.set(a.activityId, []).get(a.activityId)!).push(a)
  const stats = [...acts].map(([id, list]) => {
    const act = c.activities[id]
    const completed = list.some((a) => a.passed)
    const guided = list.some(assisted)
    const final = list.at(-1)!
    const applicable = Math.max(act.testSkills.length + act.checkSkills.length, final.testsTotal + final.checksTotal, 1)
    return {
      id, objective: act.objective, module: c.objectives[act.objective].module, difficulty: act.difficulty,
      completed, guided, independentlyCompleted: completed && !guided,
      unsuccessful: list.filter((a) => !a.passed).length,
      satisfied: final.testsPassed + final.checksPassed, applicable,
    }
  })
  const modules = [...new Set(c.sequence.map((o) => c.objectives[o].module))]
  // SCR: (successfully completed activities ÷ attempted activities) × 100, per module; independent and guided reported apart
  const scr = modules.map((module) => {
    const all = stats.filter((x) => x.module === module)
    const ind = all.filter((x) => !x.guided)
    const gui = all.filter((x) => x.guided)
    return { module, all: rate(all.filter((x) => x.completed).length, all.length), independent: rate(ind.filter((x) => x.completed).length, ind.length), guided: rate(gui.filter((x) => x.completed).length, gui.length) }
  })
  // CAR: (Σ satisfied applicable criteria ÷ Σ applicable criteria) × 100 on the final submission of each attempted activity, per objective;
  // the primary value uses independent activities. Criteria = the activity's tests and mandatory concept checks.
  const sum = (xs: typeof stats) => rate(xs.reduce((t, x) => t + x.satisfied, 0), xs.reduce((t, x) => t + x.applicable, 0))
  const car = c.sequence.map((objective) => {
    const all = stats.filter((x) => x.objective === objective)
    return { objective, activities: all.length, independent: sum(all.filter((x) => !x.guided)), all: sum(all) }
  }).filter((x) => x.activities > 0)
  // HLCR: (Hard activities completed independently ÷ Hard activities attempted) × 100
  const hard = stats.filter((x) => x.difficulty === 'hard')
  const hlcr = rate(hard.filter((x) => x.independentlyCompleted).length, hard.length)
  // ARC: Σ unsuccessful submissions on completed activities ÷ number of completed activities (read with the abandonment rate)
  const done = stats.filter((x) => x.completed)
  const unsuccessful = done.reduce((t, x) => t + x.unsuccessful, 0)
  const arc = { unsuccessful, completed: done.length, value: done.length ? Math.round((unsuccessful / done.length) * 100) / 100 : null }
  // RTA: (transfer activities completed independently ÷ transfer activities assigned) × 100. CForge has no variant families yet,
  // so the near-transfer task assigned after reinforcement is the interrupted challenge, resumed in context.
  const assigned = m.remediations.filter((r) => r.resumeAttempts > 0 || r.stage === 'resume' || r.stage === 'done' || r.stage === 'integration')
  const transferred = assigned.filter((r) => real.some((a) => a.activityId === r.originActivityId && a.context === 'resume' && a.passed && a.independent && a.ts >= r.startedAt))
  const rta = rate(transferred.length, assigned.length)
  // supplementary: Independent Completion Rate (the "hint-less" construct), passes made without assistance ÷ all passes
  const passes = real.filter((a) => a.passed)
  const icr = rate(passes.filter((a) => a.independent).length, passes.length)
  return { scr, car, hlcr, arc, rta, icr }
}

/** Skill indicators computed only from recorded interactions. Compilation alone never counts. */
export function indicators(m: LearnerModel, c: EngineContent) {
  const at = m.attempts.filter((a) => !a.duplicate) // identical resubmissions are counted once
  const code = at.filter((a) => a.kind === 'code' || a.kind === 'fix')
  const trace = at.filter((a) => a.kind === 'trace')
  const fixes = at.filter((a) => a.kind === 'fix')
  const perActivity = new Map<string, typeof at>()
  for (const a of at) (perActivity.get(a.activityId) ?? perActivity.set(a.activityId, []).get(a.activityId)!).push(a)
  const solved = [...perActivity.values()].filter((l) => l.some((x) => x.passed))
  const integ = at.filter((a) => c.objectives[a.objective]?.kind === 'integrated' || a.context === 'resume' || a.context === 'integration')
  const hardFirst = at.filter((a) => a.difficulty === 'hard' && a.submissionNo === 1)
  const items = m.diagnostic.responses.filter((r) => !r.skipped)
  return {
    functional: pct(code.reduce((x, a) => x + a.testsPassed, 0), code.reduce((x, a) => x + a.testsTotal, 0)),
    conceptual: pct(items.filter((r) => r.correct).length + m.quickCheckAnswers.correct, items.length + m.quickCheckAnswers.total),
    tracing: trace.length ? Math.round((trace.reduce((x, a) => x + (a.traceAccuracy ?? 0), 0) / trace.length) * 100) : null,
    errorCorrection: pct(new Set(fixes.filter((a) => a.passed).map((a) => a.activityId)).size, new Set(fixes.map((a) => a.activityId)).size),
    hintDependency: pct(at.filter((a) => a.assistance.hintMax > 0).length, at.length),
    consistency: pct(solved.length, perActivity.size),
    integration: pct(integ.filter((a) => a.passed).length, integ.length),
    transfer: pct(hardFirst.filter((a) => a.passed).length, hardFirst.length),
    guided: at.filter((a) => a.guided).length,
    independent: at.filter((a) => a.independent).length,
  }
}
