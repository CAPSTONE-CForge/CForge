// Rubric criteria of the released activities (SRS FR-ACT-01; proposal Table 22, CAR; Phase 5 rubric coverage).
//
// Every released activity gets criteria that measure its objective's own skill, decided deterministically:
//  - code and fix activities: structural rules on the parsed program (engine/grading/criteria.ts). Which rules apply
//    follows from the objective (OBJECTIVE_RULES) and from what the activity itself fixes: the functions the student
//    writes, the given helpers, and the wording of the task. A rule is only kept when the reference solution satisfies
//    it, so a criterion never rejects the intended solution;
//  - trace, memory and build activities: their interaction responses (each output line, each memory box, each part of
//    the construction). No source-code criterion is forced on an activity in which no code is written.
// Levels (proposal, Evaluation B: completion = all tests and all mandatory concept criteria):
//  - mandatory: the objective's defining construct, when the task asks for it (its wording names the construct), or
//    when it cannot be reached otherwise; correct output without it is not a success;
//  - supplementary: an objective-aligned quality the task does not require; counted in CAR, never blocking completion
//    and never used by the adaptive rules.
// The criteria were derived by rule and reviewed per activity (overrides below); instructor validation is pending.
import type { SubSkillId } from '../services/api/types'
import { runC } from '../engine/c/interpreter'
import { analyse, decide, describe, type Rule } from '../engine/grading/criteria'
import { chunks, type Activity, type Check } from './dsl'
import { isReleased } from './release'
import { allowedFor } from './tagging'

type Level = 'mandatory' | 'supplementary'
type Candidate = { rule: Rule; level: Level; skills: SubSkillId[]; mis?: string; diagnostic?: string }

/** What makes a construct "asked for" in the task text (then it is mandatory). */
const STATED: Partial<Record<Rule['r'], RegExp>> = {
  'calls': /\b(call|calls|calling|using|uses|use|by calling|only calls)\b/i,
  'static-local': /\bstatic\b/i,
  'no-loop': /\b(without loops?|no loops?|recursively)\b/i,
  'pointer-arith': /\b(pointer arithmetic|moving pointer|two pointers|with pointers|using a pointer|walking with a (char )?pointer|by moving a pointer|from a \+ s|pointer subtraction)\b/i,
  'null-guard': /\bNULL\b/,
  'free-all': /\bfree\b/i,
  'alloc-sizeof': /./, // every allocation task: the size of the request is the skill (3.3.alloc-size)
  'no-output': /\breturn/i,
  'signature': /\b(signature|parameter|pointer|pass-by-value|Do not use pointers|tests call \w+\(&|calls? \w+\(&)/i,
  'terminator': /\\0|string/i,
}

/** Objective templates: rules per function the student writes. `M` = mandatory when stated, `S` = supplementary. */
type T = (fn: string, ctx: Ctx) => Candidate[]
type Ctx = { a: Activity; given: string[]; studentFns: string[]; callees: (fn: string) => string[]; hasIf: (fn: string) => boolean; nonVoid: (fn: string) => boolean; params: (fn: string) => number; retPtr: (fn: string) => boolean; constPtrParams: (fn: string) => number[] }
const M = (rule: Rule, skills: SubSkillId[], mis?: string): Candidate => ({ rule, level: 'mandatory', skills, mis })
const S = (rule: Rule, skills: SubSkillId[]): Candidate => ({ rule, level: 'supplementary', skills })
/** A mandatory criterion that is also diagnostic evidence (Phase 6). Only where failing it, while the tests pass, can only
 *  mean the weakness of its sub-skill; `why` records that argument. Rubric criteria are not diagnostic by default. */
const D = (rule: Rule, skills: SubSkillId[], mis: string, why: string): Candidate => ({ rule, level: 'mandatory', skills, mis, diagnostic: why })

const quality = (fn: string, c: Ctx): Candidate[] => [
  ...(c.params(fn) ? [S({ r: 'uses-params', fn }, ['1.2.use-params'])] : []),
  ...(c.nonVoid(fn) ? [S({ r: 'no-output', fn }, ['1.4.return-not-print'])] : []),
  ...(c.nonVoid(fn) && c.hasIf(fn) ? [S({ r: 'all-paths-return', fn }, ['1.4.all-paths-return'])] : []),
]
const helpers = (fn: string, c: Ctx): Candidate[] => c.callees(fn).map((h) => M({ r: 'calls', fn, callee: h }, ['1.3.reuse-helpers'], 'M_REUSE_HELPER'))

const OBJECTIVE_RULES: Record<string, T> = {
  '1.1': (fn) => [M({ r: 'prototype', fn }, ['1.1.prototype'], 'M_NO_PROTOTYPE'), S({ r: 'signature', fn }, ['1.1.signature-match'])],
  // 1.2: the function works on the values passed in (its parameters) and hands its result back
  '1.2': (fn, c) => quality(fn, c).map((x) => (x.rule.r === 'uses-params' ? { ...x, level: 'mandatory' as const } : x)),
  '1.3': (fn, c) => [...helpers(fn, c), ...quality(fn, c)],
  '1.4': (fn, c) => [
    ...(c.nonVoid(fn) ? [M({ r: 'no-output', fn }, ['1.4.return-not-print'], 'M_PRINT_NOT_RETURN')] : []),
    ...(c.nonVoid(fn) && c.hasIf(fn) ? [M({ r: 'all-paths-return', fn }, ['1.4.all-paths-return'])] : []),
    ...helpers(fn, c),
  ],
  '1.5': (fn) => [M({ r: 'static-local', fn }, ['1.5.lifetime'], 'M_SCOPE'), S({ r: 'uses-global', fn }, ['1.5.lifetime']), S({ r: 'no-globals', fn }, ['1.5.local-scope'])],
  '1.6': (fn) => [M({ r: 'recursive', fn }, ['1.6.uses-recursion'], 'M_NO_RECURSION'), M({ r: 'no-loop', fn }, ['1.6.uses-recursion'], 'M_NO_RECURSION'), S({ r: 'all-paths-return', fn }, ['1.6.base-case'])],
  '1.7': (fn, c) => [...helpers(fn, c), ...quality(fn, c)],
  '1.8': (fn, c) => [...c.callees(fn).map((h) => S({ r: 'calls', fn, callee: h }, ['1.3.reuse-helpers'])), ...quality(fn, c), S({ r: 'static-local', fn }, ['1.5.lifetime'])],
  '3.1': (fn) => [M({ r: 'writes-through', fn }, ['3.1.deref-write'], 'M_DEREF_MISSING'), M({ r: 'null-guard', fn }, ['3.5.null-guard']), S({ r: 'signature', fn }, ['3.1.value-vs-address']), S({ r: 'pointer-init', fn }, ['3.1.init-pointer'])],
  '3.2': (fn) => [M({ r: 'pointer-arith', fn }, ['3.2.ptr-arith'], 'M_PTR_ARITH'), S({ r: 'size-param', fn }, ['3.2.bounds'])],
  '3.3': (fn) => [M({ r: 'alloc-sizeof', fn }, ['3.3.alloc-size'], 'M_SIZEOF_MALLOC'), S({ r: 'alloc-checked', fn }, ['3.5.null-guard']), S({ r: 'terminator', fn }, ['2.4.string-terminator'])],
  '3.4': (fn) => [M({ r: 'double-pointer', fn }, ['3.4.change-callers-pointer'], 'M_DOUBLE_PTR'), M({ r: 'signature', fn }, ['3.4.ptr-levels'], 'M_DOUBLE_PTR'), M({ r: 'alloc-sizeof', fn }, ['3.3.alloc-size'], 'M_SIZEOF_MALLOC'), M({ r: 'null-guard', fn }, ['3.5.null-guard'])],
  '3.5': (fn, c) => [M({ r: 'null-guard', fn }, ['3.5.null-guard']), ...(c.retPtr(fn) ? [M({ r: 'no-local-address', fn }, ['3.5.no-dangling'])] : []), M({ r: 'terminator', fn }, ['2.4.string-terminator'], 'M_BOUNDS'), S({ r: 'size-param', fn }, ['3.2.bounds']), S({ r: 'alloc-sizeof', fn }, ['3.3.alloc-size'])],
  '3.6': (fn) => [M({ r: 'alloc-sizeof', fn }, ['3.3.alloc-size'], 'M_SIZEOF_MALLOC'), M({ r: 'pointer-arith', fn }, ['3.2.ptr-arith'], 'M_PTR_ARITH'), S({ r: 'alloc-checked', fn }, ['3.5.null-guard']), S({ r: 'terminator', fn }, ['2.4.string-terminator'])],
  '3.7': (fn, c) => [M({ r: 'pointer-arith', fn }, ['3.2.ptr-arith'], 'M_PTR_ARITH'), M({ r: 'alloc-sizeof', fn }, ['3.3.alloc-size'], 'M_SIZEOF_MALLOC'), ...(c.retPtr(fn) ? [M({ r: 'no-local-address', fn }, ['3.5.no-dangling'])] : []), M({ r: 'writes-through', fn }, ['3.1.deref-write']), S({ r: 'size-param', fn }, ['3.2.bounds']), S({ r: 'null-guard', fn }, ['3.5.null-guard'])],
  '2.1': (fn, c) => [M({ r: 'signature', fn }, ['2.1.copy-semantics'], 'M_COPY'), ...quality(fn, c).filter((x) => x.rule.r === 'no-output')],
  '2.2': (fn) => [M({ r: 'writes-through', fn }, ['2.2.write-through-param'], 'M_DEREF_MISSING'), S({ r: 'signature', fn }, ['2.2.pass-address'])],
  '2.3': (fn, c) => [M({ r: 'const-readonly', fn }, ['2.3.const-readonly'], 'M_CONST_WRITE'), ...c.constPtrParams(fn).map((i) => S({ r: 'no-write-through', fn, param: i }, ['2.3.no-write-const']))],
  '2.4': (fn) => [M({ r: 'size-param', fn }, ['2.4.pass-size'], 'M_ARRAY_SIZE'), M({ r: 'writes-through', fn }, ['2.4.array-is-pointer']), M({ r: 'terminator', fn }, ['2.4.string-terminator']), S({ r: 'no-sizeof-param', fn }, ['2.4.pass-size'])],
  '2.5': (fn) => [M({ r: 'struct-pointer', fn }, ['2.5.struct-pointer'], 'M_STRUCT_COPY'), S({ r: 'signature', fn }, ['2.5.arrow-dot'])],
  '2.6': (fn) => [M({ r: 'callback', fn }, ['2.6.call-callback'], 'M_FNPTR')],
  '2.7': (fn) => [M({ r: 'signature', fn }, ['2.1.value-or-address']), S({ r: 'const-readonly', fn }, ['2.3.const-readonly']), S({ r: 'writes-through', fn }, ['2.2.write-through-param']), S({ r: 'struct-pointer', fn }, ['2.5.struct-pointer'])],
  '2.8': (fn) => [M({ r: 'signature', fn }, ['2.1.value-or-address']), M({ r: 'const-readonly', fn }, ['2.3.const-readonly'], 'M_CONST_WRITE'), S({ r: 'writes-through', fn }, ['2.2.write-through-param'])],
}

/** Rules that are mandatory whatever the wording (the objective's construct is the task itself). */
const ALWAYS_MANDATORY: Partial<Record<string, Rule['r'][]>> = {
  '1.1': ['prototype'], '1.6': ['recursive'], '2.2': ['writes-through'], '2.3': ['const-readonly'], '2.5': ['struct-pointer'],
  '2.6': ['callback'], '2.7': ['signature'], '3.1': ['writes-through'], '3.4': ['double-pointer'], '3.3': ['alloc-sizeof'],
  '2.4': ['size-param', 'writes-through'], '3.5': ['no-local-address'], '1.4': ['no-output'], '2.1': ['signature'], '1.2': ['uses-params'], '1.7': ['calls'],
}

/** Legacy pattern checks replaced by a structural rule (the pattern depended on a variable name or matched too much). */
// `null`: the pattern depended on the names of the given code and is dropped; the activity's structural rule (OVERRIDE) decides it.
const REPLACE: Record<string, Record<number, Rule | null>> = {
  '1.4-E3': { 0: null },
  '1.4-M3': { 0: null },
  '3.1-M3': { 0: null },
  '3.5-M2': { 0: { r: 'buffer-fits', fn: 'main' } },
  '2.2-E1': { 0: null, 1: { r: 'uses-result', caller: 'main', callee: 'update' } },
  '2.8-E1': { 0: null },
  '2.8-E2': { 0: { r: 'pass-value', caller: 'main', callee: 'square' } },
  '2.8-M2': { 0: null },
  '2.8-H1': { 0: null, 1: null },
  '1.1-E2': { 0: { r: 'prototype', fn: 'square' } },
  '1.1-M2': { 0: { r: 'prototype', fn: 'max2' }, 1: { r: 'prototype', fn: 'min2' } },
  '1.1-H1': { 0: { r: 'prototype', fn: 'toFahrenheit' }, 1: { r: 'prototype', fn: 'printTemp' } },
  '1.1-H2': { 0: { r: 'prototype', fn: 'fine' } },
  '1.1-H3': { 0: { r: 'prototype', fn: 'total' }, 1: { r: 'prototype', fn: 'discount' }, 2: { r: 'prototype', fn: 'subtotal' } },
  '1.3-E3': { 0: { r: 'calls', fn: 'perimeter', callee: 'add' } },
  '1.3-M1': { 0: { r: 'calls', fn: 'total3', callee: 'add' } },
  '1.3-H2': { 0: { r: 'calls', fn: 'countPrimes', callee: 'isPrime' } },
  '1.7-E2': { 0: { r: 'calls', fn: 'countEven', callee: 'isEven' } },
  '1.4-E2': { 0: { r: 'no-output', fn: 'doubleIt' } },
  '1.4-M1': { 0: { r: 'no-output', fn: 'maxOf' } },
  '1.4-H1': { 0: { r: 'no-output', fn: 'countVowels' } },
  '1.5-M1': { 0: { r: 'static-local', fn: 'nextTicket' }, 1: { r: 'no-globals', fn: 'nextTicket' } },
  '1.6-M1': { 0: { r: 'no-loop', fn: 'fib' } },
  '1.6-M2': { 0: { r: 'no-loop', fn: 'sumDigits' } },
  '1.6-H1': { 0: { r: 'no-loop', fn: 'gcd' } },
  '1.6-H2': { 0: { r: 'no-loop', fn: 'countIn' } },
  '3.1-E3': { 0: { r: 'writes-through', fn: 'reset' } },
  '3.2-E3': { 0: { r: 'pointer-arith', fn: 'sumPtr' } },
  '3.2-H3': { 0: { r: 'no-library', fn: 'myStrlen', names: ['strlen'] } },
  '3.3-M1': { 0: { r: 'alloc-sizeof', fn: 'range' } },
  '3.3-H1': { 0: { r: 'alloc-sizeof', fn: 'heapAverage' } },
  '3.4-E3': { 0: { r: 'double-pointer', fn: 'aim' } },
  '3.4-M2': { 0: { r: 'signature', fn: 'clear' } },
  '2.1-M1': { 0: { r: 'signature', fn: 'levelUp' } },
  '2.2-E2': { 0: { r: 'writes-through', fn: 'like' } },
  '2.3-E3': { 0: { r: 'const-readonly', fn: 'doubleSum' } },
  '2.3-M1': { 0: { r: 'const-readonly', fn: 'findIndex' } },
  '2.3-M3': { 0: { r: 'const-readonly', fn: 'avgConst' } },
  '2.3-H1': { 0: { r: 'const-readonly', fn: 'maxConst' } },
  '2.3-H2': { 0: { r: 'const-readonly', fn: 'countWords' } },
  '2.3-H4': { 0: { r: 'const-readonly', fn: 'upperInto' } },
  '2.4-M2': { 0: { r: 'no-sizeof-param', fn: 'average' } },
  '2.7-E1': { 0: { r: 'signature', fn: 'largest' } },
  '2.7-E3': { 0: { r: 'const-readonly', fn: 'total' } },
  '2.8-H5': { 0: { r: 'const-readonly', fn: 'countA' } },
}

/** Per-activity review decisions on top of the templates. */
const OVERRIDE: Record<string, { add?: Candidate[]; drop?: string[]; level?: Record<string, Level> }> = {
  // 1.1-M3: the fault is the call; the given prototype and definition stay as they are
  '1.1-M3': { drop: ['prototype:area', 'signature:area'] },
  // 1.3-M3: the call order is the skill (legacy pattern on the given names); the given functions are not the student's
  '1.3-M3': { drop: ['*'] },
  // 1.4-E3 / 1.4-M3: main must store the returned value (legacy patterns on the given variable names, plus the rule)
  '1.4-E3': { drop: ['*'], add: [M({ r: 'uses-result', caller: 'main', callee: 'readSensor' }, ['1.4.store-return'], 'M_RET_IGNORED')] },
  '1.4-M3': { drop: ['*'], add: [M({ r: 'uses-result', caller: 'main', callee: 'applyFee' }, ['1.4.store-return'], 'M_RET_IGNORED')] },
  '1.4-H3': { level: { 'calls:printStock>stockValue': 'mandatory' } },
  // 1.5-E3: the bonus must arrive as a parameter, not be read from another function's variable
  '1.5-E3': { drop: ['*'], add: [M({ r: 'uses-params', fn: 'addBonus' }, ['1.5.local-scope'], 'M_SCOPE'), S({ r: 'no-globals', fn: 'addBonus' }, ['1.5.local-scope'])] },
  // 1.5-M2: the defect is an inner declaration that hides the running total
  '1.5-M2': { add: [M({ r: 'no-shadow', fn: 'cartTotal' }, ['1.5.local-scope'], 'M_SCOPE'), S({ r: 'uses-params', fn: 'cartTotal' }, ['1.2.use-params'])] },
  // 1.5-M3: the shared value is the global the task gives
  '1.5-M3': { level: { 'uses-global:addSale': 'mandatory', 'uses-global:resetTotal': 'mandatory' } },
  '1.5-H3': { level: { 'static-local:deposit': 'supplementary' } },
  // 1.6-E3 / 1.6-M3: fixing the base case; recursion is already given
  '1.6-E3': { level: { 'no-loop:sumTo': 'supplementary' } },
  '1.6-M3': { level: { 'no-loop:steps': 'supplementary' } },
  '1.6-H3': { level: { 'no-loop:isPal': 'supplementary' } },
  // 1.8 (debugging): each fix task's defect, stated as the property the repaired function has
  // 1.8-E2: a return before the work ends the function there (1.3.call-order: a called function runs to its return)
  '1.8-E2': { add: [M({ r: 'no-dead-code', fn: 'sum3' }, ['1.3.call-order'])] },
  // 1.8-E3 (content 2026.12.3): the inner declaration of total hides the result variable
  '1.8-E3': { add: [M({ r: 'no-shadow', fn: 'pay' }, ['1.5.local-scope'], 'M_SCOPE')] },
  '1.8-M1': { add: [M({ r: 'loop-progress', fn: 'stepsDown' }, ['1.2.loop-progress'], 'M_INFINITE_LOOP')] },
  '1.8-M3': { level: { 'static-local:allow': 'mandatory' } },
  // 1.8-H1: no sub-skill SO 1.8 may use describes a discarded computation (1.4 is not among its related objectives): untagged
  '1.8-H1': { add: [M({ r: 'no-useless-expr', fn: 'curve' }, [], 'M_RET_IGNORED')], level: { 'calls:finalGrade>curve': 'mandatory' } },
  // 1.4-E2 (content 2026.12.3): the starter is a void function whose result the tests use; the repaired function returns int
  '1.4-E2': { add: [M({ r: 'signature', fn: 'doubleIt' }, ['1.4.void-result'], 'M_RET_VOID')] },
  // 1.4-E5 (released in place of 1.4-E3): the display function returns nothing; the tests call it as a statement, so only the
  // signature shows whether the student kept it void (a value-returning version passes every test)
  '1.4-E5': { add: [D({ r: 'signature', fn: 'showScore' }, ['1.4.void-result'], 'M_RET_VOID', 'the task states the function returns nothing and the tests pass either way: a non-void return type is the void/value decision of 1.4.void-result itself'), S({ r: 'uses-params', fn: 'showScore' }, ['1.2.use-params'])] },
  '1.8-H3': { drop: ['calls:totalWithFee>fee'], add: [M({ r: 'no-shadow', fn: 'totalWithFee' }, ['1.5.local-scope'], 'M_SCOPE'), M({ r: 'uses-result', caller: 'totalWithFee', callee: 'fee' }, ['1.4.store-return'], 'M_RET_IGNORED')] },
  '1.8-H5': { level: { 'calls:transfer>fee': 'mandatory' } },
  // 3.1-M2: the fix writes *p (deref); 3.1-H1 returns an address and writes nothing
  '3.1-H1': { add: [M({ r: 'signature', fn: 'larger' }, ['3.1.value-vs-address'])] },
  '3.2-M3': { level: { 'pointer-arith:sumAll': 'mandatory' } },
  // 3.3-M2 / 3.6-M3: a char copy is sized by its length + 1 (sizeof(char) is 1, so no sizeof is needed): the heap block and the terminator are the skill
  '3.3-M2': { add: [M({ r: 'allocates', fn: 'dupStr' }, ['3.3.alloc-size']), M({ r: 'terminator', fn: 'dupStr' }, ['2.4.string-terminator'], 'M_STRING_TERM')] },
  '3.6-M3': { add: [M({ r: 'allocates', fn: 'fullName' }, ['3.3.alloc-size']), M({ r: 'terminator', fn: 'fullName' }, ['2.4.string-terminator'], 'M_STRING_TERM')] },
  '3.1-M3': { drop: ['*'], add: [M({ r: 'pointer-init', fn: 'main' }, ['3.1.init-pointer'], 'M_UNINIT_PTR')] },
  // 3.3-E3: the program must free its block (legacy runtime leak check); no allocation is written by the student
  '3.3-E3': { drop: ['*'], add: [M({ r: 'free-all', fn: 'main' }, ['3.3.free-once'], 'M_LEAK')] },
  '3.3-H5': { add: [M({ r: 'free-all', fn: 'countUnique' }, ['3.3.free-once'], 'M_LEAK')] },
  '3.3-H1': { add: [M({ r: 'free-all', fn: 'heapAverage' }, ['3.3.free-once'], 'M_LEAK')] },
  '3.5-M2': { drop: ['*'] },
  '3.5-M3': { add: [M({ r: 'free-all', fn: 'sumSquares' }, ['3.3.free-once'], 'M_LEAK')] },
  '3.5-H1': { add: [M({ r: 'free-all', fn: 'bestScore' }, ['3.3.free-once'], 'M_LEAK')] },
  '3.6-E1': { add: [M({ r: 'free-all', fn: 'sumCopy' }, ['3.3.free-once'], 'M_LEAK')] },
  '3.6-H3': { add: [M({ r: 'free-all', fn: 'matrixSum' }, ['3.3.free-once'], 'M_LEAK')] },
  '3.6-H4': { add: [M({ r: 'free-all', fn: 'wordsInCopy' }, ['3.3.free-once'], 'M_LEAK')] },
  // 2.1-M1: main must use the returned level (pass-by-value kept)
  '2.1-M1': { add: [M({ r: 'uses-result', caller: 'main', callee: 'levelUp' }, ['2.1.return-new-value'], 'M_RET_IGNORED')] },
  // given-name call repairs keep their legacy patterns; the rules add the name-free part of the skill
  '2.2-E1': { drop: ['*'], add: [M({ r: 'pass-address', caller: 'main', callee: 'update' }, ['2.2.pass-address'], 'M_ADDR_MISSING')] },
  '2.2-M3': { drop: ['*'], add: [M({ r: 'pass-address', caller: 'main', callee: 'warmUp' }, ['2.2.pass-address'], 'M_ADDR_MISSING')] },
  '2.3-M2': { drop: ['*'], add: [M({ r: 'writes-through', fn: 'scaleAll' }, ['2.3.const-readonly']), M({ r: 'signature', fn: 'scaleAll' }, ['2.3.const-readonly'])] },
  '2.6-E3': { drop: ['*'], add: [M({ r: 'pass-function', caller: 'main', callee: 'calc' }, ['2.6.pass-function'], 'M_FNPTR')] },
  '2.6-M3': { drop: ['*'], add: [M({ r: 'pass-function', caller: 'main', callee: 'apply' }, ['2.6.pass-function'], 'M_FNPTR')] },
  // 2.5-E3 / 2.5-M2 / 2.5-H2: structs passed and returned by value on purpose; the by-value signature is the skill
  '2.5-E3': { level: { 'signature:area': 'mandatory' } },
  '2.5-M2': { level: { 'signature:midpoint': 'mandatory' } },
  '2.5-H2': { level: { 'signature:cheaper': 'mandatory' } },
  '2.8-H2': { level: { 'signature:adjust': 'mandatory', 'writes-through:adjust': 'mandatory' } },
  '2.7-E2': { level: { 'writes-through:addOne': 'mandatory' } },
  '2.7-M2': { level: { 'struct-pointer:updateBest': 'mandatory' } },
  '2.7-E3': { level: { 'const-readonly:total': 'mandatory' } },
  '2.8-E1': { drop: ['*'], add: [M({ r: 'pass-address', caller: 'main', callee: 'triple' }, ['2.2.pass-address'], 'M_ADDR_MISSING')] },
  '2.8-E2': { drop: ['*'] },
  '2.8-M2': { drop: ['*'], add: [M({ r: 'pass-address', caller: 'main', callee: 'addPoints' }, ['2.2.pass-address'], 'M_ADDR_MISSING')] },
  '2.8-H1': { drop: ['*'], add: [M({ r: 'pass-address', caller: 'main', callee: 'record' }, ['2.2.pass-address'], 'M_ADDR_MISSING'), M({ r: 'uses-result', caller: 'main', callee: 'record' }, ['1.4.store-return'], 'M_RET_IGNORED')] },
  '2.8-H5': { add: [M({ r: 'writes-through', fn: 'shout' }, ['2.2.write-through-param'])] },
}

/** Build activities: the parts of the construction (token ranges of the answer), described without the answer. */
const BUILD_PARTS: Record<string, { tokens: [number, number]; msg: string; skills: SubSkillId[] }[]> = {
  '1.1-E3': [
    { tokens: [0, 0], msg: 'The return type matches “returns nothing”.', skills: ['1.1.declaration-parts'] },
    { tokens: [2, 4], msg: 'The parameter list declares the parameter with its type.', skills: ['1.1.declaration-parts'] },
    { tokens: [5, 5], msg: 'It ends the way a prototype ends (a declaration, not a definition).', skills: ['1.1.prototype'] },
  ],
  '3.3-E2': [
    { tokens: [1, 1], msg: 'It uses the allocation function that returns a heap block.', skills: ['3.3.alloc-size'] },
    { tokens: [2, 6], msg: 'The size requested is the number of elements times the size of one element.', skills: ['3.3.alloc-size'] },
    { tokens: [0, 0], msg: 'The block is handed back to the caller.', skills: ['3.3.alloc-size'] },
  ],
  '2.6-E2': [
    { tokens: [0, 0], msg: 'The return type matches the description.', skills: ['2.6.call-callback'] },
    { tokens: [3, 3], msg: 'The function parameter is declared as a pointer to a function (int → int).', skills: ['2.6.call-callback'] },
    { tokens: [5, 5], msg: 'The value parameter is declared with its type.', skills: ['2.6.call-callback'] },
  ],
}

/** Released activities without any rubric criterion, and why (reported in the coverage report; CAR leaves them out). */
export const WITHOUT_CRITERIA: Record<string, string> = {
  // none in release initial-207-hard-selected-1-substituted-1. Earlier: 3.7-E1 (now unpublished, replaced by 3.7-E4):
  // 'nextIndex(i, n) is index arithmetic on two ints: no pointer, address, heap block or memory model appears in the task or in any correct solution, so no criterion aligned with objective 3.7 (memory-model reasoning) can be stated. A content gap: the activity does not exercise its objective.',
}

export type RubricNote = { activity: string; dropped: { rule: string; why: string }[] }
/** Template rules not kept for an activity, with the reason (for the coverage report). */
export const RUBRIC_NOTES: RubricNote[] = []

/** Review key of a rule: `rule:function`, `calls:fn>callee`, `rule:caller>callee`, `no-write-through:fn#param`. */
export const ruleKey = (r: Rule) => {
  if (r.r === 'calls') return `calls:${r.fn}>${r.callee}`
  if ('caller' in r) return `${r.r}:${r.caller}>${r.callee}`
  if (r.r === 'no-write-through') return `${r.r}:${r.fn}#${r.param}`
  return `${r.r}:${r.fn}`
}
const keyLoose = ruleKey

function studentFunctions(a: Activity): { student: string[]; given: string[] } {
  const ch = chunks(a.ref).filter((c) => c.kind === 'fn')
  const given = ch.filter((c) => c.given).map((c) => c.name!)
  const student = ch.filter((c) => !c.given && c.name !== 'main').map((c) => c.name!)
  return { student, given }
}

function codeCriteria(a: Activity): Check[] {
  const ref = analyse(a.ref)
  if (!ref) throw new Error(`rubric: the reference of ${a.id} does not parse`)
  const { student, given } = studentFunctions(a)
  const fd = (n: string) => ref.prog.funcs.get(n)
  const callees = (fn: string) => {
    const f = fd(fn)
    if (!f?.body) return []
    const names = new Set<string>()
    const scan = (x: unknown): void => { if (x && typeof x === 'object') { const o = x as Record<string, unknown>; if (o.k === 'call' && (o.f as { k: string; name?: string })?.k === 'id') names.add((o.f as { name: string }).name); Object.values(o).forEach(scan) } }
    scan(f.body)
    return [...names].filter((n) => n !== fn && (given.includes(n) || student.includes(n)))
  }
  const hasIf = (fn: string) => { let x = false; const scan = (o: unknown): void => { if (o && typeof o === 'object') { if ((o as { k?: string }).k === 'if' || (o as { k?: string }).k === 'tern') x = true; Object.values(o).forEach(scan) } }; scan(fd(fn)?.body); return x }
  const ctx: Ctx = { a, given, studentFns: student, callees, hasIf, nonVoid: (fn) => fd(fn)?.ret.k !== 'void', retPtr: (fn) => fd(fn)?.ret.k === 'ptr', params: (fn) => fd(fn)?.params.length ?? 0,
    constPtrParams: (fn) => (fd(fn)?.params ?? []).map((p, i) => (p.t.k === 'ptr' && p.t.to.c ? i : -1)).filter((i) => i >= 0) }
  const tmpl = OBJECTIVE_RULES[a.so]
  const ov = OVERRIDE[a.id] ?? {}
  const dropAll = ov.drop?.includes('*')
  const notes: RubricNote['dropped'] = []
  const candidates: Candidate[] = dropAll ? [] : student.flatMap((fn) => tmpl?.(fn, ctx) ?? [])
  const kept: (Candidate & { src: Candidate })[] = []
  // a reviewed addition replaces the template's candidate with the same key (its level wins)
  for (const c0 of [...(ov.add ?? []), ...candidates]) {
    const k = keyLoose(c0.rule)
    if (ov.drop?.includes(k)) { notes.push({ rule: k, why: 'review: not part of this activity’s skill' }); continue }
    if (kept.some((x) => keyLoose(x.rule) === k)) continue
    // a rule the reference does not satisfy does not apply to this activity (the construct is not in the intended solution)
    if (!decide(c0.rule, { ...ref, ref: ref.prog })) { notes.push({ rule: k, why: 'the reference solution does not use this construct' }); continue }
    let level = ov.level?.[k] ?? c0.level
    if (!ov.level?.[k] && level === 'mandatory' && !(ov.add ?? []).includes(c0)) {
      const stated = STATED[c0.rule.r]
      const always = ALWAYS_MANDATORY[a.so]?.includes(c0.rule.r)
      if (!always && stated && !stated.test(`${a.title} ${a.task}`)) level = 'supplementary'
    }
    kept.push({ ...c0, level, src: c0 })
  }
  // legacy checks: keep, or replace by their structural rule
  const legacy = a.checks.flatMap((c, i): Check[] => {
    const r = REPLACE[a.id]?.[i]
    if (r === null) { notes.push({ rule: `pattern ${i + 1}`, why: 'pattern on the names of the given code; replaced by a name-free structural rule' }); return [] }
    return [r ? { ...c, re: '', rule: r, msg: describe(r), level: 'mandatory' } : { ...c, level: 'mandatory' }]
  })
  const legacyKeys = new Set(legacy.filter((c) => c.rule).map((c) => keyLoose(c.rule!)))
  // a rule added in place of a dropped name-dependent pattern takes over its diagnostic role; other added rules are not diagnostic
  const replacesPattern = Object.values(REPLACE[a.id] ?? {}).some((r) => r === null)
  const added = kept.filter((c) => !legacyKeys.has(keyLoose(c.rule))).map((c): Check => ({ re: '', must: true, msg: describe(c.rule), mis: c.mis, skills: c.skills, rule: c.rule, level: c.level, ...((replacesPattern && (ov.add ?? []).includes(c.src) && c.level === 'mandatory') || (c.src.diagnostic && c.level === 'mandatory') ? {} : { diagnostic: false as const }) }))
  RUBRIC_NOTES.push({ activity: a.id, dropped: notes })
  return [...legacy, ...added]
}

/** Each output line of a trace program (computed by running the reference, as the grader does). */
function traceCriteria(a: Activity): Check[] {
  const r = runC(a.ref, { record: false })
  // a trace program may stop with a runtime error on purpose ("where does it crash?"): its output up to there counts
  if (r.compileErrors.length) throw new Error(`rubric: the trace program of ${a.id} does not compile`)
  const lines = r.output.replace(/\n$/, '').split('\n')
  return lines.map((_, i): Check => ({ re: '', must: true, msg: `Output line ${i + 1} is predicted correctly.`, skills: a.skillsUsed, response: { line: i }, level: 'mandatory', diagnostic: false }))
}

export function applyRubric(list: Activity[]): Activity[] {
  for (const a of list) {
    if (!isReleased(a) || a.challenge) continue
    if (a.kind === 'code' || a.kind === 'fix') a.checks = codeCriteria(a)
    else if (a.kind === 'trace') a.checks = traceCriteria(a)
    else if (a.kind === 'memory') a.checks = (a.memory?.cells ?? []).map((c): Check => ({ re: '', must: true, msg: `The final value of ${c.name} (${c.owner}) is predicted correctly.`, skills: a.skillsUsed, response: { cell: c.name }, level: 'mandatory', diagnostic: false }))
    else if (a.kind === 'build') a.checks = (BUILD_PARTS[a.id] ?? []).map((p): Check => ({ re: '', must: true, msg: p.msg, skills: p.skills, response: { tokens: p.tokens }, level: 'mandatory', diagnostic: false }))
    // a criterion's sub-skills are those its objective may use (a quality criterion borrowed from another objective keeps none)
    const allowed = allowedFor(a)
    a.checks = a.checks.map((c, i) => ({ ...c, skills: (c.skills ?? []).filter((s) => allowed.has(s)), id: `${a.id}-C${i + 1}` }))
  }
  return list
}
