import { useState } from 'react'
import { useApp } from '../state/store'
import { BENCHMARKS, LEARNING_MODES, buildModel, isFiltered, notApplicable, periodBounds, primaryIndicators, scopedAnalytics, statusOf, type LearningMode, type Period, type Scope } from '../adaptive'
import type { AttemptView, MisconceptionState } from '../adaptive/types'
import { THRESHOLDS, type Difficulty, type ModuleId, type ObjectiveId } from '../services/api/types'
import { DiffBadge, Link, fmtTime } from '../components/primitives'
import { EmptyState, PageHeader, Panel, StatusPill } from '../components/ui'
import { Legend } from './Dashboard'

const MC_STATE: Record<MisconceptionState, string> = { suspected: 'Suspected', probable: 'Probable', supported: 'Supported', resolved: 'Resolved' }
const NO_FILTERS = { module: '', objective: '', difficulty: '', mode: '', period: 'all' as Period, start: '', end: '' }
type Filters = typeof NO_FILTERS
const PERIODS: [Period, string][] = [['all', 'All Time'], ['today', 'Today'], ['7d', 'Last 7 Days'], ['30d', 'Last 30 Days'], ['custom', 'Custom Date Range']]
const DIFFICULTIES: [Difficulty, string][] = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]

export default function Analytics() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const events = useApp((s) => s.events)
  const [allHistory, setAllHistory] = useState(false)
  const [f, setF] = useState(NO_FILTERS)
  const [now] = useState(() => Date.now()) // the moment the page opened: Today and the last 7 or 30 days end here
  // FR-LA-03: the scope chosen in the filters; with none chosen the page shows all recorded work, as before
  const bounds = periodBounds(f.period, new Date(now), f.start, f.end)
  const scope: Scope = { module: (f.module || undefined) as ModuleId | undefined, objective: (f.objective || undefined) as ObjectiveId | undefined, difficulty: (f.difficulty || undefined) as Difficulty | undefined, mode: (f.mode || undefined) as LearningMode | undefined, ...bounds }
  const filtered = !bounds || isFiltered(scope)
  // a range that ends in the past is read on the record as it stood at its end (as the research recomputation folds up to
  // its end); a later reset still hides the work before it, as everywhere in the app
  const to = bounds?.to
  const asOf = to && Date.parse(to) < now ? buildModel(events.filter((e) => e.type === 'progress_reset' || Date.parse(e.ts) < Date.parse(to)), content, THRESHOLDS) : model
  const view = scopedAnalytics(asOf, content, scope)
  const official = filtered ? primaryIndicators(model, content) : null
  const na = notApplicable(scope)
  const sup = view.supplementary
  const pri = view.primary
  const ev = view.evidence
  const at = view.submissions
  const empty = !bounds || (view.activities === 0 && at.length === 0 && view.skillCheckAnswers === 0 && view.quickCheckAnswers === 0)
  // a rate with nothing in its denominator, or a missing value, is reported as not available (never as 0)
  const NA = 'Not available'
  const ratio = (r: { n: number; d: number; pct: number | null }) => (r.pct === null ? NA : `${r.pct}%`)
  const of = (r: { n: number; d: number }) => (r.d ? `${r.n} of ${r.d}` : 'none yet')
  const modTitle = (id: string) => catalog.modules.find((x) => x.id === id)?.title ?? id
  const signatureLabel = (sig: string) => sig.startsWith('subskill:') ? content.subSkills[sig.slice(9)]?.label ?? sig.slice(9) : catalog.errorPatterns.find((p) => p.id === sig)?.label ?? sig
  const errCount = new Map<string, number>()
  for (const a of at) if (!a.passed && a.diagnosis.subSkill) errCount.set(a.diagnosis.subSkill, (errCount.get(a.diagnosis.subSkill) ?? 0) + 1)
  const topErr = [...errCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
  const maxErr = Math.max(1, ...topErr.map((x) => x[1]))
  const series = at.reduce<{ i: number; g: number }[]>((acc, a) => {
    const prev = acc.at(-1) ?? { i: 0, g: 0 }
    acc.push({ i: prev.i + (a.independent ? 1 : 0), g: prev.g + (a.guided ? 1 : 0) })
    return acc
  }, [])
  const fmt = (v: number | null, suf = '%') => (v === null ? NA : `${v}${suf}`)
  const integration = model.remediations.filter((r) => r.stage === 'done' || r.stage === 'integration' || r.stage === 'resume' || r.resumeAttempts > 0)
  const indSucc = sup.guidedVsIndependent.reduce((t, x) => t + x.independent.n, 0)
  const guiSucc = sup.guidedVsIndependent.reduce((t, x) => t + x.guided.n, 0)
  const after = sup.misconceptionRecurrence.filter((r) => r.after)
  const recurAfter = { n: after.reduce((t, r) => t + r.after!.n, 0), d: after.reduce((t, r) => t + r.after!.d, 0) }
  const functional = view.functional
  // Supplementary indicators (proposal, "Supplementary Adaptive Performance Indicators"), as defined there; functional
  // correctness is an extra measure, not one of the proposal's indicators. The fourth value says why a value cannot exist
  // in the chosen scope.
  const INDICATORS: [string, string, string, string | null][] = [
    ['Independent completion rate', ratio(sup.independentCompletion), `${of(sup.independentCompletion)} attempted activities completed without any help`, na.objectiveLevel],
    ['Guided vs. independent', sup.guidedVsIndependent.length ? `${indSucc} · ${guiSucc}` : NA, 'independent · guided successes (per objective in the research data)', na.objectiveLevel],
    ['Hint dependency', fmt(sup.hintDependency.meanHints, ''), sup.hintDependency.activities ? `hints per attempted activity before completing it; highest level ${sup.hintDependency.meanHighestLevel} on average` : 'hints per attempted activity', na.objectiveLevel],
    ['Conceptual understanding', ratio(sup.conceptual.all), 'first completed skill check and quick checks: items correct of items presented (a skipped item counts as presented)', na.conceptual],
    ['Execution tracing accuracy', ratio(sup.tracing), 'predicted output lines and memory values correct', null],
    ['Error correction', ratio(sup.errorCorrection.all), 'errors fixed without help (seeded-error tasks and your own errors)', na.objectiveLevel],
    ['Performance consistency', sup.consistency.length ? String(sup.consistency.reduce((t, x) => t + x.distinctIndependent, 0)) : NA, `distinct activities completed independently, over ${sup.consistency.length} objective${sup.consistency.length === 1 ? '' : 's'}`, na.objectiveLevel],
    ['Misconception recurrence', recurAfter.d ? `${Math.round((recurAfter.n / recurAfter.d) * 100)}%` : NA, 'signature seen again per opportunity after reinforcement', null],
    ['Skill integration', ratio(sup.skillIntegration.all), 'integrated challenges completed independently', na.challenges],
    ['Knowledge transfer', sup.knowledgeTransfer.near.d || sup.knowledgeTransfer.far.d ? `${ratio(sup.knowledgeTransfer.near)} · ${ratio(sup.knowledgeTransfer.far)}` : NA, 'near · far: integrated challenges completed independently, by transfer distance', na.challenges],
    ['Abandonment rate', ratio(sup.abandonment), 'attempted activities left unfinished (read with ARC and SCR)', na.objectiveLevel],
    ['Functional correctness', ratio(functional), 'tests passed of tests run (not a proposal indicator)', null],
  ]
  const noData = model.attempts.length === 0 && model.diagnostic.responses.length === 0
  if (noData) {
    return (
      <div className="space-y-8">
        <PageHeader title="Learning Analytics" summary="Charts and indicators built only from your own recorded work." />
        <Panel><EmptyState action={<Link to="/diagnostic" className="btn btn-outline">Start the skill check</Link>}>No data yet. Complete the skill check or any activity and this page fills in, with real numbers from your attempts.</EmptyState></Panel>
      </div>
    )
  }
  const reset = () => setF(NO_FILTERS)
  const scopeText = [
    f.module ? modTitle(f.module) : 'All modules',
    f.objective ? `SO ${f.objective}` : 'All objectives',
    DIFFICULTIES.find((d) => d[0] === f.difficulty)?.[1] ?? 'All difficulties',
    LEARNING_MODES.find((m) => m[0] === f.mode)?.[1] ?? 'All learning modes',
    f.period === 'custom' ? `${f.start || 'the first record'} to ${f.end || 'today'}` : PERIODS.find((p) => p[0] === f.period)![1],
  ].join(' · ')
  const scopeNote = filtered ? 'Filtered summary for this scope, recomputed from the matching records; the overall values are shown beside the primary indicators.' : 'All your recorded work.'
  const rows = allHistory ? [...at].reverse() : [...at].reverse().slice(0, 8)
  return (
    <div className="space-y-8">
      <PageHeader title="Learning Analytics" summary={`Computed only from your recorded work: ${model.attempts.length} graded submissions, ${model.diagnostic.responses.length} skill-check answers and ${model.labRuns} lab runs. Compiling is never counted as competency. Percentages are indicators from real counts, not validated measures of competency.`} />

      <Panel title="Performance scope" aside={<button className="btn btn-outline btn-sm" onClick={reset} disabled={f === NO_FILTERS}>Reset filters</button>} testId="analytics-filters">
        <FilterBar f={f} set={setF} />
        <p className="border-t border-line px-4 py-3 text-sm" aria-live="polite" data-testid="analytics-scope"><span className="font-semibold">Showing: {scopeText}.</span> <span className="text-ink-muted">{scopeNote} Competency statuses, the competency matrix and the reinforcement and misconception records cover your whole record and never change with filters.</span></p>
        {!bounds && <p role="alert" className="px-4 pb-3 text-sm text-error">The start date is after the end date.</p>}
      </Panel>

      {empty ? (
        <Panel testId="analytics-empty"><EmptyState action={<button className="btn btn-outline" onClick={reset}>Reset filters</button>}>{bounds ? 'No recorded work matches these filters. Try a longer time period, another learning mode or difficulty, or reset the filters to see all your work.' : 'Choose a start date on or before the end date.'}</EmptyState></Panel>
      ) : (<>
      <Panel title={filtered ? 'Primary indicators · filtered summary' : 'Primary indicators'} aside={<span className="text-sm text-ink-muted">{filtered ? 'For the selected scope; the overall indicators are listed under each value' : 'Proposal Table 22; benchmarks are provisional'}</span>} testId="primary-indicators">
        <dl className="grid divide-y divide-line sm:grid-cols-3 sm:divide-y-0">
          {([
            ['HLCR', 'Hard-level completion rate', ratio(pri.hlcr), pri.hlcr.d ? `${of(pri.hlcr)} Hard activities attempted were completed independently` : na.hlcr ?? (filtered ? 'No Hard activity attempted in this scope' : 'No Hard activity attempted yet'), `≥ ${BENCHMARKS.hlcr}%`, official && ratio(official.hlcr)],
            ['ARC', 'Average retry count', pri.arc.value === null ? NA : String(pri.arc.value), pri.arc.value === null && (na.objectiveLevel || filtered) ? na.objectiveLevel ?? 'No activity completed in this scope' : `unsuccessful submissions per completed activity (${pri.arc.unsuccessful} on ${pri.arc.completed}); read it with the abandonment rate below`, `≤ ${BENCHMARKS.arc}`, official && (official.arc.value === null ? NA : String(official.arc.value))],
            ['RTA', 'Reinforcement transfer accuracy', ratio(pri.rta), pri.rta.d ? `${of(pri.rta)} unseen activities given after reinforcement were completed independently` : na.rta ?? (filtered ? 'No unseen activity given after reinforcement was tried in this scope' : 'No unseen activity given after reinforcement has been tried yet'), `≥ ${BENCHMARKS.rta}%`, official && ratio(official.rta)],
          ] as const).map(([abbr, label, value, sub, bench, overall], k) => (
            <div key={abbr} className={`p-4 ${k ? 'sm:border-l sm:border-line' : ''}`}>
              <dt className="text-sm text-ink-muted"><abbr title={label} className="no-underline">{abbr}</abbr> · {label}</dt>
              <dd className="text-2xl font-semibold">{value}</dd>
              <dd className="text-sm text-ink-muted">{sub}</dd>
              <dd className="text-sm text-ink-muted">Benchmark {bench}</dd>
              {overall && <dd className="text-sm text-ink-muted">Overall, all records: {overall}</dd>}
            </div>
          ))}
        </dl>
        <div className="grid border-t border-line lg:grid-cols-2">
          <div className="min-w-0 overflow-x-auto">
            <h3 className="px-4 pt-3 text-[15px] font-semibold">SCR · Scenario completion rate, per module</h3>
            <p className="px-4 pb-2 text-sm text-ink-muted">Completed ÷ attempted activities. Independent is the primary value (benchmark ≥ {BENCHMARKS.scr}%); the gap to guided shows reliance on help.</p>
            {na.objectiveLevel ? <EmptyState>Not available. {na.objectiveLevel}</EmptyState> : <table className="w-full text-sm">
              <thead><tr className="border-y border-line text-left text-ink-muted"><th className="px-4 py-2 font-medium">Module</th><th className="py-2 font-medium">Independent</th><th className="py-2 font-medium">Guided</th><th className="px-4 py-2 font-medium">All</th></tr></thead>
              <tbody className="divide-y divide-line">
                {pri.scr.filter((r) => !f.module || r.module === f.module).map((r) => (
                  <tr key={r.module}>
                    <td className="px-4 py-2">{modTitle(r.module)}</td>
                    <td className="py-2">{ratio(r.independent)} <span className="text-ink-muted">({of(r.independent)})</span></td>
                    <td className="py-2">{ratio(r.guided)} <span className="text-ink-muted">({of(r.guided)})</span></td>
                    <td className="px-4 py-2">{ratio(r.all)}</td>
                  </tr>
                ))}
              </tbody>
            </table>}
          </div>
          <div className="min-w-0 overflow-x-auto border-t border-line lg:border-l lg:border-t-0">
            <h3 className="px-4 pt-3 text-[15px] font-semibold">CAR · Code accuracy rate, per objective</h3>
            <p className="px-4 pb-2 text-sm text-ink-muted">Concept (rubric) criteria met on the final submission of each attempted activity; tests decide completion and are not counted here, and activities without concept criteria are left out. Independent is the primary value (benchmark ≥ {BENCHMARKS.car}%).</p>
            {pri.car.length ? (
              <table className="w-full text-sm">
                <thead><tr className="border-y border-line text-left text-ink-muted"><th className="px-4 py-2 font-medium">SO</th><th className="py-2 font-medium">Independent</th><th className="py-2 font-medium">All</th><th className="px-4 py-2 font-medium">Activities</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {pri.car.map((r) => (
                    <tr key={r.objective}>
                      <td className="code px-4 py-2">{r.objective}</td>
                      <td className="py-2">{ratio(r.independent)}</td>
                      <td className="py-2">{ratio(r.all)}</td>
                      <td className="px-4 py-2 text-ink-muted">{r.activities}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <EmptyState>{na.objectiveLevel ? `Not available. ${na.objectiveLevel}` : filtered ? 'No attempted activities in this scope.' : 'No attempted activities yet.'}</EmptyState>}
          </div>
        </div>
        <p className="border-t border-line px-4 py-3 text-sm text-ink-muted">Independent means no hint, tutor question, narration or concept reference on the activity, and on prediction tasks no visualizer before passing and no revealed answer. Attempts to correctness equal ARC + 1 on average. These are indicators from real counts, not grades or validated measures.</p>
      </Panel>

      <Panel title={filtered ? 'Supplementary indicators · filtered summary' : 'Supplementary indicators'} aside={<span className="text-sm text-ink-muted">Proposal definitions; observable performance, not lesson completion</span>} testId="supplementary-indicators">
        <dl className="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
          {INDICATORS.map(([label, value, sub, why], k) => (
            <div key={label} className={`p-4 ${k >= 4 ? 'lg:border-t lg:border-line' : ''} ${k % 4 ? 'lg:border-l lg:border-line' : ''}`}>
              <dt className="text-sm text-ink-muted">{label}</dt>
              <dd className="text-2xl font-semibold">{value}</dd>
              <dd className="text-sm text-ink-muted">{sub}</dd>
              {value === NA && filtered && <dd className="text-sm text-ink-muted">{why ?? 'No matching records in this scope.'}</dd>}
            </div>
          ))}
        </dl>
      </Panel>
      </>)}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Independent and guided successes over time">{series.length ? <div className="p-4"><LineChart series={series} /></div> : <EmptyState>{filtered ? 'No submissions in this scope.' : 'No submissions yet.'}</EmptyState>}</Panel>
        <Panel title="Recurring errors by sub-skill">
          {topErr.length ? (
            <ul className="space-y-3 p-5">
              {topErr.map(([s, n]) => (
                <li key={s}>
                  <div className="flex justify-between gap-3 text-[15px]"><span>{content.subSkills[s]?.label ?? s} <span className="text-sm text-ink-muted">SO {content.subSkills[s]?.objective}</span></span><span className="text-ink-muted">{n}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-sunken" aria-hidden><div className="h-2 rounded-full bg-error" style={{ width: `${(n / maxErr) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <EmptyState>{filtered ? 'No diagnosed errors in this scope.' : 'No diagnosed errors recorded.'}</EmptyState>}
        </Panel>
      </div>

      <Panel title="Competency matrix" aside={<span className="text-sm text-ink-muted">{content.sequence.length} objectives · whole record, not filtered</span>} testId="competency-matrix">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-ink-muted"><th className="px-4 py-2 font-medium">SO</th><th className="py-2 font-medium">Status</th><th className="py-2 text-center font-medium">Easy</th><th className="py-2 text-center font-medium">Medium</th><th className="py-2 text-center font-medium">Hard</th><th className="py-2 text-center font-medium">Independent</th><th className="px-4 py-2 text-center font-medium">Guided</th></tr></thead>
            <tbody className="divide-y divide-line">
              {content.sequence.map((so) => {
                const a = model.attempts.filter((x) => x.objective === so)
                const r = model.objectives[so]
                const cell = (d: string) => { const l = a.filter((x) => x.difficulty === d); const p = new Set(l.filter((x) => x.passed).map((x) => x.activityId)).size; return l.length ? `${p} of ${l.length}` : '' }
                return (
                  <tr key={so}>
                    <td className="px-4 py-2"><Link to={`/so/${so}`} className="code hover:underline" title={content.objectives[so].title}>{so}</Link></td>
                    <td className="py-2"><StatusPill status={statusOf(model, so)} /></td>
                    <td className="py-2 text-center">{cell('easy')}</td><td className="py-2 text-center">{cell('medium')}</td><td className="py-2 text-center">{cell('hard')}</td>
                    <td className="py-2 text-center">{r.independentSuccesses || ''}</td>
                    <td className="px-4 py-2 text-center">{r.guidedSuccesses || ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line px-4 pb-3"><Legend /></div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Difficulty progression" aside={<span className="text-sm text-ink-muted">Filled: passed. Hollow: not yet. Amber ring: guided</span>}>
          <div className="p-4">{at.length ? <DiffTimeline at={at} /> : <EmptyState>{filtered ? 'No submissions in this scope.' : 'No submissions yet.'}</EmptyState>}</div>
        </Panel>
        <Panel title="Reinforcement and integration · whole record" aside={<Link to="/path" className="text-sm font-medium text-accent hover:underline">Path adjustments →</Link>}>
          {model.remediations.length ? (
            <ul className="divide-y divide-line">
              {[...model.remediations].reverse().slice(0, 4).map((r) => (
                <li key={r.id} className="space-y-0.5 px-5 py-3 text-[15px]">
                  <div>“{content.subSkills[r.subSkill]?.label}” <span className="text-sm text-ink-muted">from SO {r.objective}, found in SO {r.originObjective} · {fmtTime(r.startedAt)}</span></div>
                  <div className="text-sm text-ink-muted">Quick check: {r.stage === 'confirm' ? 'pending' : r.stage === 'slip' ? 'passed (a slip)' : 'not passed (confirmed)'} · reinforcement {r.achieved} of {r.needed}{r.resumeAttempts ? ` · resumed ${r.resumeAttempts}×` : ''}{r.outcome ? ` · ${r.outcome}` : ''}</div>
                </li>
              ))}
            </ul>
          ) : <EmptyState>No cross-module reinforcement yet.</EmptyState>}
          {integration.length > 0 && <p className="border-t border-line px-5 py-3 text-sm text-ink-muted">{integration.filter((r) => r.stage === 'done').length} of {integration.length} resumed challenges confirmed integrated competency.</p>}
        </Panel>
      </div>

      <Panel title="Evidence records" aside={<span className="text-sm text-ink-muted">{filtered ? 'The first three for the selected scope; recorded for research; never changes a status' : 'Recorded for research; never changes a status'}</span>} testId="evidence-records">
        <dl className="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
          {([
            ['Abandoned activities', ev.attempted ? `${ev.abandoned} of ${ev.attempted}` : NA, ev.abandonmentRate === null ? 'attempted, not completed, then left' : `${ev.abandonmentRate}% of attempted activities were left unfinished`],
            ['Median response time', ev.medianResponseSec === null ? NA : ev.medianResponseSec < 1 ? 'under 1 s' : `${ev.medianResponseSec} s`, `visible time before a submission (${ev.timedSubmissions} timed)`],
            ['Identical resubmissions', String(ev.duplicates), 'counted once, not as new evidence'],
            ['Progress resets', String(ev.resets.length), ev.resets.length ? `last on ${fmtTime(ev.resets.at(-1)!)}` : 'the history has never been reset'],
          ] as const).map(([label, value, sub], k) => (
            <div key={label} className={`p-4 ${k % 4 ? 'lg:border-l lg:border-line' : ''}`}>
              <dt className="text-sm text-ink-muted">{label}</dt>
              <dd className="text-2xl font-semibold">{value}</dd>
              <dd className="text-sm text-ink-muted">{sub}</dd>
            </div>
          ))}
        </dl>
        <div className="border-t border-line">
          <h3 className="px-4 pt-3 text-[15px] font-semibold">Misconception records · whole record</h3>
          <p className="px-4 pb-2 text-sm text-ink-muted">Suspected after a first sign, probable when it recurs in the same objective, supported when a quick check confirms it, resolved after reinforcement and a success on an activity you had not seen. These rules are proposed by the team and still to be confirmed.</p>
          {ev.misconceptions.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-y border-line text-left text-ink-muted"><th className="px-4 py-2 font-medium">Signature</th><th className="py-2 font-medium">SO</th><th className="py-2 font-medium">State</th><th className="py-2 font-medium">Times seen</th><th className="px-4 py-2 font-medium">Last seen</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {ev.misconceptions.map((r) => (
                    <tr key={`${r.objective}|${r.signature}`}>
                      <td className="px-4 py-2">{signatureLabel(r.signature)}</td>
                      <td className="code py-2">{r.objective}</td>
                      <td className="py-2">{MC_STATE[r.state]}</td>
                      <td className="py-2">{r.occurrences}</td>
                      <td className="whitespace-nowrap px-4 py-2 text-ink-muted">{fmtTime(r.lastAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState>No misconception signs recorded yet.</EmptyState>}
        </div>
      </Panel>

      <Panel title="Detailed performance history" aside={at.length > 8 ? <button className="text-sm font-medium text-accent hover:underline" onClick={() => setAllHistory((v) => !v)}>{allHistory ? 'Show fewer' : `View all ${at.length} →`}</button> : undefined}>
        {at.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-left text-ink-muted"><th className="px-4 py-2 font-medium">When</th><th className="py-2 font-medium">Activity</th><th className="py-2 font-medium">SO</th><th className="py-2 font-medium">Level</th><th className="py-2 font-medium">Result</th><th className="py-2 font-medium">Hints</th><th className="px-4 py-2 font-medium">Diagnosed sub-skill</th></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map((a) => (
                  <tr key={a.eventId}>
                    <td className="whitespace-nowrap px-4 py-2 text-ink-muted">{fmtTime(a.ts)}</td>
                    <td className="py-2"><Link to={`/activity/${a.activityId}`} className="hover:underline">{content.activities[a.activityId]?.title}</Link></td>
                    <td className="code py-2">{a.objective}</td><td className="py-2"><DiffBadge d={a.difficulty} /></td>
                    <td className="py-2">{a.duplicate ? 'Same as before · counted once' : a.passed ? (a.independent ? 'Passed · independent' : 'Passed · guided') : 'Not yet'}</td>
                    <td className="py-2">{a.assistance.hintMax || ''}</td>
                    <td className="px-4 py-2">{a.diagnosis.subSkill ? content.subSkills[a.diagnosis.subSkill]?.label : a.diagnosis.status === 'unidentified' ? 'not identified' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState>{filtered ? 'No submissions in this scope.' : 'No submissions yet.'}</EmptyState>}
      </Panel>
    </div>
  )
}

function LineChart({ series }: { series: { i: number; g: number }[] }) {
  const W = 420, H = 160, P = 24
  const max = Math.max(1, ...series.map((x) => Math.max(x.i, x.g)))
  const X = (k: number) => P + (k / Math.max(1, series.length - 1)) * (W - 2 * P)
  const Y = (v: number) => H - P - (v / max) * (H - 2 * P)
  const line = (key: 'i' | 'g') => series.map((p, k) => `${k ? 'L' : 'M'}${X(k)},${Y(p[key])}`).join(' ')
  const last = series.at(-1)!
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Cumulative successes: ${last.i} independent, ${last.g} guided`}>
      <line x1={P} y1={H - P} x2={W - P} y2={H - P} className="stroke-line-strong" />
      <path d={line('i')} fill="none" strokeWidth={2.5} className="stroke-ok" />
      <path d={line('g')} fill="none" strokeWidth={2} strokeDasharray="4 3" className="stroke-warn" />
      <text x={P} y={14} className="fill-ink-muted text-xs">cumulative successes (max {max})</text>
      <text x={W - P} y={H - 6} textAnchor="end" className="fill-ink-muted text-xs">submissions →</text>
      <g className="text-xs"><line x1={W - 200} x2={W - 186} y1={10} y2={10} strokeWidth={2.5} className="stroke-ok" /><text x={W - 182} y={14} className="fill-ink-muted">independent</text><line x1={W - 76} x2={W - 62} y1={10} y2={10} strokeWidth={2} strokeDasharray="4 3" className="stroke-warn" /><text x={W - 58} y={14} className="fill-ink-muted">guided</text></g>
    </svg>
  )
}

function DiffTimeline({ at }: { at: AttemptView[] }) {
  const content = useApp((x) => x.content!)
  const W = 460, H = 130, P = 30
  const X = (k: number) => P + (k / Math.max(1, at.length - 1)) * (W - 2 * P)
  const Y = (d: string) => (d === 'easy' ? H - P : d === 'medium' ? H / 2 : P)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Difficulty of each submission over time">
      {['hard', 'medium', 'easy'].map((d) => <g key={d}><line x1={P} x2={W - 10} y1={Y(d)} y2={Y(d)} className="stroke-line" /><text x={2} y={Y(d) + 3} className="fill-ink-muted text-xs">{d}</text></g>)}
      <path d={at.map((a, k) => `${k ? 'L' : 'M'}${X(k)},${Y(a.difficulty)}`).join(' ')} fill="none" className="stroke-line-strong" />
      {at.map((a, k) => <circle key={a.eventId} cx={X(k)} cy={Y(a.difficulty)} r={4.5} className={a.passed ? 'fill-ok' : 'fill-surface stroke-error'} strokeWidth={a.passed || a.guided ? 2.5 : 2} stroke={a.guided ? 'var(--warn)' : undefined}><title>{`${content.activities[a.activityId]?.title} (SO ${a.objective}) ${a.passed ? (a.independent ? 'passed independently' : 'passed with guidance') : 'not yet'}`}</title></circle>)}
    </svg>
  )
}

/** FR-LA-03: the five filters. The objectives offered follow the chosen module, in the instructional sequence. */
function FilterBar({ f, set }: { f: Filters; set: (f: Filters) => void }) {
  const catalog = useApp((s) => s.catalog)!
  const content = useApp((s) => s.content)!
  const inModule = (o: string, m: string) => !m || content.objectives[o as ObjectiveId]?.module === m
  const field = (label: string, value: string, change: (v: string) => void, options: [string, string][]) => (
    <label className="flex min-w-0 flex-col gap-1 text-sm text-ink-muted">
      {label}
      <select className="input" value={value} onChange={(e) => change(e.target.value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  )
  return (
    <div className="space-y-3 p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {field('Module', f.module, (v) => set({ ...f, module: v, objective: inModule(f.objective, v) ? f.objective : '' }), [['', 'All Modules'], ...catalog.modules.map((m): [string, string] => [m.id, m.title])])}
        {field('Specific objective', f.objective, (v) => set({ ...f, objective: v }), [['', 'All Objectives'], ...content.sequence.filter((o) => inModule(o, f.module)).map((o): [string, string] => [o, `SO ${o} · ${content.objectives[o].title}`])])}
        {field('Difficulty', f.difficulty, (v) => set({ ...f, difficulty: v }), [['', 'All Difficulties'], ...DIFFICULTIES])}
        {field('Learning mode', f.mode, (v) => set({ ...f, mode: v }), [['', 'All Learning Modes'], ...LEARNING_MODES])}
        {field('Time period', f.period, (v) => set({ ...f, period: v as Period }), PERIODS)}
      </div>
      {f.period === 'custom' && (
        <div className="flex flex-wrap gap-3">
          <label className="flex flex-col gap-1 text-sm text-ink-muted">From<input type="date" className="input !w-auto" value={f.start} max={f.end || undefined} onChange={(e) => set({ ...f, start: e.target.value })} /></label>
          <label className="flex flex-col gap-1 text-sm text-ink-muted">To<input type="date" className="input !w-auto" value={f.end} min={f.start || undefined} onChange={(e) => set({ ...f, end: e.target.value })} /></label>
        </div>
      )}
    </div>
  )
}
