// CForge API DTOs — the single source of truth for docs/API_CONTRACT.md.
// The backend team implements these shapes; the mock services return exactly the same shapes.
// Contract version: 1 (base path /api/v1) — DRAFT, to be agreed with the backend team.
// Do not change a shape without updating API_CONTRACT.md.

// ---------------------------------------------------------------- identifiers
export type ObjectiveId =
  | '1.1' | '1.2' | '1.3' | '1.4' | '1.5' | '1.6' | '1.7' | '1.8'
  | '3.1' | '3.2' | '3.3' | '3.4' | '3.5' | '3.6' | '3.7'
  | '2.1' | '2.2' | '2.3' | '2.4' | '2.5' | '2.6' | '2.7' | '2.8'
export type ModuleId = 'functions' | 'pointers' | 'params'
/** Sub-skill id, `<objective>.<slug>`, e.g. `1.4.store-return`. */
export type SubSkillId = string
export type Difficulty = 'easy' | 'medium' | 'hard'
export type ActivityKind = 'code' | 'trace' | 'fix' | 'build' | 'memory'
export type GradingMode = 'function' | 'program'
export type CompetencyStatus =
  | 'not_assessed'
  | 'needs_development'
  | 'developing'
  | 'applying'
  | 'demonstrated'
  | 'needs_reinforcement'
/** Why an attempt was made. Decided by the client's adaptive engine and sent with every evaluation. */
export type AttemptContext = 'practice' | 'verification' | 'remediation' | 'integration' | 'resume'
export type ItemType = 'build' | 'order' | 'memory' | 'arrow' | 'repair' | 'params' | 'minitask'
export type ItemPurpose = 'diagnostic' | 'quickcheck'
export type ISODate = string

// ---------------------------------------------------------------- errors
export type ApiErrorCode =
  | 'BAD_REQUEST' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'VALIDATION' | 'INTERNAL'
  | 'EMAIL_NOT_VERIFIED' | 'EMAIL_IN_USE' | 'ALREADY_VERIFIED' | 'RATE_LIMITED' | 'WRONG_PASSWORD'
export type ApiErrorBody = { error: { code: ApiErrorCode; message: string; details?: Record<string, unknown> } }

// ---------------------------------------------------------------- auth
/** `demo` is set only for "Demo data — simulated student" accounts created by a demo scenario. */
export type DemoTag = { scenario: 'A' | 'B' | 'C' | 'D' | 'E'; title: string }
// emailVerified: the server always sends it. Demo mode treats a missing value on older local accounts as verified; API mode treats it as not verified.
export type StudentDTO = { id: string; displayName: string; email: string; createdAt: ISODate; demo?: DemoTag | null; emailVerified?: boolean }
export type RegisterRequest = { displayName: string; email: string; password: string; demo?: DemoTag }
export type LoginRequest = { email: string; password: string }
export type SessionDTO = { token: string; expiresAt: ISODate; student: StudentDTO }
// email verification (A1, A5–A8 in docs/API_CONTRACT.md)
export type RegisterResult = { status: 'pending_verification' | 'verified'; email: string; session: SessionDTO }
export type ResendResult = { status: 'ok' } | { status: 'rate_limited'; retryAfterSec: number }
/** A6. `session` (when the server sends it) signs the student in on any device; without it the student signs in. */
/** A10: the reset link's state. */
export type ResetResult = { status: 'ok' | 'invalid' | 'expired' }

export type VerifyResult = { status: 'verified'; session?: SessionDTO } | { status: 'already_verified' | 'expired' | 'invalid' }

// ---------------------------------------------------------------- content (public — never contains reference solutions or hidden test code)
export type ModuleDTO = { id: ModuleId; title: string; stage: 1 | 2 | 3; summary: string; why: string; next: string }

export type ObjectiveDTO = {
  id: ObjectiveId
  module: ModuleId
  title: string
  kind: 'technical' | 'integrated'
  prereqs: ObjectiveId[]
  competencies: string[]
  /** Overview: what the student develops / why it matters / how it connects to the next skills. */
  what: string
  why: string
  next: string
  hints: [string, string, string]
}

export type SubSkillDTO = {
  id: SubSkillId
  objective: ObjectiveId
  label: string
  explanation: string
  guidingQuestion: string
  /** A more basic sub-skill (usually in a prerequisite objective) that this one applies. */
  foundation?: SubSkillId
  /** Activities whose tests or checks exercise this sub-skill (computed from tags). */
  reinforcementActivityIds: string[]
  /** Quick-check items that confirm this sub-skill (purpose = quickcheck). */
  quickCheckItemIds: string[]
  /** Laboratory experiment that demonstrates it, as `<module>/<experimentId>`. */
  demo?: string
}

export type ErrorPatternDTO = { id: string; label: string; subSkill: SubSkillId; explanation: string; question: string }

export type TestPublicDTO = {
  id: string
  name: string
  hidden: boolean
  /** The single sample test whose expected output may be shown (like a task's sample output). */
  isSample: boolean
  skills: SubSkillId[]
  /** Test driver body (function mode) — visible tests only. */
  main?: string
  /** Standard input — visible tests only. */
  stdin?: string
  /** Expected output — sample test only. */
  expectedOutput?: string
}

export type CheckPublicDTO = { id: string; description: string; skills: SubSkillId[] }

export type ActivitySummaryDTO = {
  id: string
  objective: ObjectiveId
  difficulty: Difficulty
  kind: ActivityKind
  mode: GradingMode
  number: number
  title: string
  scenario: string
  skillsUsed: SubSkillId[]
  /** Sub-skill tags per test, in test order (lets the adaptive engine count sub-skill evidence). */
  testSkills: SubSkillId[][]
  checkSkills: SubSkillId[][]
  /** Set only on the cross-module integrated challenges (Table 18). */
  challenge?: ChallengeMeta
}

export type ChallengeCategory = 'IC-1' | 'IC-2' | 'IC-3' | 'IC-4' | 'IC-5'
/** `requires`: objectives that must be at Applying Independently or better (R10). `recommended`: shown, not required.
 *  `transfer`: distance from the practice items (near or far), pending instructor review. */
export type ChallengeMeta = { category: ChallengeCategory; transfer: 'near' | 'far'; requires: ObjectiveId[]; recommended: ObjectiveId[] }
/** Table 18. `heapRequires`: extra eligibility for the heap variants; `alsoUses`: objectives whose sub-skills the example
 *  uses without being required (tags only). */
export type ChallengeCategoryDTO = { id: ChallengeCategory; title: string; requires: ObjectiveId[]; heapRequires?: ObjectiveId[]; recommended?: ObjectiveId[]; alsoUses?: ObjectiveId[]; example: string }

export type ActivityDTO = ActivitySummaryDTO & {
  task: string
  requirements: string[]
  constraints: string[]
  expectedBehavior: string
  competencies: string[]
  prerequisiteSkills: SubSkillId[]
  evaluationCriteria: string[]
  /** Static, context-free hints (levels 1–3). The tutor adds context from the submission. Never corrected code. */
  hints: [string, string, string]
  starter: string
  signatures: string[]
  sample: { call?: string; input?: string; output: string } | null
  tests: TestPublicDTO[]
  checks: CheckPublicDTO[]
  /** Trace and memory kinds: the program the student reads (never run until the visualizer unlocks). */
  program?: string
  /** Build kind: shuffled tokens to arrange. */
  build?: { tokens: string[]; prompt: string }
  /** Memory kind: program plus the boxes to fill in. */
  memory?: { program: string; cells: { name: string; owner: string }[]; prompt: string }
}

export type ItemDTO = {
  id: string
  purpose: ItemPurpose
  objective: ObjectiveId
  subSkills: SubSkillId[]
  stage: ModuleId
  type: ItemType
  prompt: string
  code?: string
  // presentation data only — no answers
  tokens?: string[]
  steps?: string[]
  cells?: { name: string; owner: string }[]
  pointer?: string
  boxes?: { name: string; owner: string; value: string }[]
  repairLine?: number
  params?: { signature: string; slots: { name: string; type: string }[]; args: string[] }
  minitask?: { signature: string; starter: string; example?: string }
}

export type CatalogDTO = {
  version: string
  modules: ModuleDTO[]
  objectives: ObjectiveDTO[]
  /** Teaching sequence: Functions → Pointers → Parameter Passing. */
  sequence: ObjectiveId[]
  subSkills: SubSkillDTO[]
  errorPatterns: ErrorPatternDTO[]
  activities: ActivitySummaryDTO[]
  items: ItemDTO[]
  /** Cross-module integrated challenges IC-1 to IC-5 (Table 18), apart from the 345 activities. Optional for older servers. */
  challenges?: ActivitySummaryDTO[]
  challengeCategories?: ChallengeCategoryDTO[]
}

// ---------------------------------------------------------------- evaluation
export type Submission =
  | { kind: 'code'; code: string }
  | { kind: 'trace'; lines: string[] }
  | { kind: 'build'; tokens: string[] }
  | { kind: 'memory'; cells: Record<string, string> }

export type EvaluationRequest = {
  activityId: string
  submission: Submission
  context: AttemptContext
  remediationId?: string
  /** Made by the browser when the student pressed the button: a repeat with the same id returns the stored result (E1 idempotency). */
  clientRequestId?: string
  /** When the student pressed the button, by the browser's clock (the attempt's `ts` stays the server's time). */
  clientSubmittedAt?: ISODate
  /** Time the activity was visible to the student since it was opened or last submitted, measured by the browser (ms). */
  activeMs?: number
}

export type DiagnosticDTO = {
  severity: 'error' | 'warning' | 'runtime'
  code: string
  message: string
  line?: number
  /** `harness` = inside the test's main(), i.e. the student's signature does not fit how it is used. */
  location: 'student' | 'harness'
}

export type TestResultDTO = {
  testId: string
  name: string
  hidden: boolean
  isSample: boolean
  passed: boolean
  skills: SubSkillId[]
  /** Runtime error message (visible tests only). */
  error?: string
  /** Sample test only. */
  expectedOutput?: string
  /** Visible tests only. */
  actualOutput?: string
  /** Visible, non-sample, failed tests: only the first line that differs. */
  firstMismatch?: { line: number; expected: string; actual: string }
}

export type CheckResultDTO = { id: string; description: string; passed: boolean; skills: SubSkillId[] }

export type DiagnosisSignal = 'compiler' | 'runtime' | 'test' | 'check' | 'trace_divergence' | 'signature' | 'prediction'

export type DiagnosisDTO = {
  /** `none` = the submission passed. `unidentified` = CForge could not identify a specific sub-skill. */
  status: 'identified' | 'unidentified' | 'none'
  subSkill: SubSkillId | null
  objective: ObjectiveId | null
  signal: DiagnosisSignal | null
  errorPattern?: string
  /** Plain-language explanation shown to the student. */
  reason: string
  evidence: { line?: number; testId?: string; checkId?: string; step?: number; detail?: string }
  /** Other sub-skills implicated, most likely first. */
  candidates: SubSkillId[]
}

export type TraceResultDTO = {
  /** One mark per predicted line. Expected content is never returned. */
  lines: { index: number; status: 'correct' | 'wrong' | 'extra' }[]
  missingLines: number
  accuracy: number
}

export type EvaluationDTO = {
  id: string
  activityId: string
  objective: ObjectiveId
  kind: ActivityKind
  context: AttemptContext
  submissionNo: number
  passed: boolean
  compiled: boolean
  diagnostics: DiagnosticDTO[]
  tests: TestResultDTO[]
  checks: CheckResultDTO[]
  bySubSkill: { subSkill: SubSkillId; passed: number; failed: number }[]
  diagnosis: DiagnosisDTO
  trace?: TraceResultDTO
  cells?: { name: string; correct: boolean }[]
  build?: { correct: boolean; firstWrongIndex: number | null }
  createdAt: ISODate
}

export type EvaluationResponse = { evaluation: EvaluationDTO; event: ProgressEventDTO }

export type ItemResponse =
  | { kind: 'skip' }
  | { kind: 'build'; tokens: string[] }
  | { kind: 'order'; order: number[] }
  | { kind: 'memory'; cells: Record<string, string> }
  | { kind: 'arrow'; target: string }
  | { kind: 'repair'; line: string }
  | { kind: 'params'; assignments: Record<string, string> }
  | { kind: 'minitask'; code: string }

export type ItemEvaluationRequest = { itemId: string; response: ItemResponse; remediationId?: string }
export type ItemEvaluationResponse = {
  correct: boolean
  skipped: boolean
  /** Explanation of the idea behind the item. Never the answer itself. */
  feedback: string
  /** Program output for repair / minitask items. */
  output?: string
  event: ProgressEventDTO
}

// ---------------------------------------------------------------- tutor
export type HintRequest = { activityId: string; level: 1 | 2 | 3; evaluationId?: string; line?: number }
/** Who wrote a tutor text: the server's language model or the rule-based tutor. Missing (older servers) means rules. */
export type TutorSource = 'ai' | 'rules'
export type HintDTO = { level: 1 | 2 | 3; title: string; text: string; source?: TutorSource }
export type HintResponse = { hint: HintDTO; event: ProgressEventDTO }
export type TutorQuestion = 'now' | 'why' | 'revisit' | 'connect'
export type TutorAskRequest = {
  activityId: string
  question: TutorQuestion
  evaluationId?: string
  /** Current visualizer step, if any. */
  step?: { line: number; fn: string; narration: string[]; frames: number; liveHeapBlocks: number }
}
/** `event`: the `assist` event T2 recorded (a tutor question makes the try guided). */
export type TutorAnswerDTO = { text: string; simulated: boolean; source?: TutorSource; event?: ProgressEventDTO }

// ---------------------------------------------------------------- progress (append-only event log)
/** Help other than hints that makes a try guided (proposal, Evaluation B): a tutor question, narration, a concept reference. */
export type AssistHelp = 'tutor' | 'narration' | 'reference'
/** `visualizerBeforePass` is set only on predict activities (trace, memory), where the visualizer shows the answer. */
export type AssistancePayload = { hintMax: 0 | 1 | 2 | 3; visualizerBeforePass: boolean; revealed: boolean; help?: AssistHelp[] }

export type AttemptPayload = {
  evaluationId: string
  activityId: string
  objective: ObjectiveId
  difficulty: Difficulty
  kind: ActivityKind
  context: AttemptContext
  remediationId?: string
  submissionNo: number
  passed: boolean
  compiled: boolean
  testsPassed: number
  testsTotal: number
  checksPassed: number
  checksTotal: number
  passedSkills: SubSkillId[]
  failedSkills: SubSkillId[]
  diagnosis: DiagnosisDTO
  traceAccuracy?: number
  /** The submitted code (code/fix kinds). Needed to restore a challenge after remediation. */
  code?: string
  /** Assistance used since the previous attempt on this activity (computed from `assist` events). */
  assistance: AssistancePayload
  /** Copied from the request (E1 idempotency; a submission queued offline keeps the time it was made). */
  clientRequestId?: string
  clientSubmittedAt?: ISODate
  /** Response time: the request's `activeMs`, as measured by the browser. */
  responseMs?: number
  /** Normalized submission fingerprint (`submissionHash`), used to spot identical resubmissions. */
  submissionHash?: string
  /** Set when this submission is identical to an earlier one on the same activity: the id of that attempt event.
   *  Identical resubmissions are counted once (proposal, Evaluation B), so the engine ignores this attempt. */
  duplicateOf?: string
}

export type AssistPayload = {
  activityId: string
  kind: 'hint' | 'visualizer' | 'reveal' | AssistHelp
  level?: 1 | 2 | 3
  source: 'student' | 'system'
}

export type DiagnosticResponsePayload = {
  itemId: string
  objective: ObjectiveId
  subSkills: SubSkillId[]
  correct: boolean
  skipped: boolean
  response: string
}

export type QuickCheckResponsePayload = {
  remediationId: string
  itemId: string
  subSkill: SubSkillId
  correct: boolean
  response: string
}

export type ProgressEventPayloads = {
  attempt: AttemptPayload
  assist: AssistPayload
  diagnostic_response: DiagnosticResponsePayload
  diagnostic_completed: Record<string, never>
  diagnostic_reset: Record<string, never>
  quickcheck_response: QuickCheckResponsePayload
  lab_run: { module: ModuleId; experimentId: string }
  /** The student opened an activity (Workspace). Used for "unseen" activities and abandonment. */
  activity_opened: { activityId: string }
  /** The student left an activity (another page, closed tab, ended session); `activeMs` = visible time on this visit. */
  activity_left: { activityId: string; activeMs: number }
  /** Written by the server on Reset progress (P5): the earlier events are archived, not shown; this record stays. */
  progress_reset: { archivedEvents: number }
}
export type ProgressEventType = keyof ProgressEventPayloads

export type ProgressEventDTO<T extends ProgressEventType = ProgressEventType> = {
  [K in T]: { id: string; studentId: string; ts: ISODate; schemaVersion: 1; type: K; payload: ProgressEventPayloads[K] }
}[T]

/** Event types a client may POST directly. `attempt`, `diagnostic_response`, `quickcheck_response` and hint
 *  `assist` events are written by the server as a side effect of /evaluations and /tutor/hints. */
export type ClientEventType = 'assist' | 'diagnostic_completed' | 'diagnostic_reset' | 'lab_run' | 'activity_opened' | 'activity_left'
export type ClientEventInput = { [K in ClientEventType]: { type: K; payload: ProgressEventPayloads[K] } }[ClientEventType]

export type DraftDTO = { activityId: string; code: string; updatedAt: ISODate }

export type Thresholds = {
  /** Independent passes on different Medium/Hard activities for Applying Independently. */
  indepForApplying: number
  /** Compatibility only: no longer used by the engine (the verification rule below replaced it). Servers built before
   *  item 4b still require the key when settings are saved (P7). */
  hardForDemonstrated: number
  /** Independent Competency Verification (Table 17, Evaluation D): unseen activities completed independently
   *  (at least one Hard; all Hard for integrated objectives). */
  verificationActivities: number
  /** Evaluated submissions allowed on each verification activity (identical resubmissions counted once). */
  verificationMaxSubmissions: number
  /** Minimum CAR (%) over the verification activities. */
  verificationCar: number
  /** Reinforcement cycles (proposal Part E, steps 7–8; pending team confirmation): a round of 1–3 short activities ends
   *  when `reinforceRoundPasses` are passed (help allowed) or `reinforceRoundMax` are attempted; then one check on an
   *  activity the student has not seen, with no help. A failed check ends the cycle. */
  reinforceRoundPasses: number
  reinforceRoundMax: number
  /** R12: failed cycles after which the instructor is flagged and the interrupted challenge is restored. */
  remediationCycles: number
  failsToStepDown: number
  successesToStepUp: number
  /** Independent successes on the affected sub-skill that complete reinforcement. */
  reinforceSuccesses: number
  /** Independent successes in integration practice before the original challenge reopens. */
  integrationSuccesses: number
  /** Items in a remediation quick check (1–2). */
  quickCheckItems: number
}

export type SettingsDTO = {
  theme: 'light' | 'dark'
  voice: { enabled: boolean; rate: number }
  sidebarCollapsed: boolean
}

/** The adaptive engine's thresholds: the same for every student and not editable. The server's lock check must use
 *  exactly these values (API_CONTRACT §6). Provisional, subject to research and instructor validation. */
export const THRESHOLDS: Readonly<Thresholds> = {
  indepForApplying: 2,
  hardForDemonstrated: 2,
  verificationActivities: 2,
  verificationMaxSubmissions: 3,
  verificationCar: 70,
  reinforceRoundPasses: 1,
  reinforceRoundMax: 3,
  remediationCycles: 2,
  failsToStepDown: 2,
  successesToStepUp: 2,
  reinforceSuccesses: 2,
  integrationSuccesses: 1,
  quickCheckItems: 2,
}

export const DEFAULT_SETTINGS: SettingsDTO = {
  theme: 'light',
  voice: { enabled: false, rate: 1 },
  sidebarCollapsed: false,
}
