import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ACT, ACTIVITIES } from '../src/content/bank'
import { ITEMS } from '../src/content/items'
import { OBJECTIVES } from '../src/content/objectives'
import { SUBSKILL, SUBSKILLS } from '../src/content/subskills'
import { allowedSkills } from '../src/content/tagging'
import { activitiesFor, indexContent } from '../src/adaptive'
import { buildCatalog } from '../src/content/catalog'
import { applyObjective, newStudent, submit } from './helpers'

describe('content validator', () => {
  it('runs all 345 reference solutions through the interpreter and finds 0 problems', () => {
    const root = fileURLToPath(new URL('..', import.meta.url))
    const tsx = fileURLToPath(new URL('../node_modules/tsx/dist/cli.mjs', import.meta.url))
    const out = execFileSync(process.execPath, [tsx, 'scripts/validate.ts'], { cwd: root, encoding: 'utf8' })
    expect(out).toContain('content validation passed: 0 problems')
    expect(out).toContain('activities 345 (released 207, initial-207)')
  }, 120_000)
})

describe('sub-skill tagging', () => {
  it('tags every activity, test and check with valid sub-skills the objective may use', () => {
    for (const a of ACTIVITIES) {
      const allowed = allowedSkills(a.so)
      expect(a.skillsUsed.length, a.id).toBeGreaterThan(0)
      for (const s of [...a.skillsUsed, ...a.tests.flatMap((t) => t.skills), ...a.checks.flatMap((c) => c.skills ?? [])]) {
        expect(SUBSKILL[s], `${a.id}: ${s}`).toBeDefined()
        expect(allowed.has(s), `${a.id}: ${s}`).toBe(true)
      }
      for (const t of a.tests) expect(t.skills.length, `${a.id} ${t.id}`).toBeGreaterThan(0)
    }
  })
  it('gives every sub-skill at least two different activities to reinforce it', () => {
    const content = indexContent(buildCatalog())
    for (const s of SUBSKILLS) expect(new Set(activitiesFor(content, s.id).map((a) => a.id)).size, s.id).toBeGreaterThanOrEqual(2)
  })
})

describe('interactive items', () => {
  it('has at least two diagnostic items per technical sub-topic, covering all seven item types', () => {
    for (const o of OBJECTIVES.filter((x) => x.kind === 'technical')) expect(ITEMS.filter((i) => i.purpose === 'diagnostic' && i.so === o.id).length, o.id).toBeGreaterThanOrEqual(2)
    expect(new Set(ITEMS.filter((i) => i.purpose === 'diagnostic').map((i) => i.type))).toEqual(new Set(['build', 'order', 'memory', 'arrow', 'repair', 'params', 'minitask']))
  })
  it('has a dedicated quick check for every sub-skill another objective builds on', () => {
    const built = new Set(OBJECTIVES.flatMap((o) => [...o.related, ...o.genuine]))
    for (const s of SUBSKILLS.filter((x) => built.has(x.objective))) expect(ITEMS.some((i) => i.purpose === 'quickcheck' && i.subSkills.includes(s.id)), s.id).toBe(true)
  })
  it('never puts item answers in the public catalogue', () => {
    const json = JSON.stringify(buildCatalog().items)
    expect(json).not.toContain('"answer"')
    expect(json).not.toContain('"expected"')
    expect(json).not.toContain('"ref"')
  })
})

describe('new activity kinds and stdin tests', () => {
  it('grades a build activity without revealing the correct construction', async () => {
    const st = await newStudent()
    const wrong = await submit(st, '1.1-E3', { kind: 'build', tokens: ['int', 'greet', '(', 'char section', ')', ';'] })
    expect(wrong.evaluation.passed).toBe(false)
    expect(wrong.evaluation.build).toEqual({ correct: false, firstWrongIndex: 0 })
    expect(JSON.stringify(wrong.evaluation)).not.toContain('"void"')
    const right = await submit(st, '1.1-E3', { kind: 'build', tokens: ACT['1.1-E3'].build!.answer })
    expect(right.evaluation.passed).toBe(true)
  })
  it('grades a memory activity cell by cell without returning the values', async () => {
    const st = await newStudent()
    for (const so of ['1.1', '1.2', '1.3', '1.4', '1.5']) await applyObjective(st, so) // 3.1 needs 1.4 and 1.5
    const a = ACT['3.1-E1']
    expect(a.kind).toBe('memory')
    expect(a.memory!.cells.map((c) => c.answer)).toEqual(['75', '75'])
    const { evaluation } = await submit(st, '3.1-E1', { kind: 'memory', cells: { score: '40', '*p': '75' } })
    expect(evaluation.cells).toEqual([{ name: 'score', correct: false }, { name: '*p', correct: true }])
    expect(JSON.stringify(evaluation)).not.toMatch(/\b75\b/)
  })
  it('a whole-program activity reads stdin and has several tests, so a hard-coded answer fails', async () => {
    const st = await newStudent()
    expect(ACT['1.1-E2'].tests.map((t) => t.stdin)).toEqual(['7', '-3', '12'])
    const cheat = ACT['1.1-E2'].ref.replace('printf("%d\\n", square(n));', 'printf("49\\n");')
    const { evaluation } = await submit(st, '1.1-E2', { kind: 'code', code: cheat })
    expect(evaluation.passed).toBe(false)
    expect(evaluation.tests.filter((t) => t.passed).length).toBe(1)
    const ok = await submit(st, '1.1-E2')
    expect(ok.evaluation.passed).toBe(true)
  })
  it('public activity DTOs carry per-activity hints, constraints, expected behaviour and evaluation criteria', async () => {
    const st = await newStudent()
    const dto = await st.s.content.activity('2.2-M1')
    expect(dto.hints).toHaveLength(3)
    expect(dto.hints.join(' ')).not.toContain(ACT['2.2-M1'].ref.split('\n')[1].trim())
    expect(dto.expectedBehavior.length).toBeGreaterThan(10)
    expect(dto.evaluationCriteria.length).toBeGreaterThan(1)
    expect(dto.skillsUsed.length).toBeGreaterThan(0)
  })
})
