// Grades a submission against an activity and returns the no-reveal EvaluationDTO.
// Runs in the browser in mock mode and is meant to run unchanged on the server in API mode (DOM-free).
// Visibility rules (§11): the sample test may show its expected output; other visible tests show only
// the first mismatching line; hidden tests show only pass/fail and their sub-skills; trace, build and
// memory results never contain the expected answer.
import type {
  AttemptContext,
  CheckResultDTO,
  DiagnosisDTO,
  DiagnosticDTO,
  EvaluationDTO,
  Submission,
  SubSkillId,
  TestResultDTO,
} from '../../services/api/types'
import type { Activity, Test } from '../../content/dsl'
import { chunks, basisOf, isDiagnostic, isMandatory } from '../../content/dsl'
import { analyse, decide } from './criteria'
import { PATTERN } from '../../content/misconceptions'
import { runC, type RunResult } from '../c/interpreter'
import { assembleProgram, firstMismatch, normalizeOutput, stripComments, studentLineCount } from './harness'
import { NO_DIAGNOSIS, diagnose, skillName, type DivergenceFinding } from './diagnose'
import { findDivergence } from './divergence'

export type GradeInput = {
  activity: Activity
  submission: Submission
  context: AttemptContext
  submissionNo: number
  id: string
  now: string
  /** Trace-divergence finder (defaults to findDivergence); returns null when nothing is found. */
  divergence?: (a: Activity, code: string, test: Test | undefined) => DivergenceFinding | null
}

const expectedCache = new Map<string, RunResult>()
/** Runs the reference solution for one test. Cached per activity/test. */
export function referenceRun(a: Activity, t?: Test): RunResult {
  const key = a.id + '|' + (t?.id ?? 'p')
  let r = expectedCache.get(key)
  if (!r) {
    r = runC(assembleProgram(a.mode, a.ref, t?.main), { record: false, stdin: t?.stdin })
    expectedCache.set(key, r)
  }
  return r
}
export const expectedOutput = (a: Activity, t?: Test) => referenceRun(a, t).output

function bySubSkill(tests: { passed: boolean; skills: SubSkillId[] }[], checks: { passed: boolean; skills: SubSkillId[] }[]) {
  const m = new Map<SubSkillId, { passed: number; failed: number }>()
  for (const x of [...tests, ...checks]) {
    for (const s of x.skills) {
      const e = m.get(s) ?? { passed: 0, failed: 0 }
      if (x.passed) e.passed++
      else e.failed++
      m.set(s, e)
    }
  }
  return [...m.entries()].map(([subSkill, v]) => ({ subSkill, ...v }))
}

function toDiag(d: { code: string; msg: string; line: number; severity: 'error' | 'warning' | 'runtime' }, studentLines: number, mode: Activity['mode']): DiagnosticDTO {
  return { severity: d.severity, code: d.code, message: d.msg, line: d.line, location: mode === 'function' && d.line > studentLines ? 'harness' : 'student' }
}

/** A diagnostic from a hidden test, stripped of anything that could reveal the test. */
function hiddenDiag(d: DiagnosticDTO): DiagnosticDTO {
  const what = d.severity === 'runtime' ? 'stopped with a runtime error' : d.severity === 'warning' ? 'produced a warning' : 'could not run your code'
  const message = d.location === 'harness'
    ? 'A hidden test could not call your function the way it must be used — check your parameter types.'
    : `A hidden test ${what} (${d.code}) in your code${d.line ? ` at line ${d.line}` : ''}.`
  return { severity: d.severity, code: d.code, message, line: d.location === 'student' ? d.line : undefined, location: d.location }
}

function checkSkills(c: Activity['checks'][number]): SubSkillId[] {
  if (c.skills?.length) return c.skills
  // A criterion left untagged in review (non-diagnostic) stays untagged in the result. Its misconception pattern is not
  // evidence of a sub-skill (Phase 6, PHASE6_BUG_FIXES.md B6-11).
  if (!isDiagnostic(c)) return []
  const p = c.mis ? PATTERN[c.mis] : undefined
  return p ? [p.subSkill] : []
}

export function grade(input: GradeInput): EvaluationDTO {
  const { activity: a, submission } = input
  const base = {
    id: input.id,
    activityId: a.id,
    objective: a.so,
    kind: a.kind,
    context: input.context,
    submissionNo: input.submissionNo,
    createdAt: input.now,
  }
  if (submission.kind === 'trace') return { ...base, ...gradeTrace(a, submission.lines) }
  if (submission.kind === 'build') return { ...base, ...gradeBuild(a, submission.tokens) }
  if (submission.kind === 'memory') return { ...base, ...gradeMemory(a, submission.cells) }
  return { ...base, ...gradeCode(a, submission.code, input.divergence) }
}

type Graded = Omit<EvaluationDTO, 'id' | 'activityId' | 'objective' | 'kind' | 'context' | 'submissionNo' | 'createdAt'>

function gradeCode(a: Activity, code: string, divergence?: GradeInput['divergence']): Graded {
  const studentLines = studentLineCount(code)
  const diagnostics: DiagnosticDTO[] = []
  const tests: TestResultDTO[] = []
  let compiled = true
  let anyLeak = false
  let timedOut = false
  let firstFailing: Test | undefined
  const seen = new Set<string>()
  const addDiag = (d: DiagnosticDTO) => {
    const k = `${d.code}|${d.line}|${d.location}`
    if (!seen.has(k)) { seen.add(k); diagnostics.push(d) }
  }
  for (const t of a.tests) {
    const exp = expectedOutput(a, t)
    const r = runC(assembleProgram(a.mode, code, t.main), { record: false, stdin: t.stdin })
    // Diagnostics raised while running a HIDDEN test may quote names or values from that test, so only
    // their code, severity, location and the student's own line number are kept (§11, contract §3).
    const dg = (d: Parameters<typeof toDiag>[0]) => (t.hidden ? hiddenDiag(toDiag(d, studentLines, a.mode)) : toDiag(d, studentLines, a.mode))
    if (r.compileErrors.length) {
      compiled = false
      r.compileErrors.forEach((d) => addDiag(dg(d)))
      r.warnings.forEach((d) => addDiag(dg(d)))
      tests.length = 0
      break
    }
    r.warnings.forEach((d) => addDiag(dg(d)))
    if (r.warnings.some((w) => w.code === 'W_LEAK')) anyLeak = true
    if (r.timedOut) timedOut = true
    if (r.runtimeError) addDiag(dg(r.runtimeError))
    const passed = !r.runtimeError && normalizeOutput(r.output) === normalizeOutput(exp)
    if (!passed) firstFailing ??= t
    const res: TestResultDTO = { testId: t.id, name: t.name, hidden: t.hidden, isSample: t.isSample, passed, skills: t.skills }
    if (!t.hidden) {
      res.actualOutput = r.output
      if (r.runtimeError) res.error = r.runtimeError.msg
      if (t.isSample) res.expectedOutput = exp
      else if (!passed && !r.runtimeError) res.firstMismatch = firstMismatch(exp, r.output) ?? undefined
    }
    tests.push(res)
  }
  const clean = stripComments(code)
  // structural criteria are decided on the parsed program (names free); the reference supplies required signatures
  const analysis = compiled && a.checks.some((c) => c.rule) ? analyse(clean, a.ref) : null
  const checks: (CheckResultDTO & { pattern?: string; mandatory: boolean; diagnostic: boolean })[] = a.checks.map((c) => {
    const ok = c.rule ? !!analysis && decide(c.rule, analysis) : c.special === 'noleak' ? compiled && !anyLeak : new RegExp(c.re, c.flags ?? 'm').test(clean) === c.must
    return { id: c.id!, description: c.msg, passed: compiled && ok, skills: checkSkills(c), pattern: c.mis, mandatory: isMandatory(c), diagnostic: isDiagnostic(c), level: c.level ?? 'mandatory', basis: basisOf(c) }
  })
  const mandatory = checks.filter((c) => c.mandatory)
  // diagnosis and sub-skill evidence: the authored concept checks only (see Check.diagnostic). When the code does not
  // compile, no check was evaluated: they count as unmet for completion and CAR, but they are no evidence of a concept
  // weakness (a missing semicolon must not be diagnosed as, say, "solves a recursion task without recursion").
  const diagnosticChecks = compiled ? checks.filter((c) => c.diagnostic) : []
  const allTests = compiled && tests.length === a.tests.length && tests.every((t) => t.passed)
  // completion: every test and every mandatory criterion (supplementary criteria count in CAR only)
  const passed = allTests && mandatory.every((c) => c.passed)

  let diagnosis: DiagnosisDTO = NO_DIAGNOSIS
  if (!passed) {
    // Relevant warnings only count while something fails (an ignored return value is fine if all tests pass).
    const sigPatterns: string[] = []
    if (compiled && !allTests && ['2.1', '2.2', '2.5', '2.7', '2.8', '3.4'].includes(a.so)) {
      // Heuristic: the student's signature lost a pointer level compared with the expected design.
      const refSigs = chunks(a.ref).filter((c) => c.kind === 'fn').map((c) => c.sig!)
      const mine = chunks(clean).filter((c) => c.kind === 'fn').map((c) => c.sig!)
      for (const rs of refSigs) {
        const name = /([A-Za-z_]\w*)\s*\(/.exec(rs)?.[1]
        const m = mine.find((s) => new RegExp(`\\b${name}\\s*\\(`).test(s))
        if (m && (rs.match(/\*/g)?.length ?? 0) > (m.match(/\*/g)?.length ?? 0)) sigPatterns.push(a.so === '3.4' ? 'M_DOUBLE_PTR' : a.so === '2.5' ? 'M_STRUCT_COPY' : 'M_COPY')
      }
    }
    const dv = compiled && !allTests && firstFailing ? (divergence ?? findDivergence)(a, code, firstFailing) : null
    diagnosis = diagnose({
      objective: a.so,
      diagnostics,
      tests: tests.map((t) => ({ id: t.testId, name: t.name, passed: t.passed, skills: t.skills })),
      checks: diagnosticChecks,
      divergence: dv,
      signaturePatterns: sigPatterns,
    })
  }
  return {
    passed,
    compiled,
    diagnostics,
    tests,
    checks: checks.map(({ pattern: _p, mandatory: _m, diagnostic: _d, ...c }) => c),
    bySubSkill: bySubSkill(tests, diagnosticChecks),
    diagnosis,
    ...(timedOut ? { timedOut } : {}),
  }
}

const isNumeric = (s: string) => /^-?\d+(\.\d+)?$/.test(s.trim())

/** Trace / predict. Marks each predicted line; never returns the expected output. */
function gradeTrace(a: Activity, lines: string[]): Graded {
  const r = referenceRun(a)
  const exp = normalizeOutput(r.output).split('\n')
  const got = normalizeOutput(lines.join('\n')).split('\n')
  const marks = got.map((l, i) => ({ index: i, status: (i >= exp.length ? 'extra' : l.trim() === exp[i].trim() ? 'correct' : 'wrong') as 'correct' | 'wrong' | 'extra' }))
  const correct = marks.filter((m) => m.status === 'correct').length
  const missingLines = Math.max(0, exp.length - got.length)
  const accuracy = exp.length ? correct / Math.max(exp.length, got.length) : 1
  const passed = correct === exp.length && got.length === exp.length
  let diagnosis: DiagnosisDTO = NO_DIAGNOSIS
  if (!passed) {
    const firstWrong = marks.find((m) => m.status !== 'correct')?.index ?? got.length
    const sameLines = [...got].map((x) => x.trim()).sort().join('\n') === [...exp].map((x) => x.trim()).sort().join('\n')
    const wrongIdx = marks.filter((m) => m.status === 'wrong').map((m) => m.index)
    // Predicted a number where the program prints a function's text (the return-vs-print confusion).
    const numberForText = wrongIdx.some((i) => isNumeric(got[i]) && /[A-Za-z]/.test(exp[i]))
    const evidence = { detail: `first wrong predicted line: ${firstWrong + 1}` }
    const reasonLine = `Predicted line ${firstWrong + 1} is not what the program prints.`
    const mk = (subSkill: SubSkillId, why: string): DiagnosisDTO => ({
      status: 'identified', subSkill, objective: subSkill.split('.').slice(0, 2).join('.') as DiagnosisDTO['objective'], signal: 'prediction',
      reason: `${reasonLine} ${why} This points to the sub-skill ${skillName(subSkill)}.`, evidence, candidates: [],
    })
    if (sameLines && got.length > 1) diagnosis = mk('1.3.call-order', 'You predicted the right lines in the wrong order, so the order in which calls run and return needs another look.')
    else if (numberForText) diagnosis = mk('1.4.return-not-print', 'Where the program prints a function’s text you predicted a number — check what the function prints and what it only returns.')
    else if (a.skillsUsed.length === 1) diagnosis = mk(a.skillsUsed[0], 'Step through the lines that produce this output.')
    else diagnosis = { ...NO_DIAGNOSIS, status: 'unidentified', reason: `${reasonLine} CForge could not identify a specific sub-skill from this prediction.`, evidence, candidates: a.skillsUsed }
  }
  return {
    passed,
    compiled: true,
    diagnostics: [],
    tests: [{ testId: `${a.id}-P`, name: 'Your prediction', hidden: true, isSample: false, passed, skills: a.skillsUsed }],
    checks: responseChecks(a, (r) => 'line' in r && marks[r.line]?.status === 'correct'),
    bySubSkill: a.skillsUsed.map((s) => ({ subSkill: s, passed: passed ? 1 : 0, failed: passed ? 0 : 1 })),
    diagnosis,
    trace: { lines: marks, missingLines, accuracy },
  }
}

function gradeBuild(a: Activity, tokens: string[]): Graded {
  const answer = a.build?.answer ?? []
  let firstWrongIndex: number | null = null
  for (let i = 0; i < Math.max(answer.length, tokens.length); i++) if (answer[i] !== tokens[i]) { firstWrongIndex = i; break }
  const passed = firstWrongIndex === null
  const checks = responseChecks(a, (r) => 'tokens' in r && answer.slice(r.tokens[0], r.tokens[1] + 1).every((t, i) => tokens[r.tokens[0] + i] === t))
  return simpleResult(a, passed, { build: { correct: passed, firstWrongIndex }, checks }, `Piece ${(firstWrongIndex ?? 0) + 1} of your construction is not right.`)
}

function gradeMemory(a: Activity, cells: Record<string, string>): Graded {
  const expected = a.memory?.cells ?? []
  const marks = expected.map((c) => ({ name: c.name, correct: (cells[c.name] ?? '').trim() === c.answer.trim() }))
  const passed = marks.length > 0 && marks.every((m) => m.correct)
  const wrong = marks.filter((m) => !m.correct).map((m) => m.name)
  const checks = responseChecks(a, (r) => 'cell' in r && !!marks.find((m) => m.name === r.cell)?.correct)
  return simpleResult(a, passed, { cells: marks, checks }, `The value in ${wrong.join(', ') || 'a box'} is not what memory holds at the end.`)
}

/** Interaction-response criteria (a predicted line, a memory box, a part of a construction): never the answer itself. */
function responseChecks(a: Activity, ok: (r: NonNullable<Activity['checks'][number]['response']>) => boolean): CheckResultDTO[] {
  return a.checks.filter((c) => c.response).map((c) => ({ id: c.id!, description: c.msg, passed: ok(c.response!), skills: c.skills ?? [], level: c.level ?? 'mandatory', basis: 'response' as const }))
}

function simpleResult(a: Activity, passed: boolean, extra: Partial<Graded>, why: string): Graded {
  let diagnosis: DiagnosisDTO = NO_DIAGNOSIS
  if (!passed) {
    diagnosis = a.skillsUsed.length === 1
      ? { status: 'identified', subSkill: a.skillsUsed[0], objective: a.so, signal: 'prediction', reason: `${why} This points to the sub-skill ${skillName(a.skillsUsed[0])}.`, evidence: {}, candidates: [] }
      : { ...NO_DIAGNOSIS, status: 'unidentified', reason: `${why} CForge could not identify a specific sub-skill.`, candidates: a.skillsUsed }
  }
  return {
    passed,
    compiled: true,
    diagnostics: [],
    tests: [{ testId: `${a.id}-P`, name: 'Your answer', hidden: true, isSample: false, passed, skills: a.skillsUsed }],
    checks: [],
    bySubSkill: a.skillsUsed.map((s) => ({ subSkill: s, passed: passed ? 1 : 0, failed: passed ? 0 : 1 })),
    diagnosis,
    ...extra,
  }
}
