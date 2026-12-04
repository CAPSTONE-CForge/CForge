// The published activity release (SRS FR-ACT-06; proposal "The practical activity bank is released in two stages").
// The initial release publishes 3 Easy, 3 Medium and 3 Hard activities per objective, 207 in all (decision D4: 3 Easy,
// 3 Medium, 1 Hard practice, 2 Hard reserved for Independent Competency Verification). Easy and Medium are activities
// 1–3 of their level. The three Hard activities are selected from the five authored ones (HARD_SELECTION below). The
// rest of the bank stays authored and validated but is never published, served, recommended, graded or counted.
// Changing the release is a new RELEASE_ID (adaptive/versions.ts).
import type { ObjectiveId } from '../services/api/types'

export const RELEASE = { id: 'initial-207', perLevel: 3 } as const

/**
 * Hard Task 1 = ordinary Hard practice; Hard Tasks 2 and 3 = the two Independent Competency Verification activities,
 * in the order they are offered. Selection rules, applied to the five authored Hard activities of each objective:
 * - verification tasks are code or fix tasks with at least three tests, two or more of them hidden, so the result
 *   cannot be reached from visible output alone;
 * - they enforce the objective's own skill through their tests or concept checks (for example the prototype checks of
 *   SO 1.1, the recursion checks of SO 1.6, the leak checks of SO 3.3, the const checks of SO 2.3);
 * - they are the most demanding of the aligned tasks (code to write, functions involved, conditions and edge cases),
 *   Hard Task 3 being the more demanding of the two;
 * - each uses a different technique or situation from the practice task and from the other verification task;
 * - authored order breaks ties; the practice task is an aligned task of moderate complexity.
 */
export const HARD_SELECTION: Record<ObjectiveId, { practice: string; verification: [string, string] }> = {
  // Module 1: Functions
  '1.1': { practice: '1.1-H2', verification: ['1.1-H1', '1.1-H3'] }, // one prototype | double + void prototypes | three chained prototypes
  '1.2': { practice: '1.2-H1', verification: ['1.2-H5', '1.2-H3'] }, // grade branches | tiered cost from the parameter | Euclid loop
  '1.3': { practice: '1.3-H1', verification: ['1.3-H3', '1.3-H2'] }, // call pipeline | dispatcher choosing the call | loop calling a helper
  '1.4': { practice: '1.4-H1', verification: ['1.4-H5', '1.4-H3'] }, // return a count | a return on every path | void function using a returning one
  '1.5': { practice: '1.5-H3', verification: ['1.5-H5', '1.5-H1'] }, // static balance | global vs static local | two static accumulators
  '1.6': { practice: '1.6-H3', verification: ['1.6-H2', '1.6-H1'] }, // two-index palindrome | recursion over an array | recursive gcd (recursion checked)
  '1.7': { practice: '1.7-H2', verification: ['1.7-H5', '1.7-H3'] }, // change maker | reorder over an array | three-function text analyzer
  '1.8': { practice: '1.8-H5', verification: ['1.8-H3', '1.8-H1'] }, // call order | scope and return | two-function grade pipeline
  // Module 2: Pointers
  '3.1': { practice: '3.1-H4', verification: ['3.1-H1', '3.1-H2'] }, // write through a char pointer | return the address of the larger | three guarded writes
  '3.2': { practice: '3.2-H3', verification: ['3.2-H5', '3.2-H1'] }, // pointer difference on a string | neighbours within bounds | two pointers reversing
  '3.3': { practice: '3.3-H2', verification: ['3.3-H1', '3.3-H5'] }, // heap result for the caller | heap copy freed (leak checked) | scratch buffer freed (leak checked)
  '3.4': { practice: '3.4-H3', verification: ['3.4-H4', '3.4-H1'] }, // retarget the caller's pointer | move the caller's char pointer | allocate through int **
  '3.5': { practice: '3.5-H5', verification: ['3.5-H2', '3.5-H1'] }, // NULL guard | bounded copy, always terminated | three faults (leak checked)
  '3.6': { practice: '3.6-H3', verification: ['3.6-H1', '3.6-H4'] }, // matrix in one block | merge into a new heap array | heap copy walked by pointer (leak checked)
  '3.7': { practice: '3.7-H3', verification: ['3.7-H4', '3.7-H1'] }, // index out-parameters | heap string building | stack through pointers
  // Module 3: Parameter Passing
  '2.1': { practice: '2.1-H1', verification: ['2.1-H2', '2.1-H4'] }, // loop on a copy | negative edge cases | nested loops on the copy
  '2.2': { practice: '2.2-H1', verification: ['2.2-H5', '2.2-H2'] }, // two out-parameters | pointer and result together | three values sorted in place
  '2.3': { practice: '2.3-H1', verification: ['2.3-H4', '2.3-H2'] }, // const array | const source, writable destination | const string scanned for words
  '2.4': { practice: '2.4-H2', verification: ['2.4-H1', '2.4-H5'] }, // remove in place, new count | string reversed to its terminator | most frequent value
  '2.5': { practice: '2.5-H2', verification: ['2.5-H3', '2.5-H5'] }, // struct by value | two struct pointers | struct changed through a pointer (gcd)
  '2.6': { practice: '2.6-H1', verification: ['2.6-H5', '2.6-H2'] }, // predicate over an array | char rule over a string | comparator-driven sort
  '2.7': { practice: '2.7-H2', verification: ['2.7-H1', '2.7-H3'] }, // string and out-parameters | struct pointer and array | pointer to the best struct
  '2.8': { practice: '2.8-H1', verification: ['2.8-H2', '2.8-H5'] }, // three call mismatches | pointer parameter repaired | const contract repaired
}

/**
 * Easy/Medium substitutions of the Phase 5 completion review (release `initial-207-hard-selected-1-substituted-1`): the
 * released activity is replaced by an authored, validated activity of the same objective and level. Same counts (3 Easy,
 * 3 Medium per objective; 207 in all). Each replacement measures the objective where the replaced one could not:
 * - 3.7-E1 → 3.7-E4: nextIndex was integer arithmetic with no pointer or memory model (no rubric criterion aligned with
 *   SO 3.7 possible); middle returns an address inside the caller's array that stays valid after the return.
 * - 1.4-E3 → 1.4-E5: storing a returned value is practised again by 1.4-M3; a void function that only prints
 *   (1.4.void-result) had no released practice in SO 1.4.
 * - 2.4-E3 → 2.4-E5: zeroAll repeated 2.4-M1 (an array with its size); SO 2.4 (arrays and null-terminated strings) had a
 *   single released practice activity on the terminator; strLen walks a string to its \0.
 * The replaced activities stay authored, unpublished, and keep their identity (old attempts are of the earlier release).
 */
export const SUBSTITUTED: Readonly<Record<string, string>> = { '3.7-E1': '3.7-E4', '1.4-E3': '1.4-E5', '2.4-E3': '2.4-E5' }
const SUBSTITUTE_IN = new Set(Object.values(SUBSTITUTED))

const HARD_POSITION = new Map(Object.values(HARD_SELECTION).flatMap((s) => [s.practice, ...s.verification].map((id, i) => [id, i] as const)))

/** Published in this release: Easy or Medium activity 1 to `perLevel` (with the substitutions above), a selected Hard
 *  activity, or an integrated challenge (challenges are a separate set, Table 18). */
export const isReleased = (a: { id: string; n: number; diff?: string; challenge?: unknown }) =>
  !!a.challenge || (a.diff === 'hard' ? HARD_POSITION.has(a.id) : SUBSTITUTE_IN.has(a.id) || (a.n <= RELEASE.perLevel && !(a.id in SUBSTITUTED)))

/** Hard Task 1, 2 or 3 (0, 1, 2) of a selected Hard activity. */
export const hardPosition = (id: string) => HARD_POSITION.get(id)

/** The release in its presentation order: as authored, except that each objective's Hard activities follow
 *  Hard Task 1, 2, 3 (so the first verification activity is offered first). */
export function inReleaseOrder<T extends { id: string; diff?: string; so?: string }>(list: T[]): T[] {
  const index = new Map(list.map((a, i) => [a.id, i]))
  const key = (a: T) => (a.diff === 'hard' && hardPosition(a.id) !== undefined ? 1000 * firstHard(a) + hardPosition(a.id)! : 1000 * index.get(a.id)!)
  const firstHard = (a: T) => Math.min(...list.filter((x) => x.so === a.so && x.diff === 'hard').map((x) => index.get(x.id)!))
  return [...list].sort((x, y) => key(x) - key(y))
}
