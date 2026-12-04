// Phase 5 sub-skill alignment review (reinforcement pools; SRS FR-ADP reinforcement, D6 transfer eligibility).
//
// The rule-based tagger (tagging.ts) left 11 sub-skills with fewer than four released practice activities, and the engine
// filled those pools with unrelated activities of the sub-skill's objective (the former top-up in adaptive/content.ts,
// now removed). Instead, the tags below were added where an activity's intended solution exercises the sub-skill (the
// evidence is stated per entry and was checked on the reference solution with the structural rules of
// engine/grading/criteria.ts), and removed where a broad rule tagged an activity whose task does not involve the sub-skill.
// A sub-skill whose pool stays small is a content gap (docs/research/SUBSKILL_ALIGNMENT.md); no activity was added to the
// release. Every tag must be one the activity's objective may use (allowedFor); the content validator checks it.
// Researcher or instructor review of these decisions is pending.
import type { SubSkillId } from '../services/api/types'
import type { Activity } from './dsl'

export type TagDecision = { add?: SubSkillId[]; remove?: SubSkillId[]; why: string }

export const TAG_DECISIONS: Record<string, TagDecision> = {
  // 1.1.signature-match (calls a function with the arguments its declaration lists)
  '1.7-E2': { add: ['1.1.signature-match'], why: 'countEven calls the student-declared isEven(int) with one argument per parameter.' },
  '1.7-M1': { add: ['1.1.signature-match', '1.4.all-paths-return', '1.4.void-result'], why: 'report calls average(a, n) and letter(avg) as declared; letter returns on every branch of an if chain; report is a void function that prints the summary and gives no value back (the tests call it as a statement).' },
  '1.7-M3': { add: ['1.1.signature-match', '1.4.all-paths-return'], why: 'bill calls energyCost(kwh) and tax(amount) as declared; energyCost returns on both branches.' },
  '1.7-H5': { add: ['1.1.signature-match', '1.4.all-paths-return'], why: 'totalReorder calls needsReorder(stock, minStock) and reorderQty(stock, target) with two arguments each; reorderQty returns on both branches.' },
  // 1.1.declaration-parts (tells a prototype, a definition and a call apart)
  '1.1-H2': { add: ['1.1.declaration-parts'], why: 'The task asks to declare (prototype above main) and define (body below main) the same function.' },
  // 1.2.numeric-types (keeps the precision the result needs)
  '2.7-M1': { add: ['1.2.numeric-types'], why: 'stats returns the average as a double: the integer sum must be converted before the division.' },
  // 1.2.loop-progress (makes loops move toward their exit condition): loops that end only when the student's own index or
  // pointer reaches the end of the data
  '1.4-H1': { add: ['1.2.loop-progress'], why: 'countVowels walks the string until the terminator; the index must advance for the loop to end.' },
  '1.7-M2': { add: ['1.2.loop-progress'], why: 'hasDigit and hasUpper walk the string until the terminator.' },
  '2.7-M3': { add: ['1.2.loop-progress'], why: 'lowerInPlace walks the char array until the terminator.' },
  '3.6-M2': { add: ['1.2.loop-progress'], why: 'reversedCopy moves one pointer forward to r + n and another backward; both must move for the loop to end.' },
  // 1.4.all-paths-return (returns a value on every path)
  '2.1-M2': { add: ['1.4.all-paths-return'], why: 'clamp returns lo, hi or v on three paths.' },
  '3.7-H3': { add: ['1.4.all-paths-return'], why: 'twoSum returns 1 inside the loop and 0 after it; the path that finds no pair must also return.' },
  // 3.1.value-vs-address (tells a value (x, *p) from an address (&x, p))
  '3.1-M2': { add: ['3.1.value-vs-address'], why: 'The defect in setMax is an assignment to the pointer (an address) where the value it points to (*p) must change.' },
  '2.8-E1': { add: ['3.1.value-vs-address'], why: 'The repair passes the address &n where the function expects an address (the mirror of 2.8-E2).' },
  // broad rule tags removed: "1.5.local-scope" is given to every SO 1.8 activity, but these defects are not about scope
  '1.8-M1': { remove: ['1.5.local-scope'], why: 'The defect is a loop that never moves toward its exit (1.2.loop-progress, already tagged), not scope.' },
  '1.8-H5': { remove: ['1.5.local-scope'], add: ['1.3.call-order'], why: 'The defect is the order of the fee and balance steps: 1.3.call-order, not scope.' },
  // Phase 5 completion review (content 2026.12.3)
  '1.8-E2': { remove: ['1.5.local-scope'], add: ['1.3.call-order', '1.2.use-params'], why: 'The seeded return ends sum3 before b and c are added: the fix rests on a called function running only until its return (1.3.call-order), and the repaired result uses every parameter (1.2.use-params). No variable is out of scope.' },
  '1.8-H1': { remove: ['1.5.local-scope'], add: ['1.3.reuse-helpers'], why: 'finalGrade must take its score from the helper curve (1.3.reuse-helpers, a mandatory criterion); the defects are a discarded computation and a boundary, not scope. The discarded computation has no sub-skill SO 1.8 may use (1.4 is not among its related objectives), so that criterion is untagged. Verification task (Hard Task 3): in no pool.' },
  '1.1-M1': { add: ['1.1.declaration-parts'], why: 'The defect is a prototype without its semicolon, which the compiler reads as the start of a definition: the fix is telling a declaration (ends with ;, no body) from a definition (body in { }).' },
  '1.4-E2': { add: ['1.4.void-result'], why: 'Content 2026.12.3: the starter is a void function whose result the tests use in arithmetic; the fix is recognising that a void function gives nothing back and making it return the value.' },
  '3.7-M3': { add: ['1.2.loop-progress', '3.5.null-guard'], why: 'longestWord advances a char pointer until *p is the terminator; since content 2026.12.3 it must also return 0 for a NULL sentence before dereferencing (3.5.null-guard, applied in a new task: SO 3.7 builds on 3.5).' },
}

/** Applies the decisions to the activity's tags (activity level and every test). */
export function applyAlignment(list: Activity[]): void {
  for (const a of list) {
    const d = TAG_DECISIONS[a.id]
    if (!d) continue
    const drop = new Set(d.remove ?? [])
    const skills = [...a.skillsUsed.filter((s) => !drop.has(s)), ...(d.add ?? []).filter((s) => !a.skillsUsed.includes(s))]
    a.skillsUsed = skills
    a.tests = a.tests.map((t) => {
      const kept = t.skills.filter((s) => !drop.has(s))
      return { ...t, skills: kept.length ? kept : skills }
    })
    a.checks = a.checks.map((c) => {
      if (!c.skills?.some((s) => drop.has(s))) return c
      const kept = c.skills.filter((s) => !drop.has(s))
      return { ...c, skills: kept.length ? kept : skills.slice(0, 1) }
    })
  }
}
