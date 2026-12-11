// Internal endpoints of the grading service (called only by the Spring Boot backend). Separated from server-main.ts so the
// rules can be tested without a network listener.
import { randomUUID } from 'node:crypto'
import { runC } from './engine/c/interpreter'
import * as s from './content/server'
import { activityVisible, buildModel, hintCap, indexContent, reinforcementCheck, resolveItem, resolveSubmission, serverProvenance, verificationActivity, versionStamp } from './adaptive'
import { THRESHOLDS } from './services/api/types'
import { predictionCounts, submissionHash } from './services/submissions'
import { computeAssistance } from './services/assistance'
import { hintFor, answerFor } from './services/mock/tutorRules'
import { allForms, blueprint, findForm, formUsable, publicTask, score, similarItems, studentView, validateForm, type ExistingItem } from './content/formal/forms'
import { CHALLENGES } from './content/challenges'

/** The deployed build, recorded with every event (set by the launcher; 'dev' otherwise). */
const SOFTWARE = process.env.CFORGE_SOFTWARE_VERSION || 'dev'
/** Technical test fixtures are usable only when this is set (test environments; never in a research deployment). */
const ALLOW_FIXTURES = process.env.CFORGE_ALLOW_FIXTURE_FORMS === 'true'
const catalog = s.buildCatalog()
const index = indexContent(catalog)
/** Content a formal form must not reuse besides the bank (FR-FAM-13): challenge solutions, item programs and solutions. */
let existing: ExistingItem[] | undefined
const EXISTING = () => (existing ??= [...CHALLENGES.map((c) => ({ id: c.id, texts: [c.ref] })), ...s.ITEMS.map((i) => ({ id: i.id, texts: [i.code ?? '', 'ref' in i ? String(i.ref) : ''] }))])

export class Failure extends Error {
  constructor(public status: number, public code: string, message: string, public details?: object) { super(message) }
}
const fail = (status: number, code: string, message: string, details?: object): never => { throw new Failure(status, code, message, details) }
const invalid = (message: string): never => fail(422, 'VALIDATION', message)
const getActivity = (id: string) => s.ACT[id] ?? fail(404, 'NOT_FOUND', 'Unknown activity.')
const getItem = (id: string) => s.ITEM[id] ?? fail(404, 'NOT_FOUND', 'Unknown item.')
const contexts = ['practice', 'verification', 'remediation', 'integration', 'resume']
const submissions: Record<string, string> = { code: 'code', fix: 'code', trace: 'trace', build: 'build', memory: 'memory' }
function strings(v: unknown): boolean { return Array.isArray(v) && v.every(x => typeof x === 'string') }
function stringMap(v: unknown): boolean { return !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(x => typeof x === 'string') }
// Send only curated curriculum text and bounded categories, not raw code or narration.
function safeEvaluation(ev: any): any {
  if (!ev) return undefined
  const d = ev.diagnosis
  const skill = typeof d?.subSkill === 'string' && Object.prototype.hasOwnProperty.call(s.SUBSKILL, d.subSkill) ? d.subSkill : undefined
  const pattern = typeof d?.errorPattern === 'string' && Object.prototype.hasOwnProperty.call(s.PATTERN, d.errorPattern) ? d.errorPattern : undefined
  const line = Number.isInteger(d?.evidence?.line) && d.evidence.line > 0 && d.evidence.line < 100000 ? d.evidence.line : undefined
  return { tests: [], diagnostics: [], diagnosis: { status: d?.status === 'none' ? 'none' : skill ? 'identified' : 'unidentified', subSkill: skill, errorPattern: pattern, evidence: { line } } }
}
function safeStep(step: any): string {
  if (!step) return 'The learner has not run the visualizer. Ask them to run it and inspect a step.'
  const line = Number.isInteger(step.line) && step.line > 0 && step.line < 100000 ? step.line : undefined
  const n = Array.isArray(step.narration) ? step.narration.filter((v: unknown) => typeof v === 'string').slice(0, 30).join(' ') : ''
  const categories = [
    [/through a pointer/i, 'A write through a pointer can affect the original memory location.'],
    [/receive copies/i, 'C parameters receive copies of arguments.'],
    [/returns/i, 'A return value must be used or stored by the caller to affect later work.'],
    [/reserved/i, 'The visualizer reports a memory reservation.'],
    [/released/i, 'The visualizer reports released memory.'],
    [/changed|wrote/i, 'The visualizer reports a memory change.'],
  ] as const
  return [line ? 'Current line ' + line + '.' : '', ...categories.filter(([r]) => r.test(n)).map(([, text]) => text),
    'Ask the learner to inspect memory and compare the previous step. Do not infer a specific value or variable.'].filter(Boolean).join(' ')
}
const refuse = (r: { status: number; code: string; message: string; details?: object }): never => fail(r.status, r.code, r.message, r.details)

export function dispatch(path: string, body: any): any {
  if (path === '/catalog') return catalog
  if (path === '/versions') return versionStamp(SOFTWARE)
  if (path === '/activity') {
    const a = getActivity(body.id)
    // FR-IV-02 / D4: a reserved verification activity is served only while it counts toward verification (or once seen)
    if (index.activities[a.id]?.reserved && !activityVisible(buildModel(Array.isArray(body.events) ? body.events : [], index, THRESHOLDS), index, a.id)) {
      fail(403, 'FORBIDDEN', 'This activity is reserved for Independent Competency Verification.', { reason: 'RESERVED_FOR_VERIFICATION', activityId: a.id })
    }
    return s.toActivityDTO(a)
  }
  // ---- Formal Assessment Mode (FR-FAM): forms stay here, with their reference solutions and hidden tests
  if (path === '/formal/forms') {
    return allForms().map((f) => ({ id: f.id, title: f.title, version: f.version, status: f.status, usable: formUsable(f, ALLOW_FIXTURES).ok, tasks: f.tasks.length, blueprint: blueprint(f), problems: validateForm(f, s.BANK_ACTIVITIES, EXISTING()), review: similarItems(f, [...s.BANK_ACTIVITIES.map((a) => ({ id: a.id, texts: [a.ref] })), ...EXISTING()]) }))
  }
  if (path === '/formal/tasks' || path === '/formal/evaluate') {
    const form = findForm(String(body.formId ?? '')) ?? fail(404, 'NOT_FOUND', 'Unknown formal assessment form.')
    const usable = formUsable(form, ALLOW_FIXTURES)
    if (!usable.ok) fail(409, usable.code, usable.message)
    if (path === '/formal/tasks') return { form: { id: form.id, title: form.title, version: form.version, status: form.status, showTestResults: !!form.showTestResults }, tasks: form.tasks.map(publicTask) }
    const t = form.tasks.find((x) => x.id === body.taskId) ?? fail(404, 'NOT_FOUND', 'This task is not on the assigned form.')
    const sub = body.submission
    if (!sub || submissions[t.activity.kind] !== sub.kind) invalid('Invalid submission kind.')
    if ((sub.kind === 'code' && (typeof sub.code !== 'string' || sub.code.length > 50000)) || (sub.kind === 'trace' && !strings(sub.lines))) invalid('Invalid submission.')
    const submissionNo = Number.isInteger(body.submissionNo) && body.submissionNo > 0 ? body.submissionNo : 1
    const evaluation = s.grade({ activity: t.activity, submission: sub, context: 'verification', submissionNo, id: randomUUID(), now: new Date().toISOString() })
    return { evaluation, score: score(evaluation, t.activity), student: studentView(evaluation, form), formVersion: form.version, provenance: serverProvenance(SOFTWARE) }
  }
  const req = body.request
  if (!req || typeof req !== 'object') invalid('Missing request.')
  const events = Array.isArray(body.events) ? body.events : []
  if (path === '/visualize') {
    const a = getActivity(req.activityId)
    const model = buildModel(events, index, THRESHOLDS)
    const access = resolveSubmission(model, index, a.id)
    if (!access.ok) return refuse(access)
    if (verificationActivity(model, index, a.id) || reinforcementCheck(model, index, a.id) || a.diff === 'hard')
      fail(403, 'FORBIDDEN', 'Server visualization is not available for this activity.')
    if (typeof req.code !== 'string' || !req.code.trim() || req.code.length > 20000 ||
        (req.input !== undefined && (typeof req.input !== 'string' || req.input.length > 4000))) invalid('Invalid visualization input.')
    // Execute only the supplied program in the teaching interpreter, never native C or a hidden test.
    const run = runC(req.code, { stdin: req.input, record: true, maxSteps: 200000, maxSnapshots: 1200 })
    const errors = [...run.compileErrors, ...(run.runtimeError ? [run.runtimeError] : [])].map(d => ({ line: d.line, message: d.msg }))
    return { steps: run.snapshots, errors, output: run.output, truncated: run.truncated }
  }
  if (path === '/evaluate') {
    const a = getActivity(req.activityId)
    const sub = req.submission
    if (!sub || submissions[a.kind] !== sub.kind) invalid('Invalid submission kind.')
    if (req.context !== undefined && !contexts.includes(req.context)) invalid('Invalid context.')
    if ((sub.kind === 'code' && (typeof sub.code !== 'string' || sub.code.length > 50000)) ||
        (sub.kind === 'trace' && !strings(sub.lines)) ||
        (sub.kind === 'build' && !strings(sub.tokens)) ||
        (sub.kind === 'memory' && !stringMap(sub.cells))) invalid('Invalid submission.')
    // the context and the remediation come from the student's own log; the client's values are not trusted
    const model = buildModel(events, index, THRESHOLDS)
    const r = resolveSubmission(model, index, a.id)
    if (!r.ok) return refuse(r)
    const submissionNo = events.filter((e: any) => e.type === 'attempt' && e.payload.activityId === a.id).length + 1
    const evaluation = s.grade({ activity: a, submission: sub, context: r.context, submissionNo, id: randomUUID(), now: new Date().toISOString() })
    const hash = submissionHash(sub)
    const same = events.find((e: any) => e.type === 'attempt' && e.payload.activityId === a.id && e.payload.submissionHash === hash)
    const responseMs = typeof req.activeMs === 'number' && Number.isFinite(req.activeMs) && req.activeMs >= 0 ? Math.min(Math.round(req.activeMs), 864e5) : undefined
    const clientFields = [...(req.clientSubmittedAt ? ['clientSubmittedAt'] : []), ...(responseMs !== undefined ? ['responseMs'] : [])]
    const payload = {
      submissionHash: hash, ...(same ? { duplicateOf: same.id } : {}),
      ...(req.clientRequestId ? { clientRequestId: req.clientRequestId } : {}),
      ...(req.clientSubmittedAt ? { clientSubmittedAt: req.clientSubmittedAt } : {}),
      ...(responseMs !== undefined ? { responseMs } : {}),
      evaluationId: evaluation.id, activityId: a.id, objective: a.so, difficulty: a.diff, kind: a.kind,
      context: r.context, ...(r.remediationId ? { remediationId: r.remediationId } : {}),
      // kept for audit when the browser believed a different context (for example a stale page)
      ...(req.context && req.context !== r.context ? { clientContext: req.context } : {}),
      submissionNo, passed: evaluation.passed, compiled: evaluation.compiled,
      testsPassed: evaluation.tests.filter(t => t.passed).length, testsTotal: evaluation.tests.length,
      checksPassed: evaluation.checks.filter(c => c.passed).length, checksTotal: evaluation.checks.length,
      passedSkills: evaluation.bySubSkill.filter(x => x.failed === 0).map(x => x.subSkill),
      failedSkills: evaluation.bySubSkill.filter(x => x.failed > 0).map(x => x.subSkill),
      diagnosis: evaluation.diagnosis, ...(evaluation.trace ? { traceAccuracy: evaluation.trace.accuracy } : {}),
      ...(predictionCounts(evaluation) ? { predictions: predictionCounts(evaluation) } : {}), // FR-CCA-06 tracing accuracy
      ...(evaluation.timedOut ? { timedOut: true } : {}), // FR-EXE-09
      ...(sub.kind === 'code' ? { code: sub.code } : {}), assistance: computeAssistance(events, a.id, a.kind),
      provenance: serverProvenance(SOFTWARE, clientFields),
    }
    return { evaluation, type: 'attempt', payload }
  }
  if (path === '/item') {
    const item = getItem(req.itemId), response = req.response
    if (!response || (response.kind !== 'skip' && response.kind !== item.type)) invalid('Invalid item response.')
    const valid = ({ skip: () => true, build: () => strings(response.tokens), order: () => Array.isArray(response.order) && response.order.every(Number.isInteger),
      memory: () => stringMap(response.cells), arrow: () => typeof response.target === 'string', repair: () => typeof response.line === 'string',
      params: () => stringMap(response.assignments), minitask: () => typeof response.code === 'string' && response.code.length <= 50000 } as Record<string, () => boolean>)[response.kind]
    if (!valid?.()) invalid('Malformed item response.')
    // quick check or skill check is decided from the log; one answer per item and run
    const r = resolveItem(buildModel(events, index, THRESHOLDS), index, events, item.id, response)
    if (!r.ok) return refuse(r)
    const g = s.gradeItem(item, response)
    const payload = r.type === 'quickcheck_response'
      ? { remediationId: r.remediationId, itemId: item.id, subSkill: item.subSkills[0], correct: g.correct, response: g.response, provenance: serverProvenance(SOFTWARE) }
      : { run: r.run, itemId: item.id, objective: item.so, subSkills: item.subSkills, correct: g.correct, skipped: g.skipped, response: g.response, provenance: serverProvenance(SOFTWARE) }
    return { correct: g.correct, skipped: g.skipped, feedback: g.feedback, output: g.output, type: r.type, payload }
  }
  if (path === '/hint' || path === '/ask') {
    const a = getActivity(req.activityId)
    const ev = body.evaluation
    const model = buildModel(events, index, THRESHOLDS)
    const access = resolveSubmission(model, index, a.id)
    if (!access.ok) return refuse(access)
    const verifying = verificationActivity(model, index, a.id) || reinforcementCheck(model, index, a.id)
    if (path === '/hint') {
      const max = hintCap(model, index, a.id)
      if (!Number.isInteger(req.level) || req.level < 1 || req.level > max) fail(403, 'FORBIDDEN', 'This hint level is not available.')
      const line = Number.isInteger(req.line) && req.line > 0 && req.line < 100000 ? req.line : undefined
      // Hard activities: the predefined (rule-based) hint only; no context is prepared for the AI service
      const aiContext = a.diff === 'hard' ? '' : 'Hint level ' + req.level + ': ' + hintFor(s, a, req.level, safeEvaluation(ev), line).text
      return { hint: hintFor(s, a, req.level, ev, req.line), aiContext, type: 'assist', payload: { activityId: a.id, kind: 'hint', level: req.level, source: 'student', provenance: serverProvenance(SOFTWARE) } }
    }
    if (verifying || a.diff === 'hard') fail(403, 'FORBIDDEN', 'Tutor questions are off during verification, reinforcement checks and Hard activities.')
    if (!['now', 'why', 'revisit', 'connect'].includes(req.question)) invalid('Unknown tutor question.')
    if (req.step && (!strings(req.step.narration) || typeof req.step.fn !== 'string')) invalid('Invalid visualizer step.')
    const aiContext = req.question === 'now' || req.question === 'why'
      ? (req.question === 'now' ? 'Explain the current visualizer step. ' : 'Explain the possible cause of a change. ') + safeStep(req.step)
      : answerFor(s, a, { activityId: a.id, question: req.question }, safeEvaluation(ev))
    return { text: answerFor(s, a, req, ev), simulated: true, aiContext, payload: { activityId: a.id, kind: 'tutor', source: 'student', provenance: serverProvenance(SOFTWARE) } }
  }
  return fail(404, 'NOT_FOUND', 'Unknown internal endpoint.')
}
