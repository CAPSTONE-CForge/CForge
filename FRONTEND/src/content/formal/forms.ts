// Formal assessment forms: registry, structural validation, equivalence blueprint, scoring and the student-facing task.
// Server-only (reference solutions and hidden tests).
import type { Activity } from '../dsl'
import { toActivityDTO } from '../catalog'
import { grade, referenceRun } from '../../engine/grading/evaluate'
import { normalizeOutput } from '../../engine/grading/harness'
import type { ActivityDTO, EvaluationDTO, FormalTaskDTO, Submission } from '../../services/api/types'
import { FIXTURE_FORMS } from './fixtures'
import type { FormalForm, FormalTask } from './types'

export type { FormalForm, FormalTask, FormalTaskType, FormalFormStatus } from './types'

/** The instructor-authored research forms A and B, added here once written (status 'draft' until validated).
 *  None exist yet (SRS 2.5: the forms and rubrics are not yet defined). */
const RESEARCH_FORMS: FormalForm[] = []

export const allForms = (): FormalForm[] => [...RESEARCH_FORMS, ...FIXTURE_FORMS()]
export const findForm = (id: string) => allForms().find((f) => f.id === id)

/** Whether a form may be used for a session now. Validated forms always; fixtures only in a test environment. */
export function formUsable(form: FormalForm, allowFixtures: boolean): { ok: true } | { ok: false; code: string; message: string } {
  if (form.status === 'validated' && form.validation) return { ok: true }
  if (form.status === 'fixture' && allowFixtures) return { ok: true }
  return { ok: false, code: 'FORM_NOT_VALIDATED', message: form.status === 'fixture' ? 'This form is a technical test fixture and cannot be used outside a test environment.' : 'This form has not been validated for formal evaluation.' }
}

const norm = (code: string) => code.replace(/\/\/.*$/gm, '').replace(/\s+/g, '')
const SUBMISSION_FOR: Record<string, Submission['kind']> = { code: 'code', fix: 'code', trace: 'trace', build: 'build', memory: 'memory' }

/** The reference submission of a task (used to check that a task can be passed at all). */
function referenceSubmission(a: Activity): Submission {
  if (a.kind === 'trace') return { kind: 'trace', lines: referenceRun(a).output.replace(/\n+$/, '').split('\n') }
  return { kind: 'code', code: a.ref }
}

/** Other content a form must not reuse (FR-FAM-13): integrated challenges and diagnostic/quick-check items, as the code
 *  they show or expect. */
export type ExistingItem = { id: string; texts: string[] }

/** Structural problems of a form: item separation (FR-FAM-13), duplicate ids, validation record, self-grading. */
export function validateForm(form: FormalForm, bank: Activity[], existing: ExistingItem[] = []): string[] {
  const problems: string[] = []
  const bankIds = new Set(bank.map((a) => a.id))
  const bankRefs = new Map(bank.map((a) => [norm(a.ref), a.id]))
  const existingTexts = new Map(existing.flatMap((x) => x.texts.filter((t) => t.trim()).map((t) => [norm(t), x.id] as const)))
  const existingIds = new Set(existing.map((x) => x.id))
  const ids = new Set<string>()
  if (form.status === 'validated' && !form.validation) problems.push(`${form.id}: marked validated without an approval record.`)
  if (!form.tasks.length) problems.push(`${form.id}: has no tasks.`)
  for (const t of form.tasks) {
    if (ids.has(t.id)) problems.push(`${form.id}: duplicate task id ${t.id}.`)
    ids.add(t.id)
    if (bankIds.has(t.id) || bankIds.has(t.activity.id)) problems.push(`${t.id}: uses an activity-bank id.`)
    const same = bankRefs.get(norm(t.activity.ref))
    if (same) problems.push(`${t.id}: its reference solution is the same as activity-bank item ${same}.`)
    if (existingIds.has(t.id) || existingIds.has(t.activity.id)) problems.push(`${t.id}: uses the id of an existing challenge or item.`)
    for (const text of [t.activity.ref, t.activity.starter]) {
      const other = existingTexts.get(norm(text))
      if (other) problems.push(`${t.id}: its code is the same as existing item ${other}.`)
    }
    if (SUBMISSION_FOR[t.activity.kind] === undefined) problems.push(`${t.id}: unsupported task kind ${t.activity.kind}.`)
    const ref = grade({ activity: t.activity, submission: referenceSubmission(t.activity), context: 'verification', submissionNo: 1, id: 'check', now: '' })
    if (!ref.passed) problems.push(`${t.id}: its own reference solution does not pass its tests.`)
  }
  return problems
}

/** What makes two forms structurally comparable: per objective, task type, difficulty, integrated and transfer, the count. */
export function blueprint(form: FormalForm): string[] {
  const counts = new Map<string, number>()
  for (const t of form.tasks) {
    const k = `${t.objective}|${t.taskType}|${t.activity.diff}|${t.integrated ? 'integrated' : 'single'}|${t.transfer ?? 'none'}`
    counts.set(k, (counts.get(k) ?? 0) + 1)
  }
  return [...counts].map(([k, n]) => `${k}×${n}`).sort()
}

/** Structural differences between two forms (equal blueprints and conditions). Instructor review of content validity and
 *  difficulty, rater agreement and pilot results are still required (Proposal, "Scoring rubrics and validation"). */
export function equivalenceProblems(a: FormalForm, b: FormalForm): string[] {
  const pa = blueprint(a), pb = blueprint(b)
  const problems = [...pa.filter((x) => !pb.includes(x)).map((x) => `only in ${a.id}: ${x}`), ...pb.filter((x) => !pa.includes(x)).map((x) => `only in ${b.id}: ${x}`)]
  if (!!a.showTestResults !== !!b.showTestResults) problems.push('the forms show students different feedback (showTestResults).')
  return problems
}

// Near-copies a byte comparison misses (renamed functions, same scenario and values): code shape as 4-token windows, with
// names other than C keywords and library functions abstracted. Reported for human review, never refused.
const KEEP = new Set('int char float double void return if else for while do break continue struct const static sizeof NULL include stdio stdlib string h main printf scanf malloc calloc realloc free strlen strcpy'.split(' '))
function grams(src: string): Set<string> {
  const t = (src.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '').match(/[A-Za-z_]\w*|\d+|"(?:\\.|[^"\\])*"|\S/g) ?? []).map((x) => (/^[A-Za-z_]/.test(x) && !KEEP.has(x) ? 'ID' : x))
  const g = new Set<string>()
  for (let i = 0; i + 4 <= t.length; i++) g.add(t.slice(i, i + 4).join(' '))
  return g
}
/** Jaccard similarity (0 to 1) of the code shapes of two programs. */
export function similarity(a: string, b: string): number {
  const x = grams(a), y = grams(b)
  let both = 0
  for (const g of x) if (y.has(g)) both++
  return both / (x.size + y.size - both || 1)
}
/** Tasks whose code (reference or starter) is similar to existing content, most similar first, for instructor review. */
export function similarItems(form: FormalForm, existing: ExistingItem[], min = 0.5): string[] {
  const out: [number, string][] = []
  for (const t of form.tasks)
    for (const x of existing) {
      const s = Math.max(...[t.activity.ref, t.activity.starter].flatMap((a) => x.texts.filter((b) => b.trim()).map((b) => similarity(a, b))), 0)
      if (s >= min) out.push([s, `${t.id} ~ ${x.id}: similarity ${s.toFixed(2)}`])
    }
  return out.sort((p, q) => q[0] - p[0]).map(([, m]) => m)
}

/** The maximum score of a task, fixed by the task itself so every submission of it has the same denominator (a submission
 *  that does not compile scores 0 of the same maximum). Code tasks: one point per test and per mandatory concept check.
 *  Tracing tasks: the whole prediction plus one point per output line (analytic partial credit, FORMAL_ASSESSMENT.md §4),
 *  plus any mandatory check that is not a per-line response (those would count the lines twice). */
export function maxScore(a: Activity): number {
  if (a.kind === 'trace') return 1 + normalizeOutput(referenceRun(a).output).split('\n').length + a.checks.filter((c) => c.must && !c.response).length
  const tests = a.kind === 'build' || a.kind === 'memory' ? 1 : a.tests.length
  return tests + a.checks.filter((c) => c.must).length
}

/** Score of one submission: satisfied ÷ maxScore(a) criteria (the same reading of the rubric as CAR; the final rubric
 *  awaits instructor validation, D10). */
export function score(ev: EvaluationDTO, a: Activity) {
  const trace = a.kind === 'trace'
  const must = new Set(a.checks.filter((c) => c.must && !(trace && c.response)).map((c) => c.id))
  const checks = ev.checks.filter((c) => must.has(c.id) && c.passed).length
  const lines = trace ? (ev.trace?.lines.filter((l) => l.status === 'correct').length ?? 0) : 0
  return { satisfied: ev.tests.filter((t) => t.passed).length + checks + lines, applicable: maxScore(a) }
}

export type { FormalTaskDTO }

/** FR-FAM-09, FR-FAM-10: what the student sees after a formal submission: the standard compiler and runtime messages
 *  only, never a diagnosis, hint, score or reference output; test results only when the validated form allows them. */
export function studentView(ev: EvaluationDTO, form: FormalForm) {
  return {
    compiled: ev.compiled,
    diagnostics: ev.diagnostics.filter((d) => d.location === 'student').map((d) => ({ severity: d.severity, code: d.code, message: d.message, line: d.line })),
    ...(form.showTestResults ? { tests: ev.tests.map((x) => ({ name: x.name, hidden: x.hidden, passed: x.passed })) } : {}),
  }
}
/** The task as the student sees it: no reference solution, no hidden test code, no hints. */
export function publicTask(t: FormalTask): FormalTaskDTO {
  const { hints: _h, ...dto } = toActivityDTO(t.activity) as ActivityDTO & { hints?: unknown }
  return { ...dto, taskType: t.taskType, integrated: t.integrated, transfer: t.transfer }
}
