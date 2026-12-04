// Research recomputation of the primary and supplementary indicators from a controlled extraction (FR-CCA-12).
// Reads files only; connects to no database. Run it inside the access-restricted extraction folder's parent and write the
// output there too: the output is research data (student UUIDs, no names or emails).
//
//   npx tsx scripts/recompute-indicators.ts --events <query-1 CSV> --synthetic <query-7 CSV> --out <folder>
//        [--from <ISO time>] [--to <ISO time>] [--release <release id>]
//
// --from/--to: the measurement window (the formal intervention period, set by the study, not by CForge). Without them the
// whole extraction is used. Procedure and output columns: FRONTEND/docs/research/RECOMPUTATION.md.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ENGINE_VERSION, RELEASE_ID, THRESHOLDS_VERSION } from '../src/adaptive'
import { CONTENT_VERSION } from '../src/content/version'
import { CAR_RESEARCH_OBJECTIVES, isoTime, longRows, missingRows, parseCsv, recompute, toCsv } from '../src/research/recompute'

const args = process.argv.slice(2)
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined }
const fail = (msg: string): never => { console.error(msg); process.exit(1) }
const eventsPath = opt('events') ?? fail('Missing --events <query-1 CSV>.')
const syntheticPath = opt('synthetic') ?? fail('Missing --synthetic <query-7 CSV> (an empty query-7 export is fine).')
const out = opt('out') ?? fail('Missing --out <folder>.')
const from = opt('from'), to = opt('to'), release = opt('release') ?? RELEASE_ID
for (const [k, t] of [['from', from], ['to', to]] as const) if (t !== undefined && !isoTime(t)) fail(`--${k} is not a valid time: ${t}`)
if (from && to && Date.parse(from) >= Date.parse(to)) fail('--from must be before --to.')
if (existsSync(join(out, 'indicators_long.csv'))) fail(`${out} already holds a recomputation; choose a new folder (results are never overwritten).`)

const read = (p: string) => readFileSync(p, 'utf8')
const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const eventsText = read(eventsPath), syntheticText = read(syntheticPath)
const window = { ...(from ? { from: isoTime(from)! } : {}), ...(to ? { to: isoTime(to)! } : {}) }
const { students, validation } = recompute({ events: parseCsv(eventsText), synthetic: parseCsv(syntheticText).map((r) => r.student_id), window, release })

mkdirSync(out, { recursive: true })
const long = longRows(students)
writeFileSync(join(out, 'indicators_long.csv'), toCsv(long, ['student', 'indicator', 'scope', 'n', 'd', 'value', 'status', 'note']))
const acts = students.flatMap((s) => s.activities.map((a) => ({
  student: s.student, activity: a.id, objective: a.objective, module: a.module, difficulty: a.difficulty, kind: a.kind,
  challenge_category: a.challenge?.category ?? '', transfer: a.challenge?.transfer ?? '', submissions: a.submissions,
  first_at: a.firstAt, completed_at: a.completedAt ?? '', completed: a.completed, guided: a.guided, independently_completed: a.independentlyCompleted,
  unsuccessful: a.unsuccessful, unsuccessful_before_success: a.unsuccessfulBeforeSuccess, criteria_satisfied: a.satisfied, criteria_applicable: a.applicable,
  final_tests_passed: a.testsPassed, final_tests_total: a.testsTotal, abandoned: a.abandoned,
})))
writeFileSync(join(out, 'activities.csv'), toCsv(acts, Object.keys(acts[0] ?? { student: '' })))
const transfers = students.flatMap((s) => s.transfers.map((t) => ({
  student: s.student, remediation: t.remediationId, cycle: t.cycle, sub_skill: t.subSkill, reinforced_objective: t.reinforcedObjective,
  origin_activity: t.originActivityId, origin_objective: t.originObjective, transfer_activity: t.activityId, transfer_objective: t.objective, distance: t.distance,
  assigned_at: t.assignedAt, first_seen_at: t.firstSeenAt, tried_at: t.ts, passed: t.passed, independent: t.independent,
  exercises_sub_skill: t.exercisesSubSkill, unseen_at_assignment: t.unseenAtAssignment ?? '',
  eligible: t.eligible, completed_independently: t.completedIndependently, not_counted_reason: t.reason ?? '',
})))
writeFileSync(join(out, 'transfers.csv'), toCsv(transfers, ['student', 'remediation', 'cycle', 'sub_skill', 'reinforced_objective', 'origin_activity', 'origin_objective', 'transfer_activity', 'transfer_objective', 'distance', 'assigned_at', 'first_seen_at', 'tried_at', 'passed', 'independent', 'exercises_sub_skill', 'unseen_at_assignment', 'eligible', 'completed_independently', 'not_counted_reason']))
const resets = students.flatMap((s) => s.resets.map((at, i) => ({ student: s.student, reset: i + 1, reset_at: at })))
writeFileSync(join(out, 'resets.csv'), toCsv(resets, ['student', 'reset', 'reset_at']))
const runs = students.flatMap((s) => s.skillCheckRuns.map((r) => ({ student: s.student, run: r.run, completed_at: r.completedAt ?? '', in_window: r.inWindow, presented: r.presented, correct: r.correct, incorrect: r.incorrect, skipped: r.skipped, selected: r.selected })))
writeFileSync(join(out, 'skill_checks.csv'), toCsv(runs, ['student', 'run', 'completed_at', 'in_window', 'presented', 'correct', 'incorrect', 'skipped', 'selected']))
const missing = missingRows(long)
writeFileSync(join(out, 'missing_data.csv'), toCsv(missing, ['student', 'indicator', 'scope', 'note']))
writeFileSync(join(out, 'indicators.json'), JSON.stringify({ carResearchObjectives: CAR_RESEARCH_OBJECTIVES, students: students.map(({ activities: _a, transfers: _t, skillCheckRuns: _r, ...s }) => s) }, null, 2))
writeFileSync(join(out, 'validation.json'), JSON.stringify(validation, null, 2))
// Evidence problems that make the numbers unfit for research use as they stand (exit code 2): the researchers decide.
const problems = [
  ...(validation.unreadableRows ? [`${validation.unreadableRows} unreadable rows`] : []),
  ...(validation.duplicateEventIds.length ? [`${validation.duplicateEventIds.length} duplicate event ids`] : []),
  ...(validation.deterministic ? [] : ['the second fold differed']),
  ...(validation.eventsWithoutVersions ? [`${validation.eventsWithoutVersions} events without a version stamp`] : []),
  ...(validation.eventsOfOtherReleases ? [`${validation.eventsOfOtherReleases} events of a release other than ${release}`] : []),
  ...(validation.attemptsNotServerReported ? [`${validation.attemptsNotServerReported} attempts not server-reported`] : []),
  ...(validation.attemptsOnUnknownActivities ? [`${validation.attemptsOnUnknownActivities} attempts on activities outside this release`] : []),
  ...(validation.attemptsOfOtherContentVersions ? [`${validation.attemptsOfOtherContentVersions} attempts evaluated under a content version other than ${CONTENT_VERSION} (other rubric criteria: CAR not comparable)`] : []),
]
const log = [
  'CForge indicator recomputation (FR-CCA-12)',
  problems.length ? `EVIDENCE PROBLEMS (exit code 2; do not use the numbers before the researchers decide): ${problems.join('; ')}` : 'evidence problems: none',
  `run at: ${new Date().toISOString()}`,
  `engine: ${ENGINE_VERSION}; content: ${CONTENT_VERSION}; thresholds: ${THRESHOLDS_VERSION}; expected release: ${release}`,
  `window: from ${window.from ?? '(open)'} to ${window.to ?? '(open)'}`,
  `input events: ${eventsPath} sha256 ${sha(eventsText)}`,
  `input synthetic accounts: ${syntheticPath} sha256 ${sha(syntheticText)}`,
  `rows read: ${validation.rows}; unreadable: ${validation.unreadableRows}; duplicate event ids: ${validation.duplicateEventIds.length}`,
  `students: ${validation.students}; synthetic accounts excluded: ${validation.syntheticStudentsExcluded} (${validation.syntheticEventsExcluded} events)`,
  `events after the window (not folded): ${validation.eventsAfterWindow}`,
  `events without version stamps: ${validation.eventsWithoutVersions}; events of another release: ${validation.eventsOfOtherReleases}`,
  `attempts not server-reported: ${validation.attemptsNotServerReported}; attempts on activities outside this release: ${validation.attemptsOnUnknownActivities}`,
  `events sharing a timestamp with another of the same student: ${validation.eventsWithSharedTimestamp}`,
  `students with more than one release in their events: ${validation.studentsWithMixedReleases}`,
  `attempts per content version: ${Object.entries(validation.attemptContentVersions).sort().map(([k, n]) => `${k}: ${n}`).join('; ') || 'none'}`,
  `progress resets: ${validation.progressResets} (students: ${validation.studentsWithResets}); research values include the evidence before and after each reset (resets.csv)`,
  'version stamps (release | engine | content | model | thresholds):',
  ...Object.entries(validation.versionStamps).sort().map(([k, n]) => `  ${k}: ${n} events`),
  `CAR research scope (Proposal Table 22: technical subtopics; SO 3.5, 3.6): ${CAR_RESEARCH_OBJECTIVES.join(', ')}; the other objectives are reported as "CAR-Independent (operational)" / "CAR-All (operational)"`,
  `values not available: ${missing.length} of ${long.length} (missing_data.csv)`,
  `recomputation identical on a second fold: ${validation.deterministic ? 'yes' : 'NO'}`,
  `output: indicators_long.csv (${long.length} rows), activities.csv (${acts.length} rows), transfers.csv (${transfers.length} rows), skill_checks.csv (${runs.length} rows), resets.csv (${resets.length} rows), missing_data.csv, indicators.json, validation.json`,
  '',
].join('\n')
writeFileSync(join(out, 'RECOMPUTATION_LOG.txt'), log)
console.log(log)
if (problems.length) process.exitCode = 2
