// Builds the public content DTOs from the internal content (which includes reference solutions).
// Used by MockContentService and by scripts/export-content.ts. The output never contains reference
// solutions, hidden test code, item answers or concept-check patterns.
import { CHALLENGE_CATEGORIES, CHALLENGES } from './challenges'
import type { ActivityDTO, ActivitySummaryDTO, CatalogDTO, ItemDTO, ModuleDTO, ObjectiveDTO, SubSkillDTO } from '../services/api/types'
import { basisOf, isDiagnostic, isMandatory, type Activity } from './dsl'
import { ACTIVITIES } from './bank'
import { GATES, MODULES, OBJ, OBJECTIVES, SEQUENCE } from './objectives'
import { RESERVED_IDS } from './verificationPool'
import { isReleased, inReleaseOrder } from './release'
import { MODEL_VERSION } from '../adaptive/versions'
import { SUBSKILL, SUBSKILLS, SUBSKILLS_BY_OBJECTIVE } from './subskills'
import { ERROR_PATTERNS } from './misconceptions'
import { ITEMS, type Item } from './items'
import { expectedOutput } from '../engine/grading/evaluate'

import { CONTENT_VERSION } from './version'
export { CONTENT_VERSION }

export function shuffleSeeded<T>(a: T[], seed: string): T[] {
  const r = [...a]
  let x = [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  for (let i = r.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) >>> 0
    const j = x % (i + 1)
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

export function activitySummary(a: Activity): ActivitySummaryDTO {
  return {
    id: a.id,
    objective: a.so,
    difficulty: a.diff,
    kind: a.kind,
    mode: a.mode,
    number: a.n,
    title: a.title,
    scenario: a.scenario,
    skillsUsed: a.skillsUsed,
    testSkills: a.kind === 'code' || a.kind === 'fix' ? a.tests.map((t) => t.skills) : [a.skillsUsed],
    // one entry per criterion (the count of applicable criteria); only the diagnostic ones tag sub-skill evidence
    checkSkills: a.checks.map((c) => (isMandatory(c) ? c.skills ?? [] : [])),
    ...(a.challenge ? { challenge: { category: a.challenge.category, transfer: a.challenge.transfer, requires: a.challenge.requires, recommended: a.challenge.recommended } } : {}),
    ...(RESERVED_IDS.has(a.id) ? { reserved: true } : {}),
  }
}

/** A reserved verification activity in the public catalogue: what the engine needs (ids, level, kind, sub-skill tags),
 *  without its title or scenario, which are shown only once it is offered (FR-IV-02, D4). */
function catalogEntry(a: Activity): ActivitySummaryDTO {
  const s = activitySummary(a)
  return s.reserved ? { ...s, title: `Verification activity (${OBJ[a.so].title})`, scenario: '' } : s
}

function criteria(a: Activity): string[] {
  if (a.kind === 'trace') return ['Every predicted line matches what the program prints, in order.', 'Using the visualizer before a correct prediction makes the attempt guided.']
  if (a.kind === 'build') return ['The pieces are arranged into a valid construction.']
  if (a.kind === 'memory') return ['Every memory box holds the value it has at the end of the program.']
  const hidden = a.tests.filter((t) => t.hidden).length
  return [
    `All ${a.tests.length} test case${a.tests.length === 1 ? '' : 's'} pass${hidden ? ` (${hidden} hidden)` : ''}.`,
    ...a.checks.filter(isMandatory).map((c) => c.msg),
    ...a.checks.filter((c) => !isMandatory(c)).map((c) => `Quality criterion (counted in code accuracy, not required to pass): ${c.msg}`),
    'A program that only compiles is not counted as correct.',
    a.diff === 'hard' ? 'Hard: a Level 1 hint only; using it makes the try guided.' : 'Passing after opening hints counts as guided, not independent.',
  ]
}

/** Context-free hints for one activity (levels 1–3), from its primary sub-skill. Never corrected code. */
export function activityHints(a: Activity): [string, string, string] {
  if (a.hints) return a.hints
  const o = OBJ[a.so]
  const s = a.skillsUsed.map((id) => SUBSKILL[id]).find(Boolean)
  const fn = a.signatures[0] ? ` in ${a.signatures[0].replace(/\s*\{.*$/, '')}` : ''
  return [
    `${o.hints[0]}${s ? ` In this activity, focus on “${s.label}”${fn}.` : ''}`,
    s ? `${s.explanation} ${o.hints[1]}` : o.hints[1],
    s ? s.guidingQuestion : o.hints[2],
  ]
}

function constraints(a: Activity): string[] {
  const out = [...a.constraints, ...a.checks.filter((c) => !c.must && !c.special).map((c) => c.msg)]
  if (a.diff === 'hard') out.push('A Level 1 hint only (it makes the try guided); no voiceover, tutor questions or concept references while you work.')
  if (a.tests.some((t) => t.hidden)) out.push('Some tests are hidden: only their result and the sub-skill they check are shown.')
  return [...new Set(out)]
}

function expectedBehavior(a: Activity, sample: ActivityDTO['sample']): string {
  if (a.expectedBehavior) return a.expectedBehavior
  if (a.kind === 'trace') return 'Predict the exact output, line by line, before running anything.'
  if (a.kind === 'memory') return 'Predict the value of every memory box just before main returns.'
  if (a.kind === 'build') return 'Arrange the pieces into a construction that compiles and does what the prompt says.'
  if (sample?.call) return `For the sample test, the program prints exactly the sample output. The same must hold for every test${a.tests.some((t) => t.hidden) ? ', including hidden ones' : ''}.`
  if (sample?.input !== undefined) return `For the sample input the program prints exactly the sample output; other inputs are checked the same way.`
  return 'The program prints exactly the expected output.'
}

export function toActivityDTO(a: Activity): ActivityDTO {
  const o = OBJ[a.so]
  const sampleTest = a.tests.find((t) => t.isSample && !t.hidden)
  const isCode = a.kind === 'code' || a.kind === 'fix'
  const sample = !isCode ? null : sampleTest ? { call: sampleTest.main, input: sampleTest.stdin, output: expectedOutput(a, sampleTest) } : null
  return {
    ...activitySummary(a),
    task: a.task,
    requirements: a.requirements,
    constraints: constraints(a),
    expectedBehavior: expectedBehavior(a, sample),
    competencies: a.competencies.length ? a.competencies : o.competencies,
    prerequisiteSkills: o.prereqs.flatMap((p) => (SUBSKILLS_BY_OBJECTIVE[p] ?? []).map((s) => s.id)),
    evaluationCriteria: criteria(a),
    hints: activityHints(a),
    starter: a.kind === 'trace' ? '' : a.starter,
    signatures: a.signatures,
    sample,
    tests: isCode
      ? a.tests.map((t) => ({
          id: t.id,
          name: t.name,
          hidden: t.hidden,
          isSample: t.isSample,
          skills: t.skills,
          ...(t.hidden ? {} : { main: t.main, stdin: t.stdin }),
          ...(t.isSample && !t.hidden ? { expectedOutput: expectedOutput(a, t) } : {}),
        }))
      : [],
    checks: a.checks.map((c) => ({ id: c.id!, description: c.msg, skills: c.skills ?? [], level: c.level ?? 'mandatory', basis: basisOf(c) })),
    program: a.kind === 'trace' || a.kind === 'memory' ? a.ref : undefined,
    build: a.build ? { prompt: a.build.prompt, tokens: shuffleSeeded([...a.build.answer, ...a.build.distractors], a.id) } : undefined,
    memory: a.memory ? { prompt: a.memory.prompt, program: a.ref, cells: a.memory.cells.map(({ name, owner }) => ({ name, owner })) } : undefined,
  }
}

export function toItemDTO(it: Item): ItemDTO {
  const base: ItemDTO = { id: it.id, purpose: it.purpose, objective: it.so, subSkills: it.subSkills, stage: OBJ[it.so].module, type: it.type, prompt: it.prompt, code: it.code }
  switch (it.type) {
    case 'build': return { ...base, tokens: shuffleSeeded(it.tokens, it.id) }
    case 'order': return { ...base, steps: it.steps }
    case 'memory': return { ...base, cells: it.cells.map(({ name, owner }) => ({ name, owner })) }
    case 'arrow': return { ...base, pointer: it.pointer, boxes: it.boxes }
    case 'repair': return { ...base, repairLine: it.line }
    case 'params': return { ...base, params: { signature: it.signature, slots: it.slots.map(({ name, type }) => ({ name, type })), args: shuffleSeeded(it.args, it.id) } }
    case 'minitask': return { ...base, minitask: { signature: it.signature, starter: it.starter, example: it.example } }
  }
}

export function buildCatalog(): CatalogDTO {
  const published = inReleaseOrder(ACTIVITIES.filter(isReleased))
  const tagged = (id: string) =>
    published.filter((a) => a.skillsUsed.includes(id) || a.tests.some((t) => t.skills.includes(id)) || a.checks.some((c) => isDiagnostic(c) && c.skills?.includes(id))).map((a) => a.id)
  const subSkills: SubSkillDTO[] = SUBSKILLS.map((s) => ({
    id: s.id,
    objective: s.objective,
    label: s.label,
    explanation: s.explanation,
    guidingQuestion: s.guidingQuestion,
    foundation: s.foundation,
    demo: s.demo,
    reinforcementActivityIds: tagged(s.id),
    quickCheckItemIds: ITEMS.filter((i) => i.purpose === 'quickcheck' && i.subSkills.includes(s.id)).map((i) => i.id),
  }))
  return {
    version: CONTENT_VERSION,
    modules: MODULES.map((m) => ({ id: m.id, title: m.title, stage: m.stage as ModuleDTO['stage'], summary: m.summary, why: m.why, next: m.next })),
    objectives: OBJECTIVES.map((o): ObjectiveDTO => ({ id: o.id, module: o.module, title: o.title, kind: o.kind, prereqs: o.prereqs, genuine: o.genuine, gates: o.gates, related: o.related, competencies: o.competencies, what: o.what, why: o.why, next: o.next, hints: o.hints })),
    sequence: SEQUENCE,
    subSkills,
    errorPatterns: ERROR_PATTERNS.map((p) => ({ id: p.id, label: p.label, subSkill: p.subSkill, explanation: p.explain, question: p.question })),
    activities: published.map(catalogEntry),
    items: ITEMS.map(toItemDTO),
    challenges: CHALLENGES.map(activitySummary),
    challengeCategories: CHALLENGE_CATEGORIES,
    dependencyModel: { version: MODEL_VERSION, gatesByDiagnosticFastTrack: GATES.satisfiedByDiagnosticFastTrack },
  }
}
