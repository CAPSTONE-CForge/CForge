// Content validator: npm run validate:content
// Fails (exit code 1) if any reference solution fails a test, any tag is missing or invalid, or any
// interactive item's answer does not match what the interpreter computes.
import { ACTIVITIES, BY_SO } from '../src/content/bank/index'
import { assemble, type Activity } from '../src/content/dsl'
import { runC } from '../src/engine/c/interpreter'
import { grade } from '../src/engine/grading/evaluate'
import { ITEMS, type Item } from '../src/content/items'
import { OBJECTIVES } from '../src/content/objectives'
import { SUBSKILL, SUBSKILLS } from '../src/content/subskills'
import { allowedFor } from '../src/content/tagging'
import { CHALLENGE_CATEGORIES, CHALLENGES } from '../src/content/challenges'
import { memoryAnswers } from '../src/content/bank/conversions'
import { LABS } from '../src/content/labs'

let bad = 0
const warnings: string[] = []
const fail = (msg: string) => { bad++; console.log('FAIL', msg) }
const H = '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n'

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
  for (const c of a.checks) if (!c.skills?.length || c.skills.some((s) => !SUBSKILL[s])) fail(`${a.id} ${c.id}: check has no valid sub-skill tag`)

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
  for (const c of a.checks) {
    if (c.special) continue
    if (new RegExp(c.re, c.flags ?? 'm').test(a.ref) !== c.must) fail(`${a.id}: concept check fails on the reference: ${c.msg}`)
  }
  const refEval = grade({ activity: a, submission: { kind: 'code', code: a.ref }, context: 'practice', submissionNo: 1, id: 'v', now: '' })
  if (!refEval.passed) fail(`${a.id}: reference does not pass the real grader`)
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
const hasDependents = new Set(OBJECTIVES.flatMap((o) => o.prereqs))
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

// ---------------------------------------------------------------- summary
const kinds = ACTIVITIES.reduce((m, a) => ((m[a.kind] = (m[a.kind] ?? 0) + 1), m), {} as Record<string, number>)
const testsTotal = ACTIVITIES.reduce((n, a) => n + a.tests.length, 0)
console.log(`activities ${ACTIVITIES.length} · kinds ${JSON.stringify(kinds)} · tests ${testsTotal} · items ${ITEMS.length} (diagnostic ${ITEMS.filter((i) => i.purpose === 'diagnostic').length}, quick check ${ITEMS.filter((i) => i.purpose === 'quickcheck').length}) · sub-skills ${SUBSKILLS.length}`)
console.log(`program-mode code/fix activities with one output test (documented exception): ${PROGRAM_SINGLE_TEST_OK.size} — ${[...PROGRAM_SINGLE_TEST_OK].join(', ')}`)
for (const w of warnings) console.log('warning', w)
console.log(bad ? `content validation FAILED: ${bad} problem(s)` : 'content validation passed: 0 problems')
if (bad) process.exit(1)
export type { Activity }
