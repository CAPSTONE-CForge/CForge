// Phase 6 diagnostic coverage matrix (technical validation; not app code). For each of the 48 sub-skills it reads, from
// the code itself, every channel through which CForge can obtain evidence of a weakness, how a diagnosis is acted on,
// and what the mutation probe (scripts/diagnostic-coverage.ts) observed. Output feeds PHASE6_DIAGNOSTIC_COVERAGE.md.
//   npx tsx scripts/diagnostic-matrix.ts <probe.json> [--out <matrix.json>] [--md <table.md>]
import { readFileSync, writeFileSync } from 'node:fs'
import { ACTIVITIES } from '../src/content/bank'
import { buildCatalog } from '../src/content/catalog'
import { DIAG_TO_PATTERN, ERROR_PATTERNS, HARNESS_TO_PATTERN } from '../src/content/misconceptions'
import { isReleased } from '../src/content/release'
import { SUBSKILLS } from '../src/content/subskills'
import { RESERVED_VERIFICATION } from '../src/content/verificationPool'
import { ITEMS } from '../src/content/items'
import { activitiesFor, indexContent } from '../src/adaptive/content'
import type { Variant } from './diagnostic-coverage'

// sub-skills the trace-divergence finder can name (src/engine/grading/divergence.ts, `pick([...])` candidates)
const DIVERGENCE = new Set(['2.5.struct-pointer', '2.5.arrow-dot', '3.4.change-callers-pointer', '3.4.ptr-levels', '2.4.array-is-pointer', '3.2.ptr-arith', '3.2.bounds', '3.1.deref-write', '2.2.write-through-param', '2.1.copy-semantics', '1.4.return-not-print', '1.2.numeric-types', '1.4.all-paths-return', '1.3.call-order', '2.6.call-callback', '1.3.reuse-helpers', '1.6.smaller-call', '1.6.base-case', '3.3.free-once', '3.3.alloc-size',
  // B6-15: the design comparison after a divergence (findDivergence → designGaps)
  '1.5.lifetime', '1.2.use-params'])
// the harness pattern chosen by objective for E_ARG_IS_ADDRESS (diagnose.ts harnessPattern)
const HARNESS_EXTRA: Record<string, string[]> = { M_DOUBLE_PTR: ['E_ARG_IS_ADDRESS (3.4)'], M_STRUCT_COPY: ['E_ARG_IS_ADDRESS (2.5)'], M_COPY: ['E_ARG_IS_ADDRESS'] }

const probeFile = process.argv[2]
const probe: Variant[] = probeFile ? JSON.parse(readFileSync(probeFile, 'utf8')) : []
const cat = buildCatalog()
const content = indexContent(cat)
const ICV = new Set(Object.values(RESERVED_VERIFICATION).flat())
const released = ACTIVITIES.filter((a) => isReleased(a) && !a.challenge)
const deps = (o: string) => cat.sequence.filter((x) => x !== o && content.closure[x]?.has(o as never))

const rows = SUBSKILLS.map((s) => {
  const patterns = ERROR_PATTERNS.filter((p) => p.subSkill === s.id).map((p) => p.id)
  const codes = [
    ...Object.entries(DIAG_TO_PATTERN).filter(([, p]) => patterns.includes(p)).map(([c]) => c),
    ...Object.entries(HARNESS_TO_PATTERN).filter(([, p]) => patterns.includes(p)).map(([c]) => `harness:${c}`),
    ...patterns.flatMap((p) => HARNESS_EXTRA[p] ?? []).map((c) => `harness:${c}`),
  ]
  const testActs = released.filter((a) => a.tests.some((t) => t.skills.includes(s.id)))
  const diagChecks = released.flatMap((a) => a.checks.filter((c) => c.diagnostic !== false && (c.skills ?? []).includes(s.id)).map(() => a.id))
  const items = ITEMS.filter((i) => i.subSkills.includes(s.id))
  const pool = activitiesFor(content, s.id)
  const icvTagged = released.filter((a) => ICV.has(a.id) && a.skillsUsed.includes(s.id)).length
  const dependents = deps(s.objective)
  const foundationOf = SUBSKILLS.filter((x) => x.foundation === s.id).map((x) => x.id)
  const named = probe.filter((v) => !v.passed && v.subSkill === s.id)
  const applied = probe.filter((v) => v.expects === s.id || v.expects.split('|').includes(s.id))
  const confirmed = applied.filter((v) => v.subSkill === s.id).length
  const appliedFailed = applied.filter((v) => !v.passed).length
  const viaOther = named.filter((v) => v.expects !== s.id && !v.expects.split('|').includes(s.id) && v.expects !== '(none)').length
  const viaSlip = named.filter((v) => v.expects === '(none)').length
  const channels = [patterns.length ? 'diagnostic' : '', testActs.length ? 'test-tag' : '', diagChecks.length ? 'check' : '', DIVERGENCE.has(s.id) ? 'divergence' : ''].filter(Boolean)
  const specific = patterns.length > 0 || diagChecks.length > 0 || DIVERGENCE.has(s.id)
  const qc = items.filter((i) => i.purpose === 'quickcheck').length
  // reassessment: a remediation cycle (only for a sub-skill of a prerequisite objective) opens with a quick check drawn from
  // its quick-check items, else its diagnostic items, else it starts at the reinforcement round (fold.ts openRemediation);
  // a sub-skill of an objective nothing depends on is reassessed on its own objective (unseen practice and verification)
  const reassess = dependents.length === 0 ? 'own objective' : qc > 0 ? 'quick check' : items.length > 0 ? 'diagnostic item' : 'round only'
  const level = specific && pool.length >= 4 && reassess !== 'round only' && (confirmed > 0 || testActs.length > 0) ? 'fully' : channels.length && pool.length >= 4 ? 'partially' : 'unsupported'
  return {
    subSkill: s.id, objective: s.objective, label: s.label, patterns, codes, testActivities: testActs.length, diagnosticChecks: diagChecks.length,
    divergence: DIVERGENCE.has(s.id), diagnosticItems: items.filter((i) => i.purpose === 'diagnostic').length, quickChecks: qc,
    pool: pool.length, icvTagged, dependents: dependents.length, foundationOf, probe: { applied: applied.length, appliedFailed, confirmed, namedTotal: named.length, namedForOtherMistake: viaOther, namedForUnrelatedSlip: viaSlip },
    channels, reassess, level,
  }
})

const i = process.argv.indexOf('--out')
if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(rows, null, 1))
const m = process.argv.indexOf('--md')
if (m > 0) {
  const head = '| Sub-skill | Evidence channels | Diagnostic codes / patterns | Test-tagged activities | Diagnostic criteria | Items (diag / quick check) | Reinforcement pool | Prerequisite trigger (dependent objectives) | Reassessment | Probe: applied → named / other mistakes named as this | Level |\n|---|---|---|---|---|---|---|---|---|---|---|\n'
  const body = rows.map((r) => `| ${r.subSkill} | ${r.channels.join(', ') || '—'} | ${r.codes.length ? r.codes.join(', ') : '—'}${r.patterns.length ? ` (${r.patterns.join(', ')})` : ''} | ${r.testActivities} | ${r.diagnosticChecks} | ${r.diagnosticItems} / ${r.quickChecks} | ${r.pool} | ${r.dependents} | ${r.reassess} | ${r.probe.applied ? `${r.probe.appliedFailed} failed → ${r.probe.confirmed}` : '—'} / ${r.probe.namedForOtherMistake} | ${r.level} |`).join('\n')
  writeFileSync(process.argv[m + 1], head + body + '\n')
}
const by = rows.reduce<Record<string, number>>((a, r) => ((a[r.level] = (a[r.level] ?? 0) + 1), a), {})
console.log('sub-skills', rows.length, by)
for (const r of rows.filter((x) => x.level !== 'fully')) console.log(r.level, r.subSkill, 'channels', r.channels.join('+') || '-', 'qc', r.quickChecks, 'pool', r.pool, 'probe', JSON.stringify(r.probe))
