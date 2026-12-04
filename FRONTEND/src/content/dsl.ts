import type { ActivityKind, ChallengeMeta, Difficulty as D, SubSkillId } from '../services/api/types'
import { assembleProgram } from '../engine/grading/harness'
import type { SOId } from './objectives'

export type Difficulty = D
export type Kind = ActivityKind
/** A rubric criterion (FR-ACT-01, CAR). How it is decided:
 *  - `rule`: a structural rule on the parsed program (engine/grading/criteria.ts), names of variables free;
 *  - `re` (legacy pattern): a pattern on the comment-free source, kept only where the activity fixes the names (given code);
 *  - `special: 'noleak'`: the interpreter's leak check on every test run;
 *  - `response`: one element of a prediction or construction (trace line, memory box, construction part).
 *  `level`: mandatory criteria decide completion with the tests; supplementary criteria count in CAR only.
 *  `diagnostic: false`: a rubric criterion added in Phase 5; it decides completion and CAR but is not used as diagnosis or
 *  sub-skill evidence, so the adaptive rules see the same evidence as before (authored checks stay diagnostic). */
export type Check = {
  id?: string
  re: string
  flags?: string
  must: boolean
  msg: string
  mis?: string
  special?: 'noleak'
  skills?: SubSkillId[]
  rule?: import('../engine/grading/criteria').Rule
  level?: 'mandatory' | 'supplementary'
  response?: { line: number } | { cell: string } | { tokens: [number, number] }
  diagnostic?: false
}
export const isMandatory = (c: Pick<Check, 'level'>) => c.level !== 'supplementary'
/** Mandatory and diagnostic: evidence for the diagnosis and the sub-skill tags of the adaptive rules. */
export const isDiagnostic = (c: Pick<Check, 'level' | 'diagnostic'>) => isMandatory(c) && c.diagnostic !== false
/** How a criterion is decided, for reports: structural analysis, runtime check, interaction response or source pattern. */
export const basisOf = (c: Check): 'structural' | 'runtime' | 'response' | 'pattern' => (c.rule ? 'structural' : c.special ? 'runtime' : c.response ? 'response' : 'pattern')
export type Spec = {
  d: 'e' | 'm' | 'h'
  k?: Kind
  t: string
  s: string
  task: string
  ref: string
  tests?: string[]
  /** Program mode: one stdin string per test (requires scanf support). */
  stdin?: string[]
  mode?: 'program'
  starter?: string
  checks?: Check[]
  req?: string[]
  comp?: string[]
  hideSig?: boolean
  ctx?: string
  /** Sub-skills the activity exercises (activity level). */
  skills?: SubSkillId[]
  /** Sub-skill tags per test (overrides `skills` for that test). */
  testSkills?: SubSkillId[][]
  constraints?: string[]
  expected?: string
  hints?: [string, string, string]
  /** Build kind: the correct token sequence. Memory kind: the cells to fill and their answers. */
  build?: { prompt: string; answer: string[]; distractors: string[] }
  memory?: { prompt: string; cells: { name: string; owner: string; answer: string }[] }
}
export type Test = { id: string; name: string; main?: string; stdin?: string; hidden: boolean; isSample: boolean; skills: SubSkillId[] }
export type Activity = {
  id: string
  so: SOId
  diff: Difficulty
  n: number
  kind: Kind
  title: string
  scenario: string
  task: string
  requirements: string[]
  competencies: string[]
  mode: 'function' | 'program'
  starter: string
  ref: string
  tests: Test[]
  checks: Check[]
  signatures: string[]
  skillsUsed: SubSkillId[]
  constraints: string[]
  expectedBehavior: string
  hints?: [string, string, string]
  build?: Spec['build']
  memory?: Spec['memory']
  /** Tags stated explicitly in the spec (they override the rule-based tagger in content/tagging.ts). */
  explicit?: { skills?: SubSkillId[]; testSkills?: SubSkillId[][] }
  /** Cross-module integrated challenge (content/challenges.ts). */
  challenge?: ChallengeMeta
}

export const must = (re: string, msg: string, mis?: string, flags = 'm'): Check => ({ re, must: true, msg, mis, flags })
export const not = (re: string, msg: string, mis?: string, flags = 'm'): Check => ({ re, must: false, msg, mis, flags })
export const noLeak = (mis = 'M_LEAK'): Check => ({ re: '', must: true, msg: 'Every block from malloc/calloc must be released with free (no memory leak).', mis, special: 'noleak' })

const DMAP = { e: 'easy', m: 'medium', h: 'hard' } as const
const HEADER = '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\n'

/** Split C source into top-level chunks: function definitions vs everything else. Assumes bodies close with a `}` at column 0. */
export function chunks(src: string): { kind: 'fn' | 'other'; sig?: string; name?: string; text: string; given: boolean }[] {
  const lines = src.replace(/^\n+/, '').split('\n')
  const out: { kind: 'fn' | 'other'; sig?: string; name?: string; text: string; given: boolean }[] = []
  let i = 0
  let pendingGiven = false
  while (i < lines.length) {
    const l = lines[i]
    if (/^\/\/\s*@given/.test(l)) { pendingGiven = true; i++; continue }
    const m = /^([A-Za-z_][\w\s\*]*?[\s\*])([A-Za-z_]\w*)\s*\(([^;]*)\)\s*\{\s*$/.exec(l)
    if (m && !/^(typedef|struct\s+\w+\s*\{)/.test(l)) {
      let j = i + 1
      while (j < lines.length && !/^\}/.test(lines[j])) j++
      out.push({ kind: 'fn', sig: l.replace(/\s*\{\s*$/, ''), name: m[2], text: lines.slice(i, j + 1).join('\n'), given: pendingGiven })
      pendingGiven = false
      i = j + 1
      continue
    }
    out.push({ kind: 'other', text: l, given: false })
    i++
  }
  return out
}

function stub(sig: string): string {
  const isVoid = /^\s*void\s/.test(sig) && !/^\s*void\s*\*/.test(sig)
  return `${sig} {\n    // TODO: write the body${isVoid ? '' : ' and return the result'}\n}`
}

let counter = 0
export function build(so: SOId, specs: Spec[]): Activity[] {
  const per = { e: 0, m: 0, h: 0 }
  return specs.map((sp) => {
    const n = ++per[sp.d]
    counter++
    const diff = DMAP[sp.d]
    const kind: Kind = sp.k ?? 'code'
    const mode = sp.mode ?? (kind === 'trace' ? 'program' : 'function')
    const ref = sp.ref.trim() + '\n'
    const ch = chunks(ref)
    const fns = ch.filter((c) => c.kind === 'fn' && c.name !== 'main')
    const studentFns = fns.filter((f) => !f.given)
    const signatures = studentFns.map((f) => f.sig!.trim())
    let starter = sp.starter
    if (!starter) {
      if (kind === 'trace') starter = ref
      else if (mode === 'program') starter = ref
      else if (diff === 'hard') {
        const keep = ch.filter((c) => c.kind === 'other' || c.given).map((c) => c.text).join('\n').trim()
        starter =
          HEADER +
          (keep ? keep + '\n\n' : '') +
          `// Write ${studentFns.length > 1 ? 'the functions' : 'the function'} described in the task here, from scratch.\n// The hidden tests call ${studentFns.map((f) => f.name + '(...)').join(', ')}.\n`
      } else {
        starter = HEADER + ch.map((c) => (c.kind === 'fn' && !c.given ? stub(c.sig!) : c.text)).join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
      }
    } else if (!/#include/.test(starter)) starter = HEADER + starter.replace(/^\n+/, '')
    const id = `${so}-${sp.d.toUpperCase()}${n}`
    const tagFor = (i: number) => sp.testSkills?.[i] ?? sp.skills ?? []
    const tests: Test[] =
      mode === 'program'
        ? sp.stdin?.length
          ? sp.stdin.map((inp, i, arr) => ({ id: `${id}-T${i + 1}`, name: `Test ${i + 1}`, stdin: inp, hidden: diff === 'hard' ? i > 0 : diff === 'medium' ? i === arr.length - 1 && arr.length > 2 : false, isSample: i === 0, skills: tagFor(i) }))
          : [{ id: `${id}-T1`, name: 'Program output', hidden: false, isSample: true, skills: tagFor(0) }]
        : (sp.tests ?? []).map((m, i, arr) => ({ id: `${id}-T${i + 1}`, name: `Test ${i + 1}`, main: m, hidden: diff === 'hard' ? i > 0 : diff === 'medium' ? i === arr.length - 1 && arr.length > 2 : false, isSample: i === 0, skills: tagFor(i) }))
    const req =
      sp.req ??
      (kind === 'trace'
        ? ['Read the program without running it.', 'Type the exact output you expect, line by line.', 'Then run the visualizer to check your prediction.']
        : mode === 'function'
          ? [
              'Do not write main() — the tests call your function from their own main().',
              sp.hideSig ? 'Choose the parameter types yourself; the sample call shows how the tests use your function.' : `Use exactly this signature: ${signatures.join('   ·   ')}`,
              diff === 'hard' ? 'Some test cases are hidden. Your function must work for any valid input, not only the sample.' : 'Run your code with the sample test before submitting.',
            ]
          : ['Keep the given code that is marked “given”.', 'The program’s output must match the expected output exactly.'])
    return {
      id,
      so,
      diff,
      n,
      kind,
      title: sp.t,
      scenario: sp.s,
      task: sp.task,
      requirements: req,
      competencies: sp.comp ?? [],
      mode,
      starter: starter!,
      ref,
      tests,
      checks: (sp.checks ?? []).map((c, i) => ({ ...c, id: c.id ?? `${id}-C${i + 1}` })),
      signatures: sp.hideSig ? [] : signatures,
      skillsUsed: sp.skills ?? [],
      constraints: sp.constraints ?? [],
      expectedBehavior: sp.expected ?? '',
      hints: sp.hints,
      build: sp.build,
      memory: sp.memory,
      explicit: { skills: sp.skills, testSkills: sp.testSkills },
    }
  })
}

/** The program that runs for one test. Student code always starts at line 1; the harness main() follows it. */
export function assemble(a: Activity, studentCode: string, test?: Test): string {
  return assembleProgram(a.mode, studentCode, test?.main)
}
export const totalBuilt = () => counter
