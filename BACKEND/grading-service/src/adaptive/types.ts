// Types for the adaptive engine. The engine is a pure function:
//   buildModel(events, content, thresholds) → LearnerModel
// It imports nothing from React, storage or the content bank, so the backend can run the same rules.
import type {
  ActivityKind,
  AttemptContext,
  AssistHelp,
  AttemptPayload,
  ChallengeCategoryDTO,
  ChallengeMeta,
  CompetencyStatus,
  Difficulty,
  ItemPurpose,
  ModuleId,
  ObjectiveId,
  SubSkillId,
  Thresholds,
} from '../services/api/types'

/** `genuine`: genuine prerequisites (G); `gates`: enabled sequencing gates (S); `prereqs`: both (SRS Appendix B). */
export type EngineObjective = { id: ObjectiveId; module: ModuleId; kind: 'technical' | 'integrated'; title: string; prereqs: ObjectiveId[]; genuine: ObjectiveId[]; gates: ObjectiveId[] }
export type EngineSubSkill = { id: SubSkillId; objective: ObjectiveId; label: string; foundation?: SubSkillId; demo?: string }
/** `challenge`: a cross-module integrated challenge (Table 18). It is in `activities` but not in `byObjective`, the totals or
 *  any reinforcement pool, and it never changes an objective's status. */
export type EngineActivity = { id: string; objective: ObjectiveId; difficulty: Difficulty; kind: ActivityKind; title: string; skillsUsed: SubSkillId[]; testSkills: SubSkillId[][]; checkSkills: SubSkillId[][]; challenge?: ChallengeMeta; reserved?: boolean }
/** `type`: the item format (build, order, memory, ...), for the two-format fast-track rule (FR-DIAG-07). */
export type EngineItem = { id: string; purpose: ItemPurpose; objective: ObjectiveId; subSkills: SubSkillId[]; type?: string }

/** Content as the engine sees it, with precomputed indices. Build it with `indexContent`. */
export type EngineContent = {
  sequence: ObjectiveId[]
  objectives: Record<ObjectiveId, EngineObjective>
  subSkills: Record<SubSkillId, EngineSubSkill>
  activities: Record<string, EngineActivity>
  items: Record<string, EngineItem>
  byObjective: Record<ObjectiveId, EngineActivity[]>
  /** Candidate prerequisites, direct and indirect: the objectives a weakness can be traced back to (R7, FR-PDM-07), over
   *  the authored `related` scope and the genuine prerequisites. Objectives built on a sub-skill under reinforcement are
   *  locked with it. */
  closure: Record<ObjectiveId, Set<ObjectiveId>>
  /** Genuine prerequisites (G), direct and indirect: one of them at Needs Reinforcement keeps the objective locked. */
  genuineClosure: Record<ObjectiveId, Set<ObjectiveId>>
  /** FR-PDM-04: a sequencing gate also counts as satisfied by the skill check's fast-track flag (off by default). */
  gatesByDiagnosticFastTrack: boolean
  /** Every sub-skill an activity exercises (skillsUsed ∪ test tags ∪ check tags). */
  activitySkills: Record<string, Set<SubSkillId>>
  totalActivities: number
  /** Integrated challenges IC-1 to IC-5 (Table 18), in catalogue order, and their categories. */
  challenges: EngineActivity[]
  challengeCategories: ChallengeCategoryDTO[]
}

export type AttemptView = AttemptPayload & {
  eventId: string
  ts: string
  /** Passed without hints, without the visualizer before passing, and without a revealed answer. */
  independent: boolean
  /** No assistance at all on this submission (passed or not); an unsuccessful unassisted submission is an independent failure. */
  unassisted: boolean
  guided: boolean
  /** Identical to an earlier submission on the same activity: listed, but counted once (the engine ignores it). */
  duplicate: boolean
}

export type MisconceptionState = 'suspected' | 'probable' | 'supported' | 'resolved'
export type MisconceptionEvidence = { ts: string; kind: 'attempt' | 'diagnostic' | 'probe_failed' | 'reinforced' | 'unseen_success'; ref: string }
/** One misconception signature (an error pattern, or a sub-skill when no pattern applies) of one student in one objective.
 *  Records are evidence only: they never change a competency status. */
export type MisconceptionRecord = {
  objective: ObjectiveId
  signature: string
  subSkill: SubSkillId | null
  state: MisconceptionState
  /** Failed submissions that showed the signature (identical resubmissions counted once). */
  occurrences: number
  firstAt: string
  lastAt: string
  reinforcedAt?: string
  resolvedAt?: string
  evidence: MisconceptionEvidence[]
}
/** The transitions are NOT in the proposal: these are the team's proposed rules, pending team confirmation (PROPOSAL_EXCERPTS.md). */
export type MisconceptionRules = {
  /** Occurrences of the same signature within the objective that make it probable (R6 uses 2). */
  occurrencesForProbable: number
  /** Resolved only after reinforcement of that signature; false would let an unseen independent success alone resolve it. */
  resolveNeedsReinforcement: boolean
}

export type DiagnosticObjective = { total: number; answered: number; correct: number; skipped: number; strong: boolean }

export type DiagnosticSummary = {
  done: boolean
  /** `skipped`: the student chose to skip the item (it was presented). `ts`: when it was answered. */
  responses: { itemId: string; objective: ObjectiveId; subSkills: SubSkillId[]; correct: boolean; skipped: boolean; ts?: string }[]
  perObjective: Partial<Record<ObjectiveId, DiagnosticObjective>>
  weakSubSkills: SubSkillId[]
  missingPrerequisites: ObjectiveId[]
  assistance: 'full' | 'moderate' | 'light' | null
}

export type ReinforcementEntry = { remediationId: string; subSkill: SubSkillId; reason: string; startedAt: string; endedAt?: string; outcome?: string }

export type CompetencyRecord = {
  objective: ObjectiveId
  status: CompetencyStatus
  recommendedDifficulty: Difficulty
  activitiesAttempted: number
  attempts: number
  successes: number
  failures: number
  independentSuccesses: number
  guidedSuccesses: number
  /** Distinct activities passed independently, by difficulty. */
  independentByDifficulty: Record<Difficulty, string[]>
  frequentErrors: { subSkill: SubSkillId; count: number }[]
  hintUsage: { tries: number; maxLevel: number }
  prerequisites: ObjectiveId[]
  integrated: { resumed: number; resumedPassed: number }
  reachedApplying: boolean
  /** Independent Competency Verification (R8, Table 17). `offeredAt`: reached Applying Independently, or a strong skill
   *  check set the fast-track flag. `passedAt`: verification passed, so the status is Demonstrated Competency. */
  verification: {
    offeredAt?: string; fastTrack: boolean; passedAt?: string; activities: string[]
    /** FR-IV-06: the last offer could no longer be passed (or was withdrawn); it is offered again only after renewed
     *  independent evidence (an independent success on a Medium or Hard practice activity after this time). */
    notPassedAt?: string
    /** FR-IV-08: verification is deferred, not waived, because too few unseen reserved activities remain. */
    deferredAt?: string
    /** The CAR condition could not be decided: a qualifying submission recorded no rubric criteria (e.g. evaluated before
     *  the activity had criteria). Not satisfied, not failed: a new evaluated submission of that activity supplies them. */
    carPendingAt?: string
  }
  /** Table A-2: Applying Independently → Developing after two consecutive independent failures. Evidence for Applying
   *  Independently counts again from this time. */
  evidenceSince?: string
  /** Table A-2: three consecutive unsuccessful Easy activities. Needs Development until a success after this time. */
  needsDevelopmentSince?: string
  /** R4 / R14: guidance limited until the next activity of this objective is completed. `lower`: one level below the
   *  activity's usual maximum (R4); `levelOne`: at most Level 1 (R14). */
  assistanceLimit?: { lower: boolean; levelOne: boolean; fromActivity: string; since: string; reason: string }
  /** R14: the Concept Playground experiment recommended for this objective, until it is run or the next submission. */
  playground?: { module: string; experiment: string; since: string }
  diagnostic?: DiagnosticObjective
  /** Set while the objective needs reinforcement, with the reason shown to the student. */
  reinforcement: {
    active: boolean; reason?: string; since?: string; source?: 'remediation' | 'regression'; needed: number; achieved: number
    /** FR-CPR-05: set once no remediation is pending on the objective; an independent success on an activity first seen
     *  after this time ends the reinforcement. */
    unseenSince?: string
  }
  reinforcementHistory: ReinforcementEntry[]
}

export type SubSkillRecord = {
  id: SubSkillId
  independentSuccesses: number
  guidedSuccesses: number
  errors: number
  lastErrorAt?: string
  status: 'not_seen' | 'shown' | 'weak' | 'reinforcing' | 'developed'
}

export type RemediationStage = 'confirm' | 'reinforce' | 'integration' | 'resume' | 'done' | 'slip' | 'superseded' | 'released'

export type Remediation = {
  id: string
  originAttemptId: string
  originActivityId: string
  originObjective: ObjectiveId
  originCode: string
  subSkill: SubSkillId
  objective: ObjectiveId
  /** The sub-skill the evidence named before it was traced to a prerequisite (may equal subSkill). */
  diagnosedSubSkill: SubSkillId
  reason: string
  stage: RemediationStage
  quickCheck: { items: string[]; responses: { itemId: string; correct: boolean }[] }
  /** The skill had been applied independently before, so contextualized practice is preferred. */
  contextual: boolean
  needed: number
  achieved: number
  integrationNeeded: number
  integrationAchieved: number
  resumeAttempts: number
  /** Reinforcement cycle (Part E, steps 7–8): a practice round, then one unseen, unassisted check (`checkSince` = when the
   *  check became due). `failedCycles`: checks not passed; R12 at `remediationCycles` sets `cycleLimit`. */
  phase: 'practice' | 'check'
  round: { attempted: string[]; passed: string[] }
  checkSince?: string
  /** The unseen, unassisted check of the cycle was passed (FR-RM-09). */
  checkPassedAt?: string
  failedCycles: number
  cycleLimit?: boolean
  startedAt: string
  endedAt?: string
  outcome?: string
}

export type DecisionKind =
  | 'continue_practice'
  | 'explain_concept'
  | 'interactive_demo'
  | 'easier_activities'
  | 'increase_difficulty'
  | 'reduce_assistance'
  | 'revisit_prerequisite'
  | 'integrated_challenge'
  | 'resume_challenge'
  // records that are not recommendations
  | 'status_change'
  | 'diagnostic'
  | 'quick_check'
  | 'guided_success'
  | 'verification'
  | 'integration_confirmed'
  | 'instructor_consultation'

export type Decision = { ts: string; kind: DecisionKind; reason: string; objective?: ObjectiveId; subSkill?: SubSkillId; activityId?: string; remediationId?: string }

export type LearnerModel = {
  thresholds: Thresholds
  attempts: AttemptView[]
  objectives: Record<ObjectiveId, CompetencyRecord>
  subSkills: Record<SubSkillId, SubSkillRecord>
  diagnostic: DiagnosticSummary
  remediations: Remediation[]
  /** The active remediation (stage confirm/reinforce/integration/resume), if any. */
  remediation: Remediation | null
  decisions: Decision[]
  passedActivities: Set<string>
  /** Trace activities whose answer has been revealed (visualizer unlocked after repeated wrong tries). */
  revealed: Set<string>
  /** Assistance opened since the last attempt, per activity. */
  pendingAssist: Record<string, { hintMax: 0 | 1 | 2 | 3; visualizer: boolean; help: AssistHelp[] }>
  quickCheckAnswers: { correct: number; total: number }
  /** Each quick-check (probe) answer, in order. */
  quickChecks: { ts: string; correct: boolean }[]
  /** Each hint request (assist event of kind hint), in order: for hint dependency (FR-CCA-06). */
  hintRequests: { activityId: string; level: 1 | 2 | 3; ts: string }[]
  /** Every skill-check run in order (run 1, then +1 after each retake), with its answers (one per item) and when it was
   *  completed. All runs are kept; research uses the first completed run in the window (D15). */
  diagnosticRuns: { run: number; completedAt?: string; responses: { itemId: string; objective: ObjectiveId; correct: boolean; skipped: boolean; ts: string }[] }[]
  /** Near-transfer assignments (D6): each try of the unseen, unassisted check of a reinforcement cycle, i.e. a released,
   *  non-reserved practice activity of the reinforced sub-skill other than the interrupted one. `assignedAt` = when the
   *  check became due; `firstSeenAt` = the student's first exposure to that activity (opened or attempted). */
  transfers: { remediationId: string; cycle: number; subSkill: SubSkillId; reinforcedObjective: ObjectiveId; originActivityId: string; originObjective: ObjectiveId; activityId: string; objective: ObjectiveId; assignedAt: string; firstSeenAt: string; attemptId: string; ts: string; passed: boolean; independent: boolean; distance: 'near' }[]
  labRuns: number
  misconceptions: MisconceptionRecord[]
  /** When each activity was first opened or attempted (an activity not in here is unseen). */
  firstSeen: Map<string, string>
  /** Attempted, not completed, and left (another page, closed tab, ended session) after its last submission. */
  abandoned: Set<string>
  /** When each abandoned activity was left. */
  abandonedAt: Record<string, string>
  /** Visible time per activity, summed over visits that were closed (ms). */
  activeMs: Record<string, number>
  /** Times Reset progress was used; only events after the last one are folded. */
  resets: string[]
}

export type Recommendation = {
  kind: 'diagnostic' | 'quick_check' | 'reinforce' | 'integration' | 'resume' | 'playground' | 'practice' | 'verification' | 'integrated' | 'done'
  decision: DecisionKind
  title: string
  reason: string
  action: string
  route: string
  activityId?: string
  objective?: ObjectiveId
  subSkill?: SubSkillId
}

export type ActivityAccess = { allowed: boolean; readOnly: boolean; context: AttemptContext | null; reason: string }
