// Sub-skill diagnosis for a failed submission (§8). Signals are tried in this order:
//   1. compiler / runtime diagnostics in the student's code
//   2. failed tests → their sub-skill tags
//   3. failed concept checks → their sub-skill tags
//   4. execution-trace divergence against the reference (code that runs but prints the wrong answer)
//   5. signature mismatch (errors inside the test harness)
// If nothing matches, the result says so honestly: CForge never invents a diagnosis. DOM-free.
import type { DiagnosisDTO, DiagnosisSignal, DiagnosticDTO, ObjectiveId, SubSkillId } from '../../services/api/types'
import { DIAG_TO_PATTERN, HARNESS_TO_PATTERN, PATTERN, sortPatterns } from '../../content/misconceptions'
import { SUBSKILL } from '../../content/subskills'
import { OBJ } from '../../content/objectives'

export type DivergenceFinding = { subSkill: SubSkillId; pattern?: string; line?: number; step?: number; detail: string }

export type DiagnoseInput = {
  objective: ObjectiveId
  diagnostics: DiagnosticDTO[]
  tests: { id: string; name: string; passed: boolean; skills: SubSkillId[] }[]
  checks: { id: string; description: string; passed: boolean; skills: SubSkillId[]; pattern?: string }[]
  divergence?: DivergenceFinding | null
  /** Heuristic signature findings computed by the grader (e.g. a pointer level was dropped). */
  signaturePatterns?: string[]
}

export const NO_DIAGNOSIS: DiagnosisDTO = { status: 'none', subSkill: null, objective: null, signal: null, reason: '', evidence: {}, candidates: [] }

export function skillName(id: SubSkillId) {
  const s = SUBSKILL[id]
  if (!s) return id
  return `“${s.label}” (SO ${s.objective} ${OBJ[s.objective]?.title ?? ''})`
}

function identified(subSkill: SubSkillId, signal: DiagnosisSignal, reason: string, evidence: DiagnosisDTO['evidence'], candidates: SubSkillId[], errorPattern?: string): DiagnosisDTO {
  return {
    status: 'identified',
    subSkill,
    objective: SUBSKILL[subSkill]?.objective ?? null,
    signal,
    errorPattern,
    reason,
    evidence,
    candidates: [...new Set(candidates.filter((c) => c !== subSkill))],
  }
}

const shortMsg = (m: string) => m.split(' — ')[0]

export function diagnose(input: DiagnoseInput): DiagnosisDTO {
  const studentDiags = input.diagnostics.filter((d) => d.location === 'student')
  const harnessDiags = input.diagnostics.filter((d) => d.location === 'harness')

  // 1. compiler and runtime diagnostics in the student's code
  const byPattern = new Map<string, DiagnosticDTO>()
  for (const d of studentDiags) {
    const p = DIAG_TO_PATTERN[d.code]
    if (p && !byPattern.has(p)) byPattern.set(p, d)
  }
  let pats = sortPatterns([...byPattern.keys()])
  // Cause before consequence: a read of an uninitialized variable that happens before a runtime error explains it (an
  // index or pointer holding garbage runs out of bounds), so the uninitialized read is named, the runtime error kept as
  // a candidate. Diagnostics are in the order they occurred.
  const uninitAt = studentDiags.findIndex((d) => d.code === 'W_UNINIT_READ')
  const runtimeAt = studentDiags.findIndex((d) => d.severity === 'runtime')
  if (uninitAt >= 0 && runtimeAt > uninitAt && pats.includes('M_UNINIT_VAR')) pats = ['M_UNINIT_VAR', ...pats.filter((x) => x !== 'M_UNINIT_VAR')]
  if (pats.length) {
    const p = PATTERN[pats[0]]
    const d = byPattern.get(pats[0])!
    const where = d.line ? `Line ${d.line}` : 'Your program'
    const kind = d.severity === 'runtime' ? 'stopped with' : d.severity === 'warning' ? 'produced the warning' : 'did not compile:'
    return identified(
      p.subSkill,
      d.severity === 'runtime' ? 'runtime' : 'compiler',
      `${where} ${kind} “${shortMsg(d.message)}”. This points to the sub-skill ${skillName(p.subSkill)}: ${p.explain}`,
      { line: d.line, detail: d.code },
      pats.slice(1).map((x) => PATTERN[x].subSkill),
      p.id,
    )
  }

  // 2. failed tests → sub-skill tags not covered by passing tests
  const failed = input.tests.filter((t) => !t.passed)
  // harness *errors* mean a signature mismatch (signal 5); harness warnings (e.g. an uninitialized read) are only effects
  // When every test fails, the tests no longer tell this sub-skill apart from any other reason a program can be wrong
  // (a misspelt output, a wrong operator, an unrelated slip). Then a test tag is named only when independent evidence
  // agrees: a failed diagnostic criterion of the same sub-skill, or the execution trace diverging at that sub-skill.
  // Otherwise the later signals decide, and without them the result stays unidentified (Phase 6 owner's decision,
  // PHASE6_BUG_FIXES.md B6-14; earlier: the tag alone was named, limitation L1).
  if (failed.length && !harnessDiags.some((d) => d.severity !== 'warning')) {
    const passedTags = new Set(input.tests.filter((t) => t.passed).flatMap((t) => t.skills))
    const specific = [...new Set(failed.flatMap((t) => t.skills))].filter((s) => !passedTags.has(s) && SUBSKILL[s])
    // Only name a sub-skill when the evidence singles it out: it is the only candidate, or the only one
    // that every failed test shares. Otherwise fall through to the next signals.
    const inAll = specific.filter((s) => failed.every((t) => t.skills.includes(s)))
    let pick = specific.length === 1 ? specific[0] : inAll.length === 1 ? inAll[0] : undefined
    const allFailed = failed.length === input.tests.length
    if (pick && allFailed) {
      const p = pick
      const agrees = input.checks.some((c) => !c.passed && (c.skills.includes(p) || (c.pattern && PATTERN[c.pattern]?.subSkill === p))) || input.divergence?.subSkill === p
      if (!agrees) pick = undefined
    }
    if (pick) {
      const t = failed.find((x) => x.skills.includes(pick))!
      const contrast = failed.length < input.tests.length ? ', and it did not pass while the other checks of your code did' : ', and it did not pass'
      return identified(pick, 'test', `“${t.name}” checks the sub-skill ${skillName(pick)}${contrast}. ${SUBSKILL[pick].explanation}`, { testId: t.id }, specific)
    }
  }

  // 3. failed concept checks
  const failedChecks = input.checks.filter((c) => !c.passed)
  for (const c of failedChecks) {
    const s = c.skills[0] ?? (c.pattern ? PATTERN[c.pattern]?.subSkill : undefined)
    if (s && SUBSKILL[s]) {
      return identified(s, 'check', `The requirement “${c.description}” is not met. It belongs to the sub-skill ${skillName(s)}. ${SUBSKILL[s].explanation}`, { checkId: c.id }, failedChecks.flatMap((x) => x.skills), c.pattern)
    }
  }

  // 4. execution-trace divergence
  if (input.divergence && SUBSKILL[input.divergence.subSkill]) {
    const dv = input.divergence
    return identified(dv.subSkill, 'trace_divergence', `${dv.detail} This points to the sub-skill ${skillName(dv.subSkill)}.`, { line: dv.line, step: dv.step, detail: dv.pattern }, [], dv.pattern)
  }

  // 5. signature mismatch (errors inside the tests' main)
  const sigPatterns = sortPatterns([
    ...harnessDiags.map((d) => harnessPattern(d.code, input.objective)).filter((x): x is string => !!x),
    ...(input.signaturePatterns ?? []),
  ])
  if (sigPatterns.length) {
    const p = PATTERN[sigPatterns[0]]
    const d = harnessDiags[0]
    const detail = d ? ` The test’s main() reported: “${shortMsg(d.message)}”.` : ''
    return identified(p.subSkill, 'signature', `Your function’s signature does not match how it has to be used.${detail} This points to the sub-skill ${skillName(p.subSkill)}: ${p.explain}`, { detail: d?.code }, sigPatterns.slice(1).map((x) => PATTERN[x].subSkill), p.id)
  }

  // Broadly tagged failed tests are still evidence, but too weak to name one sub-skill.
  return {
    status: 'unidentified',
    subSkill: null,
    objective: null,
    signal: null,
    reason: 'CForge could not identify a specific sub-skill from this submission. Compare your program’s behaviour with the task, then step through it in the visualizer to find the first step where a value is not what you expect.',
    evidence: {},
    candidates: [...new Set(failed.flatMap((t) => t.skills))],
  }
}

function harnessPattern(code: string, objective: ObjectiveId): string | undefined {
  if (code === 'E_ARG_IS_ADDRESS') {
    if (objective === '3.4') return 'M_DOUBLE_PTR'
    if (objective === '2.5') return 'M_STRUCT_COPY'
    return 'M_COPY'
  }
  return HARNESS_TO_PATTERN[code]
}
