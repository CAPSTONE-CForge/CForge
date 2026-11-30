// Rule-based sub-skill tagging for activities, tests and concept checks.
// Each activity's `skillsUsed`, per-test and per-check tags are inferred from the reference solution,
// the test drivers and the check patterns, unless the spec states them explicitly (explicit tags win).
// The rules are transparent and deterministic; the resulting tags still need instructor review.
import type { ObjectiveId, SubSkillId } from '../services/api/types'
import type { Activity, Check, Test } from './dsl'
import { chunks } from './dsl'
import { OBJ } from './objectives'
import { PATTERN } from './misconceptions'
import { SUBSKILL } from './subskills'

type Ctx = { code: string; all: string; a: Activity }
type Rule = { id: SubSkillId; when: (c: Ctx) => boolean }

const R = (id: SubSkillId, when: (c: Ctx) => boolean): Rule => ({ id, when })
const re = (r: RegExp) => (c: Ctx) => r.test(c.code)
const PROTO = /^\s*(?:const\s+)?[A-Za-z_][\w\s\*]*?[\s\*][A-Za-z_]\w*\s*\([^;{}]*\)\s*;\s*$/m
const NESTED_CALL = /\b[A-Za-z_]\w*\s*\([^()]*\b[A-Za-z_]\w*\s*\(/
const DEREF_WRITE = /\*\s*[A-Za-z_]\w*\s*(?:[+\-*/]?=(?!=)|\+\+|--)|\(\s*\*\s*[A-Za-z_]\w*\s*\)\s*(?:\+\+|--|[+\-*/]?=(?!=))|\+\+\s*\*\s*[A-Za-z_]|--\s*\*\s*[A-Za-z_]/
const PTR_PARAM = /\(\s*[^)]*\*\s*[A-Za-z_]\w*[^)]*\)\s*\{/
const VOID_FN = /^\s*void\s+[A-Za-z_]\w*\s*\(/m
const NONVOID_FN = /^\s*(?:const\s+)?(?:int|double|float|char|long|bool|struct\s+\w+|[A-Z]\w*)\s*\*?\s*[A-Za-z_]\w*\s*\([^;]*\)\s*\{/m

/** Construct detectors per sub-skill (used for every objective whose closure allows the sub-skill). */
const RULES: Rule[] = [
  R('1.1.prototype', re(PROTO)),
  R('1.1.signature-match', (c) => c.a.so === '1.1' && /argument|match|parameter/i.test(c.a.title + c.a.task)),
  R('1.1.declaration-parts', (c) => c.a.so === '1.1' && c.a.kind === 'trace'),
  R('1.2.use-params', (c) => c.a.so === '1.2' || (c.a.so === '1.7' && NONVOID_FN.test(c.code))),
  R('1.2.numeric-types', re(/\b(?:double|float)\b[\s\S]*\/|\(\s*double\s*\)|\d\.\d/)),
  R('1.2.loop-progress', (c) => /\b(?:while|for)\s*\(/.test(c.code) && ['1.2', '1.8'].includes(c.a.so)),
  R('1.3.call-order', (c) => c.a.so === '1.3' && (c.a.kind === 'trace' || /order/i.test(c.a.title + c.a.task))),
  R('1.3.nested-calls', (c) => ['1.3', '1.7'].includes(c.a.so) && NESTED_CALL.test(c.code)),
  R('1.3.reuse-helpers', (c) => c.a.checks.some((k) => k.mis === 'M_REUSE_HELPER') || (c.a.so === '1.3' && c.a.kind !== 'trace' && !/order/i.test(c.a.title))),
  R('1.4.store-return', (c) => /=\s*[A-Za-z_]\w*\s*\([^;]*\)\s*;/.test(c.code) && /\breturn\b/.test(c.all) && ['1.4', '1.7', '1.8', '2.2', '2.7', '2.8'].includes(c.a.so)),
  R('1.4.return-not-print', (c) => ['1.4', '1.7'].includes(c.a.so) && NONVOID_FN.test(c.code)),
  R('1.4.all-paths-return', (c) => ['1.4', '1.8'].includes(c.a.so) && /\bif\b[\s\S]*\breturn\b[\s\S]*\breturn\b/.test(c.code)),
  R('1.4.void-result', (c) => c.a.so === '1.4' && VOID_FN.test(c.code)),
  R('1.5.local-scope', (c) => ['1.5', '1.8'].includes(c.a.so)),
  R('1.5.init-before-use', (c) => ['1.5', '1.7', '1.8'].includes(c.a.so) && /\b(?:int|double)\s+\w+\s*=\s*0\s*;/.test(c.code)),
  R('1.5.lifetime', (c) => c.a.so === '1.5' && (/\bstatic\b/.test(c.code) || /^(?:int|double|char)\s+\w+\s*(?:=[^;]*)?;/m.test(c.code))),
  R('1.6.base-case', (c) => c.a.so === '1.6'),
  R('1.6.smaller-call', (c) => c.a.so === '1.6' && c.a.kind !== 'fix'),
  R('1.6.uses-recursion', (c) => c.a.so === '1.6' && c.a.kind === 'code'),
  R('3.1.address-of', (c) => /&\s*[A-Za-z_]\w*/.test(c.all) && ['3.1', '3.6', '3.7'].includes(c.a.so)),
  R('3.1.deref-write', (c) => DEREF_WRITE.test(c.code) && ['3.1', '3.6', '3.7'].includes(c.a.so)),
  R('3.1.init-pointer', (c) => c.a.so === '3.1' && /\*\s*[A-Za-z_]\w*\s*=\s*(?:&|NULL|0\b|[A-Za-z_])/.test(c.code)),
  R('3.1.value-vs-address', (c) => c.a.so === '3.1' && (c.a.kind === 'trace' || !DEREF_WRITE.test(c.code))),
  R('3.2.ptr-arith', (c) => ['3.2', '3.6', '3.7'].includes(c.a.so) && /\*\s*[A-Za-z_]\w*/.test(c.code) && /\*\s*\(\s*\w+\s*[+-]|\b\w+\s*\+\+|\+\+\s*\w+|return\s+[A-Za-z_]\w*\s*[+-]|=\s*[A-Za-z_]\w*\s*[+-]\s*\w+\s*;/.test(c.code)),
  R('3.2.bounds', (c) => /\[\s*\w+\s*\]|\*\s*\(/.test(c.code) && /\b(?:for|while)\b/.test(c.code) && ['3.2', '3.6', '3.7'].includes(c.a.so)),
  R('3.3.alloc-size', (c) => /\b(?:malloc|calloc|realloc)\s*\(/.test(c.code) && ['3.3', '3.6', '3.7'].includes(c.a.so)),
  R('3.3.free-once', (c) => /\bfree\s*\(/.test(c.all) && ['3.3', '3.5', '3.6', '3.7'].includes(c.a.so)),
  R('3.3.no-use-after-free', (c) => /\bfree\s*\(/.test(c.all) && (c.a.so === '3.3' || /after free|freed/i.test(c.a.title + c.a.task))),
  R('3.4.ptr-levels', (c) => c.a.so === '3.4' && /\*\s*\*/.test(c.code)),
  R('3.4.change-callers-pointer', (c) => c.a.so === '3.4' && /\*\s*\*\s*\w+\s*[,)]/.test(c.code) && /(?:^|[^*\w])\*\s*\w+\s*=(?!=)/m.test(c.code)),
  R('3.5.null-guard', (c) => /\bNULL\b|!\s*\w+\s*\)/.test(c.code) && ['3.5', '3.6', '3.7'].includes(c.a.so)),
  R('3.5.no-dangling', (c) => ['3.5', '3.7'].includes(c.a.so) && /dangling|returns? the address|survive|lifetime|local/i.test(c.a.title + c.a.task + c.a.scenario)),
  R('3.5.read-fault', (c) => c.a.so === '3.5' && (c.a.kind === 'fix' || c.a.kind === 'trace')),
  R('2.1.copy-semantics', (c) => c.a.so === '2.1' && (c.a.kind !== 'code' || !/\breturn\b/.test(c.code))),
  R('2.1.return-new-value', (c) => ['2.1', '2.7'].includes(c.a.so) && NONVOID_FN.test(c.code) && !PTR_PARAM.test(c.code)),
  R('2.1.value-or-address', (c) => ['2.7', '2.8'].includes(c.a.so)),
  R('2.2.pass-address', (c) => /&\s*[A-Za-z_]\w*/.test(c.all) && ['2.2', '2.7', '2.8'].includes(c.a.so)),
  R('2.2.write-through-param', (c) => DEREF_WRITE.test(c.code) && ['2.2', '2.7', '2.8'].includes(c.a.so)),
  R('2.2.pointer-and-return', (c) => ['2.2', '2.7'].includes(c.a.so) && PTR_PARAM.test(c.code) && NONVOID_FN.test(c.code)),
  R('2.3.const-readonly', (c) => c.a.so === '2.3' || (c.a.so === '2.7' && /\bconst\b/.test(c.code))),
  R('2.3.no-write-const', (c) => c.a.so === '2.3' && /\bconst\b/.test(c.code) && c.a.kind !== 'trace'),
  R('2.4.pass-size', (c) => ['2.4', '2.7'].includes(c.a.so) && /\w+\s*\[\s*\]|\*\s*\w+\s*,\s*int\s+\w+/.test(c.code) && /\bint\s+(?:n|len|count|size)\b/.test(c.code)),
  R('2.4.string-terminator', (c) => ['2.4', '2.7'].includes(c.a.so) && /'\\0'|\bchar\s*\*|char\s+\w+\s*\[/.test(c.code)),
  R('2.4.array-is-pointer', (c) => c.a.so === '2.4' && /\w+\s*\[\s*\w+\s*\]\s*[+\-*/]?=(?!=)/.test(c.code)),
  R('2.5.struct-pointer', (c) => ['2.5', '2.7', '2.8'].includes(c.a.so) && /->/.test(c.code)),
  R('2.5.arrow-dot', (c) => c.a.so === '2.5' && /->|\.\s*[A-Za-z_]\w*/.test(c.code)),
  R('2.6.pass-function', (c) => c.a.so === '2.6' && (c.a.kind === 'trace' || /\(\s*\*\s*\w+\s*\)\s*\(/.test(c.all))),
  R('2.6.call-callback', (c) => c.a.so === '2.6' && /\(\s*\*\s*\w+\s*\)\s*\(/.test(c.code)),
]

/** Sub-skills an activity of objective `o` may be tagged with: its own, or (integrated) its prerequisites'. */
export function allowedSkills(o: ObjectiveId): Set<SubSkillId> {
  const obj = OBJ[o]
  const objs = new Set<ObjectiveId>([o])
  if (obj.kind === 'integrated') {
    const walk = (x: ObjectiveId) => { for (const p of OBJ[x].prereqs) if (!objs.has(p)) { objs.add(p); walk(p) } }
    walk(o)
  } else {
    // technical objectives may also use direct prerequisites' sub-skills (e.g. 2.2 builds on 3.1 and 1.4)
    for (const p of obj.prereqs) objs.add(p)
  }
  return new Set(Object.values(SUBSKILL).filter((s) => objs.has(s.objective)).map((s) => s.id))
}

function studentCode(a: Activity): string {
  if (a.mode === 'program' || a.kind === 'trace') return a.ref
  return chunks(a.ref).filter((c) => !(c.kind === 'fn' && (c.given || c.name === 'main'))).map((c) => c.text).join('\n')
}

/** Refine one test's tags from what its driver code checks. */
function testTags(a: Activity, t: Test, base: SubSkillId[], allowed: Set<SubSkillId>): SubSkillId[] {
  const m = t.main ?? ''
  const pick: SubSkillId[] = []
  const add = (...ids: SubSkillId[]) => { for (const id of ids) if (allowed.has(id) && base.includes(id) && !pick.includes(id)) pick.push(id) }
  const passesAddress = /\(\s*[^)]*&\s*[A-Za-z_]/.test(m)
  const usesResult = /printf\s*\([^;]*,\s*[^;]*[A-Za-z_]\w*\s*\(|=\s*[A-Za-z_]\w*\s*\(/.test(m)
  const printsVarAfter = /\b[A-Za-z_]\w*\s*\([^;]*\)\s*;[\s\S]*printf\s*\([^;]*,\s*[A-Za-z_][\w.\[\]>-]*\s*[,)]/.test(m)
  if (/\bNULL\b/.test(m)) add('3.5.null-guard')
  if (/""/.test(m)) add('2.4.string-terminator')
  if (a.so === '1.6' && /\(\s*[01]\s*\)/.test(m)) add('1.6.base-case')
  if (passesAddress) add('2.2.pass-address', '3.1.address-of', '3.4.ptr-levels')
  if (printsVarAfter && passesAddress) add('2.2.write-through-param', '3.1.deref-write', '3.4.change-callers-pointer', '2.5.struct-pointer')
  if (printsVarAfter) add('2.4.array-is-pointer', '2.1.copy-semantics')
  if (usesResult) add('1.4.return-not-print', '2.1.return-new-value', '2.2.pointer-and-return', '1.2.use-params')
  // keep the activity's core skills that the refinement did not decide about
  return pick.length ? pick : base
}

/** The sub-skills an activity may be tagged with. A challenge may use every objective it combines, with their prerequisites. */
export function allowedFor(a: Pick<Activity, 'so' | 'challenge'>): Set<SubSkillId> {
  if (!a.challenge) return allowedSkills(a.so)
  const objs = new Set<ObjectiveId>()
  const walk = (x: ObjectiveId) => { if (objs.has(x)) return; objs.add(x); for (const p of OBJ[x].prereqs) walk(p) }
  for (const o of [...a.challenge.requires, ...a.challenge.recommended, ...a.challenge.alsoUses]) walk(o)
  return new Set(Object.values(SUBSKILL).filter((s) => objs.has(s.objective)).map((s) => s.id))
}

export function tagActivity(a: Activity, explicit: { skills?: SubSkillId[]; testSkills?: SubSkillId[][] }): void {
  const allowed = allowedFor(a)
  const code = studentCode(a)
  const ctx: Ctx = { code, all: a.ref + '\n' + a.tests.map((t) => t.main ?? '').join('\n'), a }
  let skills = explicit.skills ?? RULES.filter((r) => allowed.has(r.id) && r.when(ctx)).map((r) => r.id)
  if (!skills.length) {
    const own = Object.values(SUBSKILL).filter((s) => s.objective === a.so)
    if (own.length) skills = [own[0].id]
  }
  a.skillsUsed = skills
  a.tests = a.tests.map((t, i) => ({ ...t, skills: explicit.testSkills?.[i] ?? (a.mode === 'function' ? testTags(a, t, skills, allowed) : skills) }))
  a.checks = a.checks.map((c: Check) => {
    if (c.skills?.length) return c
    const p = c.mis ? PATTERN[c.mis] : undefined
    const s = p?.subSkill ?? (c.special === 'noleak' ? '3.3.free-once' : undefined)
    // a check may only point at a sub-skill this objective is allowed to use (never a later objective's)
    return { ...c, skills: s && allowed.has(s) ? [s] : skills.slice(0, 1) }
  })
}
