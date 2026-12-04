// Content validator: npm run validate:content [-- --report <folder>]
// Fails (exit code 1) if any reference solution fails a test, any tag is missing or invalid, any interactive item's answer
// does not match what the interpreter computes, or any rubric criterion, sub-skill pool or transfer pool is invalid
// (Phase 5). With --report, writes the rubric coverage report and the sub-skill alignment report (Markdown) to the folder.
import { ACTIVITIES, BY_SO } from '../src/content/bank/index'
import { assemble, isDiagnostic, type Activity } from '../src/content/dsl'
import { runC } from '../src/engine/c/interpreter'
import { grade } from '../src/engine/grading/evaluate'
import { ITEMS, type Item } from '../src/content/items'
import { OBJECTIVES } from '../src/content/objectives'
import { SUBSKILL, SUBSKILLS } from '../src/content/subskills'
import { allowedFor } from '../src/content/tagging'
import { CHALLENGE_CATEGORIES, CHALLENGES } from '../src/content/challenges'
import { memoryAnswers } from '../src/content/bank/conversions'
import { LABS } from '../src/content/labs'
import { isReleased, RELEASE, SUBSTITUTED } from '../src/content/release'
import { PRACTICE_HARD, RESERVED_PER_OBJECTIVE, RESERVED_VERIFICATION } from '../src/content/verificationPool'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { analyse, RULE_KINDS } from '../src/engine/grading/criteria'
import { RUBRIC_NOTES, WITHOUT_CRITERIA } from '../src/content/rubric'
import { TAG_DECISIONS } from '../src/content/alignment'
import { activityHints, buildCatalog } from '../src/content/catalog'
import { activitiesFor, indexContent } from '../src/adaptive'
import { basisOf, isMandatory } from '../src/content/dsl'
import { MODULES } from '../src/content/objectives'
import { renameLocals } from './variants'
import { checkBasicC } from './basic-c'

let bad = 0
const warnings: string[] = []
const fail = (msg: string) => { bad++; console.log('FAIL', msg) }
const H = '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n'

// ---------------------------------------------------------------- basic C only
for (const a of ACTIVITIES) for (const m of checkBasicC(a.id, [a, activityHints(a)], a.so)) fail(m)
for (const a of CHALLENGES) for (const m of checkBasicC(a.id, [a, activityHints(a)], 'IC')) fail(m)
for (const i of ITEMS) for (const m of checkBasicC(i.id, i, i.so)) fail(m)
// a lab's program depends on its controls, so every combination is built
for (const lab of Object.values(LABS)) for (const e of lab.experiments) {
  let combos: Record<string, string | number | boolean>[] = [{}]
  for (const c of e.controls) {
    const values = c.type === 'select' ? c.options.map((o) => o.value) : c.type === 'toggle' ? [true, false] : [c.def]
    combos = combos.flatMap((v) => values.map((x) => ({ ...v, [c.key]: x })))
  }
  const found = new Set(combos.flatMap((v) => checkBasicC(`lab ${e.id}`, { code: e.code(v) }, e.so[0])))
  for (const m of found) fail(m)
}

// ---------------------------------------------------------------- activities
const PROGRAM_SINGLE_TEST_OK = new Set<string>() // filled below with documented exceptions
for (const a of [...ACTIVITIES, ...CHALLENGES]) {
  const isCode = a.kind === 'code' || a.kind === 'fix'
  const allowed = allowedFor(a)
  if (!a.skillsUsed.length) fail(`${a.id}: no skillsUsed`)
  for (const s of a.skillsUsed) if (!SUBSKILL[s] || !allowed.has(s)) fail(`${a.id}: invalid skillsUsed tag ${s}`)
  for (const t of a.tests) {
    if (!t.skills.length) fail(`${a.id} ${t.id}: test has no sub-skill tag`)
    for (const s of t.skills) if (!SUBSKILL[s] || !allowed.has(s)) fail(`${a.id} ${t.id}: invalid test tag ${s}`)
  }
  for (const c of a.checks) {
    if (c.skills?.some((s) => !SUBSKILL[s] || !allowed.has(s))) fail(`${a.id} ${c.id}: criterion has a sub-skill tag its objective may not use`)
    if (isDiagnostic(c) && !c.skills?.length) fail(`${a.id} ${c.id}: diagnostic check has no sub-skill tag`)
  }

  if (a.kind === 'build') {
    const b = a.build!
    const pool = [...b.answer, ...b.distractors]
    if (!b.answer.length || b.answer.some((t) => !pool.includes(t))) fail(`${a.id}: build answer not in its tokens`)
    if (!grade({ activity: a, submission: { kind: 'build', tokens: b.answer }, context: 'practice', submissionNo: 1, id: 'v', now: '' }).passed) fail(`${a.id}: build answer does not pass`)
    continue
  }
  if (a.kind === 'memory') {
    const m = a.memory!
    const probe = memoryAnswers(a.ref, m.cells.map((c) => c.name))
    m.cells.forEach((c, i) => { if (c.answer !== probe[i]) fail(`${a.id}: memory cell ${c.name} = ${c.answer}, interpreter says ${probe[i]}`) })
    continue
  }
  if (a.kind === 'trace') {
    const r = runC(a.ref, { record: false })
    const traceCrashOk = a.so === '3.5'
    if (r.compileErrors.length || (r.runtimeError && !traceCrashOk)) fail(`${a.id}: trace program does not run (${r.compileErrors[0]?.msg ?? r.runtimeError?.msg})`)
    if (!r.output.trim()) fail(`${a.id}: trace program prints nothing`)
    continue
  }
  // code / fix: reference must pass every test cleanly
  if (a.mode === 'function' && a.tests.length < 2) fail(`${a.id}: function-mode activity needs at least 2 tests`)
  if (a.mode === 'program' && a.tests.length < 2) {
    PROGRAM_SINGLE_TEST_OK.add(a.id)
    if (!a.checks.length) fail(`${a.id}: one output test and no concept check — it would be graded on output alone`)
  }
  for (const t of a.tests) {
    const src = assemble(a, a.ref, t)
    let r
    try { r = runC(src, { record: false, stdin: t.stdin }) } catch (e) { fail(`${a.id} ${t.id}: interpreter crashed: ${(e as Error).message}`); continue }
    if (r.compileErrors.length || r.runtimeError || r.warnings.some((w) => ['W_LEAK', 'W_UNINIT_READ', 'W_NO_RETURN'].includes(w.code))) {
      fail(`${a.id} ${t.id}: reference fails — ${r.compileErrors.map((e) => e.code + ':' + e.line + ' ' + e.msg).join(' | ')} ${r.runtimeError?.msg ?? ''} ${r.warnings.map((w) => w.code).join(',')}`)
    }
    if (!r.output.trim()) warnings.push(`${a.id} ${t.id}: empty output`)
  }
  const refEval = grade({ activity: a, submission: { kind: 'code', code: a.ref }, context: 'practice', submissionNo: 1, id: 'v', now: '' })
  if (!refEval.passed) fail(`${a.id}: reference does not pass the real grader`)
  for (const c of refEval.checks) if (!c.passed) fail(`${a.id}: criterion fails on the reference: ${c.description}`)
  if (isCode) {
    const starterEval = grade({ activity: a, submission: { kind: 'code', code: a.starter }, context: 'practice', submissionNo: 1, id: 'v', now: '' })
    if (starterEval.passed) fail(`${a.id}: the starter code already passes`)
  }
}

// ---------------------------------------------------------------- distribution and coverage
const counts: Record<string, Record<string, number>> = {}
for (const [so, list] of Object.entries(BY_SO)) {
  const d = (counts[so] = { easy: 0, medium: 0, hard: 0 })
  list.forEach((a) => d[a.diff]++)
  if (d.easy !== 5 || d.medium !== 5 || d.hard !== 5) fail(`${so}: distribution ${JSON.stringify(d)} is not 5/5/5`)
}
if (ACTIVITIES.length !== 345) fail(`expected 345 activities, found ${ACTIVITIES.length}`)
const tagged = new Map<string, number>()
for (const a of ACTIVITIES) for (const s of new Set([...a.skillsUsed, ...a.tests.flatMap((t) => t.skills), ...a.checks.flatMap((c) => c.skills ?? [])])) tagged.set(s, (tagged.get(s) ?? 0) + 1)
for (const s of SUBSKILLS) if (!tagged.get(s.id)) fail(`sub-skill ${s.id} has no activity that exercises it (no reinforcement possible)`)
for (const s of SUBSKILLS) if (s.demo) { const [m, e] = s.demo.split('/'); if (!LABS[m as keyof typeof LABS]?.experiments.some((x) => x.id === e)) fail(`sub-skill ${s.id}: demo ${s.demo} does not exist`) }

// ---------------------------------------------------------------- initial release (proposal: 207 activities)
// The bank holds 345 authored activities; the initial release publishes RELEASE.perLevel per difficulty per objective.
const RELEASED = ACTIVITIES.filter(isReleased)
if (RELEASED.length !== 207) fail(`release ${RELEASE.id}: ${RELEASED.length} activities, expected 207`)
for (const [so, list] of Object.entries(BY_SO)) {
  const rel = list.filter(isReleased)
  for (const diff of ['easy', 'medium', 'hard'] as const) if (rel.filter((a) => a.diff === diff).length !== RELEASE.perLevel) fail(`${so}: release has ${rel.filter((a) => a.diff === diff).length} ${diff}, expected ${RELEASE.perLevel}`)
  const reserved = RESERVED_VERIFICATION[so as keyof typeof RESERVED_VERIFICATION] ?? []
  if (reserved.length !== RESERVED_PER_OBJECTIVE) fail(`${so}: ${reserved.length} reserved activities, expected ${RESERVED_PER_OBJECTIVE}`)
  for (const id of reserved) { const a = rel.find((x) => x.id === id); if (!a || a.diff !== 'hard') fail(`${so}: reserved ${id} is not a released Hard activity`) }
  const practice = PRACTICE_HARD[so as keyof typeof PRACTICE_HARD]
  if (!rel.some((a) => a.id === practice && a.diff === 'hard') || reserved.includes(practice)) fail(`${so}: Hard Task 1 (${practice}) is not a released Hard practice activity`)
  // a verification activity must be decided by hidden tests and must ask the student to write or repair code
  for (const id of reserved) { const a = rel.find((x) => x.id === id); if (a && (!['code', 'fix'].includes(a.kind) || a.tests.length < 3 || a.tests.filter((t) => t.hidden).length < 2)) fail(`${so}: verification activity ${id} needs a code or fix task with at least 3 tests, 2 hidden`) }
}
// distribution of the release (proposal): per module 3 objectives' worth of Easy/Medium/Hard; 161 practice, 46 verification
const EXPECTED_MODULE: Record<string, number> = { functions: 72, pointers: 63, params: 72 }
for (const m of MODULES) {
  const n = RELEASED.filter((a) => OBJECTIVES.find((o) => o.id === a.so)?.module === m.id).length
  if (EXPECTED_MODULE[m.id] === undefined) fail(`module ${m.id}: no expected release count`)
  else if (n !== EXPECTED_MODULE[m.id]) fail(`module ${m.id}: ${n} released activities, expected ${EXPECTED_MODULE[m.id]}`)
}
const ICV_IDS = new Set(Object.values(RESERVED_VERIFICATION).flat())
if (ICV_IDS.size !== 46) fail(`${ICV_IDS.size} reserved verification activities, expected 46`)
if (RELEASED.filter((a) => !ICV_IDS.has(a.id)).length !== 161) fail(`${RELEASED.filter((a) => !ICV_IDS.has(a.id)).length} released practice activities, expected 161`)
if (CHALLENGES.length !== 15) fail(`${CHALLENGES.length} integrated challenges, expected 15`)
// a substitution releases an authored activity of the same objective and difficulty in place of another, which stays
// authored and unpublished (content versioning keeps both)
for (const [out, inn] of Object.entries(SUBSTITUTED)) {
  const a = ACTIVITIES.find((x) => x.id === out), b = ACTIVITIES.find((x) => x.id === inn)
  if (!a || !b) { fail(`substitution ${out} -> ${inn}: activity not authored`); continue }
  if (isReleased(a)) fail(`substitution ${out} -> ${inn}: ${out} is still released`)
  if (!isReleased(b)) fail(`substitution ${out} -> ${inn}: ${inn} is not released`)
  if (a.so !== b.so || a.diff !== b.diff) fail(`substitution ${out} -> ${inn}: different objective or difficulty`)
  if (b.n <= RELEASE.perLevel) fail(`substitution ${out} -> ${inn}: ${inn} was already in the initial selection`)
}
const relTagged = new Set(RELEASED.filter((a) => !Object.values(RESERVED_VERIFICATION).flat().includes(a.id)).flatMap((a) => [...a.skillsUsed, ...a.tests.flatMap((t) => t.skills), ...a.checks.flatMap((c) => c.skills ?? [])]))
const uncovered = SUBSKILLS.filter((s) => !relTagged.has(s.id)).map((s) => s.id)
if (uncovered.length) warnings.push(`release ${RELEASE.id}: sub-skills with no released practice activity (reinforcement falls back to the quick check only): ${uncovered.join(', ')}`)

// ---------------------------------------------------------------- integrated challenges (Table 18)
const bankRefs = new Set(ACTIVITIES.map((a) => a.ref.replace(/\s+/g, ' ').trim()))
for (const cat of CHALLENGE_CATEGORIES) {
  const list = CHALLENGES.filter((c) => c.challenge?.category === cat.id)
  if (list.length !== 3) fail(`${cat.id}: ${list.length} challenges, expected 3`)
  if (!list.some((c) => c.challenge?.transfer === 'far')) fail(`${cat.id}: no far-transfer challenge`)
}
for (const c of CHALLENGES) {
  if (c.diff !== 'hard') fail(`${c.id}: a challenge must be Hard`)
  if (bankRefs.has(c.ref.replace(/\s+/g, ' ').trim())) fail(`${c.id}: same reference solution as a bank activity`)
  if (/malloc|calloc|realloc/.test(c.ref) && !c.checks.some((k) => k.special === 'noleak')) fail(`${c.id}: heap challenge without a leak check`)
  for (const o of c.challenge!.requires) if (!OBJECTIVES.some((x) => x.id === o)) fail(`${c.id}: unknown required objective ${o}`)
}
if (new Set(CHALLENGES.map((c) => c.id)).size !== CHALLENGES.length || CHALLENGES.some((c) => ACTIVITIES.some((a) => a.id === c.id))) fail('challenge ids collide')

// ---------------------------------------------------------------- items
const technical = OBJECTIVES.filter((o) => o.kind === 'technical').map((o) => o.id)
// a weakness can be traced to the candidate scope of an objective (authored `related` and genuine prerequisites)
const hasDependents = new Set(OBJECTIVES.flatMap((o) => [...o.related, ...o.genuine]))
for (const so of technical) {
  const n = ITEMS.filter((i) => i.purpose === 'diagnostic' && i.so === so).length
  if (n < 2) fail(`objective ${so}: only ${n} diagnostic item(s); at least 2 are required`)
}
for (const s of SUBSKILLS) {
  if (!hasDependents.has(s.objective)) continue
  if (!ITEMS.some((i) => i.purpose === 'quickcheck' && i.subSkills.includes(s.id))) fail(`sub-skill ${s.id} can be suspected cross-module but has no quick-check item`)
}
const types = new Set(ITEMS.filter((i) => i.purpose === 'diagnostic').map((i) => i.type))
for (const t of ['build', 'order', 'memory', 'arrow', 'repair', 'params', 'minitask']) if (!types.has(t as Item['type'])) fail(`diagnostic has no ${t} item`)

function wrapMain(code: string) {
  return /\bmain\s*\(/.test(code) ? H + code : `${H}int main(void) {\n${code}\nreturn 0;\n}`
}
for (const it of ITEMS) {
  if (!it.subSkills.length || it.subSkills.some((s) => !SUBSKILL[s])) fail(`${it.id}: invalid sub-skill tags ${it.subSkills.join(',')}`)
  switch (it.type) {
    case 'build': {
      const pool = [...it.tokens]
      for (const t of it.answer) { const k = pool.indexOf(t); if (k < 0) fail(`${it.id}: answer token "${t}" not available`); else pool.splice(k, 1) }
      break
    }
    case 'order': {
      const n = it.steps.length
      for (const ans of it.answers ?? [it.steps.map((_, i) => String(i))]) if (ans.length !== n || new Set(ans).size !== n) fail(`${it.id}: invalid order answer`)
      if (it.code) {
        const r = runC(wrapMain(it.code), { record: false })
        if (!r.compileErrors.length && !r.runtimeError) {
          const printed = r.output.replace(/\n$/, '').split('\n')
          const ok = (it.answers ?? [it.steps.map((_, i) => String(i))]).some((ans) => ans.map((i) => it.steps[+i]).join('\n') === printed.join('\n'))
          if (!ok && printed.length === n) fail(`${it.id}: order answer does not match the program output`)
        }
      }
      break
    }
    case 'memory': {
      const prog = wrapMain(it.code ?? '')
      const cells = it.cells.filter((c) => c.owner === 'main')
      if (cells.length) {
        try {
          const got = memoryAnswers(prog, cells.map((c) => c.name))
          cells.forEach((c, i) => { if (c.answer !== got[i]) fail(`${it.id}: memory ${c.name} = ${c.answer}, interpreter says ${got[i]}`) })
        } catch (e) { fail(`${it.id}: memory probe failed: ${(e as Error).message}`) }
      }
      break
    }
    case 'arrow': {
      if (!it.boxes.some((b) => b.name === it.answer)) fail(`${it.id}: arrow answer is not a box`)
      if (!/\bmain\s*\(/.test(it.code ?? '')) {
        const r = runC(`${H}int main(void) {\n${it.code}\nprintf("%d\\n", ${it.pointer} == &${it.answer});\nreturn 0;\n}`, { record: false })
        if (r.output.trim() !== '1') fail(`${it.id}: arrow answer ${it.answer} is not where ${it.pointer} points (${r.compileErrors[0]?.msg ?? r.output})`)
      }
      break
    }
    case 'repair': {
      const r = runC((it.code ?? '').includes('#include') ? it.code! : H + it.code, { record: false })
      if (!r.compileErrors.length && !r.runtimeError && r.output.trim() === it.expected.trim()) fail(`${it.id}: the code to repair already prints the expected output`)
      break
    }
    case 'params':
      for (const s of it.slots) if (!it.args.includes(s.answer)) fail(`${it.id}: slot ${s.name} answer not among the arguments`)
      break
    case 'minitask':
      for (const main of it.tests) {
        const r = runC(H + it.ref + `\n\nint main(void) {\n${main}\nreturn 0;\n}`, { record: false })
        if (r.compileErrors.length || r.runtimeError || r.warnings.some((w) => w.code === 'W_LEAK')) fail(`${it.id}: minitask reference fails: ${r.compileErrors[0]?.msg ?? r.runtimeError?.msg ?? 'leak'}`)
      }
      break
  }
}

// ---------------------------------------------------------------- rubric criteria (Phase 5; SRS FR-ACT-01, CAR)
// Every released activity: criteria present (or documented as impossible), well formed, decided by a supported mechanism,
// satisfied by the reference AND by an alternative correct solution (locals renamed: names never decide), not all met by
// a failing submission (the starter, a wrong prediction). Rule semantics (partial, bypass, pass-the-tests-but-not-the-
// requirement cases per rule kind) are tested in tests/criteria.test.ts and tests/rubric.test.ts.
const gradeOf = (a: Activity, submission: Parameters<typeof grade>[0]['submission']) => grade({ activity: a, submission, context: 'practice', submissionNo: 1, id: 'v', now: '' })
const RESERVED = new Set(Object.values(RESERVED_VERIFICATION).flat())
type CoverageRow = { a: Activity; mechanisms: string; status: string }
const coverage: CoverageRow[] = []
const variantsRun = { reference: 0, alternative: 0, failing: 0 }
for (const a of RELEASED) {
  const why = WITHOUT_CRITERIA[a.id]
  if (!a.checks.length && !why) fail(`${a.id}: no rubric criteria, and none documented as impossible (WITHOUT_CRITERIA)`)
  if (a.checks.length && why) fail(`${a.id}: documented as without criteria but has criteria`)
  if (RESERVED.has(a.id) && !a.checks.length) fail(`${a.id}: verification activity without rubric criteria: its CAR condition could never be decided (insufficient CAR evidence)`)
  const ref = analyse(a.ref)
  const keys = new Set<string>()
  const nonCode = a.kind === 'trace' || a.kind === 'memory' || a.kind === 'build'
  for (const c of a.checks) {
    const mech = [c.rule, c.response, c.special, c.re || undefined].filter(Boolean).length
    if (mech !== 1) fail(`${c.id}: ${mech} decision mechanisms (exactly one expected)`)
    if (!c.msg?.trim()) fail(`${c.id}: empty criterion description`)
    if (c.level !== 'mandatory' && c.level !== 'supplementary') fail(`${c.id}: no level (mandatory or supplementary)`)
    if (c.rule && !RULE_KINDS.includes(c.rule.r)) fail(`${c.id}: unsupported rule ${String(c.rule.r)}`)
    if (c.rule) for (const k of ['fn', 'caller', 'callee'] as const) { const v = (c.rule as Record<string, unknown>)[k]; if (typeof v === 'string' && !ref?.prog.funcs.has(v)) fail(`${c.id}: rule names ${v}, which the activity does not define`) }
    if (c.re) { try { new RegExp(c.re, c.flags) } catch { fail(`${c.id}: invalid pattern`) } }
    if (nonCode && !c.response) fail(`${c.id}: a source-code criterion on a ${a.kind} activity (no code is written)`)
    if (!nonCode && c.response) fail(`${c.id}: a response criterion on a ${a.kind} activity`)
    const key = JSON.stringify(c.rule ?? c.response ?? c.special ?? c.re)
    if (keys.has(key)) fail(`${c.id}: duplicate criterion`)
    keys.add(key)
  }
  if (!a.checks.length) { coverage.push({ a, mechanisms: '—', status: 'no criterion possible (documented)' }); continue }
  const notMet = (ev: ReturnType<typeof gradeOf>) => ev.checks.filter((c) => !c.passed).map((c) => c.id)
  let status: string
  if (!nonCode) {
    const refEv = gradeOf(a, { kind: 'code', code: a.ref })
    const alt = gradeOf(a, { kind: 'code', code: renameLocals(a) })
    const start = gradeOf(a, { kind: 'code', code: a.starter })
    variantsRun.reference++; variantsRun.alternative++; variantsRun.failing++
    if (notMet(refEv).length) fail(`${a.id}: the reference does not meet ${notMet(refEv).join(', ')}`)
    if (!alt.passed || notMet(alt).length) fail(`${a.id}: an alternative correct solution (locals renamed) is rejected: ${notMet(alt).join(', ') || 'tests'}`)
    if (start.passed) fail(`${a.id}: the starter passes`)
    const startMet = start.checks.filter((c) => c.passed && a.checks.find((x) => x.id === c.id && isMandatory(x))).length
    status = `reference ✓ · alternative ✓ · starter ✗ (${notMet(start).length} of ${a.checks.length} not met${startMet ? `; ${startMet} mandatory already met by the given code` : ''})`
  } else {
    const r = runC(a.ref, { record: false })
    const right = a.kind === 'trace' ? { kind: 'trace' as const, lines: r.output.replace(/\n+$/, '').split('\n') }
      : a.kind === 'memory' ? { kind: 'memory' as const, cells: Object.fromEntries(a.memory!.cells.map((c) => [c.name, c.answer])) }
      : { kind: 'build' as const, tokens: a.build!.answer }
    const wrong = right.kind === 'trace' ? { ...right, lines: right.lines.map((l, i) => (i === 0 ? l + ' ?' : l)) }
      : right.kind === 'memory' ? { ...right, cells: { ...right.cells, [a.memory!.cells[0].name]: '?' } }
      : { ...right, tokens: right.tokens.map((t, i) => (i === 0 ? '?' : t)) }
    const ok = gradeOf(a, right), bad = gradeOf(a, wrong)
    variantsRun.reference++; variantsRun.failing++
    if (!ok.passed || notMet(ok).length) fail(`${a.id}: the correct response does not meet every criterion`)
    if (bad.passed || notMet(bad).length !== 1) fail(`${a.id}: one wrong element is not isolated by the response criteria (${notMet(bad).length} of ${a.checks.length} not met)`)
    status = `correct response ✓ · one wrong element ✗ (${notMet(bad).length} of ${a.checks.length} not met)`
  }
  coverage.push({ a, mechanisms: [...new Set(a.checks.map(basisOf))].join(', '), status })
}

// ---------------------------------------------------------------- sub-skill pools and transfer eligibility (Phase 5)
const engine = indexContent(buildCatalog())
type PoolRow = { id: string; pool: string[]; transfer: string; gap: string }
const pools: PoolRow[] = []
for (const s of SUBSKILLS) {
  const pool = activitiesFor(engine, s.id)
  for (const p of pool) {
    const a = ACTIVITIES.find((x) => x.id === p.id)
    if (!a || !isReleased(a) || p.reserved || p.challenge) fail(`pool ${s.id}: ${p.id} is not a released practice activity`)
    else if (!allowedFor(a).has(s.id)) fail(`pool ${s.id}: ${p.id} is tagged with a sub-skill its objective may not use`)
  }
  if (pool.length < 2) fail(`pool ${s.id}: ${pool.length} released practice activit${pool.length === 1 ? 'y' : 'ies'}: reinforcement cannot give a practice activity and a different unseen check`)
  const transfer = pool.length >= 2 ? `eligible: ${pool.length} activities (a practice round and an unseen check of the same sub-skill can differ)` : 'not possible from the own pool'
  pools.push({ id: s.id, pool: pool.map((p) => p.id), transfer, gap: pool.length < 4 ? `small pool (${pool.length}): a second reinforcement cycle may find every activity seen (exhausted; recorded with its reason)` : '' })
}
for (const [id, d] of Object.entries(TAG_DECISIONS)) {
  const a = ACTIVITIES.find((x) => x.id === id)
  if (!a || !isReleased(a)) { fail(`alignment decision for ${id}: not a released activity`); continue }
  for (const t of d.add ?? []) if (!a.skillsUsed.includes(t)) fail(`alignment decision for ${id}: ${t} was not added`)
  for (const t of d.remove ?? []) if (a.skillsUsed.includes(t) || a.tests.some((x) => x.skills.includes(t))) fail(`alignment decision for ${id}: ${t} is still tagged`)
}
const withCriteria = RELEASED.filter((a) => a.checks.length).length
console.log(`rubric criteria: ${withCriteria} of ${RELEASED.length} released activities (${RELEASED.length - withCriteria} documented without: ${Object.keys(WITHOUT_CRITERIA).join(', ') || 'none'}); criteria ${RELEASED.reduce((n, a) => n + a.checks.length, 0)} (mandatory ${RELEASED.reduce((n, a) => n + a.checks.filter(isMandatory).length, 0)}, supplementary ${RELEASED.reduce((n, a) => n + a.checks.filter((c) => !isMandatory(c)).length, 0)}); variants graded: reference ${variantsRun.reference}, alternative ${variantsRun.alternative}, failing ${variantsRun.failing}`)
console.log(`sub-skill pools: ${pools.length}; smaller than 4: ${pools.filter((p) => p.pool.length < 4).map((p) => `${p.id} (${p.pool.length})`).join(', ') || 'none'}`)

const reportDir = (() => { const i = process.argv.indexOf('--report'); return i >= 0 ? process.argv[i + 1] : undefined })()
if (reportDir) {
  mkdirSync(reportDir, { recursive: true })
  const md = (t: string) => t.replace(/\|/g, '\\|').replace(/\n/g, ' ')
  const obj = (so: string) => OBJECTIVES.find((o) => o.id === so)!
  const lines = [
    '# Activity rubric coverage report',
    '',
    `Generated by \`npm run validate:content -- --report <folder>\` from the content itself (content version in src/content/version.ts; release ${RELEASE.id}). Do not edit by hand: change content/rubric.ts and regenerate.`,
    '',
    'Columns: the criterion level (M = mandatory: decides completion with the tests; S = supplementary: counted in CAR only; "(diagnostic)" = also diagnostic evidence: failing it can name its sub-skill as a weakness, see docs/research/PHASE6_DIAGNOSTIC_COVERAGE.md) and its text as the student sees it; the evaluation mechanism (structural: a rule on the parsed program, names free; response: one element of a prediction or construction; runtime: the interpreter\'s leak check; pattern: a source pattern kept only for given names); the validation status (technical checks run by the validator). Researcher or instructor validation of the criteria has not taken place.',
    '',
    `Summary: ${withCriteria} of ${RELEASED.length} released activities have rubric criteria; ${RELEASED.length - withCriteria} cannot support one (listed at the end).`,
    '',
    '| Activity ID | Module | Submodule | Difficulty | Learning Objective | Sub-skills | Rubric Criteria | Evaluation Mechanism | Validation Status |',
    '|---|---|---|---|---|---|---|---|---|',
    ...coverage.map(({ a, mechanisms, status }) => {
      const o = obj(a.so)
      const crit = a.checks.length ? a.checks.map((c) => `${isMandatory(c) ? 'M' : 'S'}${isDiagnostic(c) ? ' (diagnostic)' : ''}: ${md(c.msg)}`).join('<br>') : '—'
      return `| ${a.id}${RESERVED.has(a.id) ? ' (ICV)' : ''} | ${MODULES.find((m) => m.id === o.module)!.title} | ${o.id} ${md(o.title)} | ${a.diff} | ${md(o.competencies.join('; '))} | ${a.skillsUsed.join(', ')} | ${crit} | ${mechanisms} | ${md(status)} |`
    }),
    '',
    '## Activities without criteria',
    '',
    ...Object.entries(WITHOUT_CRITERIA).map(([id, why]) => `- **${id}**: ${why}`),
    '',
    '## Template rules not kept, by activity',
    '',
    'A rule from the objective template is kept only if the reference solution satisfies it (otherwise it is not part of the intended solution) and the review did not drop it.',
    '',
    ...RUBRIC_NOTES.filter((n) => n.dropped.length && RELEASED.some((a) => a.id === n.activity)).map((n) => `- ${n.activity}: ${n.dropped.map((d) => `${d.rule} (${d.why})`).join('; ')}`),
    '',
  ]
  writeFileSync(join(reportDir, 'RUBRIC_COVERAGE.md'), lines.join('\n'))
  const al = [
    '# Sub-skill alignment report',
    '',
    `Generated by \`npm run validate:content -- --report <folder>\`. Pools are the released practice activities tagged with the sub-skill (activity, test or mandatory-criterion tags); reserved verification tasks and integrated challenges are never in a pool, and no activity is added only to fill one. Tag decisions of the Phase 5 review are in src/content/alignment.ts. Researcher or instructor review of the alignment has not taken place.`,
    '',
    '| Sub-skill | Associated Activities | Alignment Justification | Transfer Eligibility | Remaining Content Gap |',
    '|---|---|---|---|---|',
    ...pools.map((p) => {
      const s = SUBSKILL[p.id]
      const decided = p.pool.filter((id) => TAG_DECISIONS[id]?.add?.includes(p.id))
      const just = `${md(s.label)} (SO ${s.objective}). Tagged by the rule-based tagger from the reference, tests and criteria${decided.length ? `; added in review: ${decided.map((id) => `${id} (${md(TAG_DECISIONS[id].why)})`).join(' ')}` : ''}`
      return `| ${p.id} | ${p.pool.join(', ')} (${p.pool.length}) | ${just} | ${p.transfer} | ${p.gap || 'none'} |`
    }),
    '',
    '## Tags removed in review',
    '',
    ...Object.entries(TAG_DECISIONS).filter(([, d]) => d.remove?.length).map(([id, d]) => `- ${id}: removed ${d.remove!.join(', ')}${d.add?.length ? `, added ${d.add.join(', ')}` : ''}. ${d.why}`),
    '',
  ]
  writeFileSync(join(reportDir, 'SUBSKILL_ALIGNMENT.md'), al.join('\n'))
  console.log(`reports written: ${join(reportDir, 'RUBRIC_COVERAGE.md')}, ${join(reportDir, 'SUBSKILL_ALIGNMENT.md')}`)
}

// ---------------------------------------------------------------- summary
const kinds = ACTIVITIES.reduce((m, a) => ((m[a.kind] = (m[a.kind] ?? 0) + 1), m), {} as Record<string, number>)
const testsTotal = ACTIVITIES.reduce((n, a) => n + a.tests.length, 0)
console.log(`activities ${ACTIVITIES.length} (released ${RELEASED.length}, ${RELEASE.id}) · kinds ${JSON.stringify(kinds)} · tests ${testsTotal} · items ${ITEMS.length} (diagnostic ${ITEMS.filter((i) => i.purpose === 'diagnostic').length}, quick check ${ITEMS.filter((i) => i.purpose === 'quickcheck').length}) · sub-skills ${SUBSKILLS.length}`)
console.log(`program-mode code/fix activities with one output test (documented exception): ${PROGRAM_SINGLE_TEST_OK.size} — ${[...PROGRAM_SINGLE_TEST_OK].join(', ')}`)
for (const w of warnings) console.log('warning', w)
console.log(bad ? `content validation FAILED: ${bad} problem(s)` : 'content validation passed: 0 problems')
if (bad) process.exit(1)
export type { Activity }
