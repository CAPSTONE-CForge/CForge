import { Fragment, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { useApp } from '../state/store'
import { BENCHMARKS, LEARNING_MODES, STATUS_LABEL, STATUS_RANK, buildModel, isFiltered, notApplicable, periodBounds, primaryIndicators, recommend, scopedAnalytics, statusOf, type LearningMode, type Period, type Scope } from '../adaptive'
import type { AttemptView, LearnerModel, MisconceptionState } from '../adaptive/types'
import { adaptiveChanges, earlyLate, type Change, type Count } from '../adaptive/evidence'
import { OUTCOME_LABEL, delta, groupByObjective, isMove, outcome, partsOf, shortLine, summary, type Outcome } from '../adaptive/evidenceView'
import { MIN_EARLY_LATE, MIN_RATE } from '../adaptive/minimums'
import { THRESHOLDS, type Difficulty, type ModuleId, type ObjectiveId } from '../services/api/types'
import { Icon } from '../components/icons'
import { DiffBadge, Link, fmtTime } from '../components/primitives'
import { EmptyState, Panel, Section, StatusPill } from '../components/ui'
import { Legend, STATUS_ORDER } from './Dashboard'

const LEVEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
/** Beside a value whose total is below MIN_RATE: the value is real, but one attempt says little. */
const SMALL = 'small sample'
const MC_STATE: Record<MisconceptionState, string> = { suspected: 'Suspected', probable: 'Probable', supported: 'Supported', resolved: 'Resolved' }
const NO_FILTERS = { module: '', objective: '', difficulty: '', mode: '', period: 'all' as Period, start: '', end: '' }
type Filters = typeof NO_FILTERS
const PERIODS: [Period, string][] = [['all', 'All Time'], ['today', 'Today'], ['7d', 'Last 7 Days'], ['30d', 'Last 30 Days'], ['custom', 'Custom Date Range']]
const DIFFICULTIES: [Difficulty, string][] = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]

/** name, short code, value, benchmark, plain meaning */
type Row = [string, string, ReactNode, string, ReactNode]
const TD = 'px-4 py-2'
const NONE = 'px-4 pb-4 pt-2 text-sm text-ink-muted'
const QUIET = 'py-2 text-[15px] text-ink-muted'
const NUM = `${TD} text-right tabular-nums`

export default function Analytics() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const events = useApp((s) => s.events)
  const [allHistory, setAllHistory] = useState(false)
  const [rise, setRise] = useState(true)
  useEffect(() => { const t = setTimeout(() => setRise(false), 600); return () => clearTimeout(t) }, [])
  // matrix groups: the modules with recorded work start open (the first module when there is none), the others closed
  const [openGroups, setOpenGroups] = useState(() => {
    const worked = catalog.modules.filter((m) => model.attempts.some((a) => content.objectives[a.objective]?.module === m.id)).map((m) => m.id)
    return new Set(worked.length ? worked : catalog.modules.slice(0, 1).map((m) => m.id))
  })
  const toggleGroup = (id: ModuleId) => setOpenGroups((open) => {
    const next = new Set(open)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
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
  const empty = !bounds || (view.activities === 0 && view.submissions.length === 0 && view.skillCheckAnswers === 0 && view.quickCheckAnswers === 0)
  // a rate with nothing in its denominator, or a missing value, says so (never 0)
  const NA = <span className="text-sm font-normal text-ink-muted">Not enough data</span>
  // every percentage with its counts, "78% (7 of 9)"; below MIN_RATE in the total, the value stays with a small-sample note
  const ratio = (r: { n: number; d: number; pct: number | null }) => (r.pct === null ? NA : <span className="whitespace-nowrap">{r.pct}% <span className="text-ink-muted">({r.n} of {r.d}{r.d < MIN_RATE && <>, {SMALL}</>})</span></span>)
  const of = (r: { n: number; d: number }) => (r.d ? `${r.n} of ${r.d}` : 'none yet')
  const modTitle = (id: string) => catalog.modules.find((x) => x.id === id)?.title ?? id
  const ev = view.evidence
  const signatureLabel = (sig: string) => sig.startsWith('subskill:') ? content.subSkills[sig.slice(9)]?.label ?? sig.slice(9) : catalog.errorPatterns.find((p) => p.id === sig)?.label ?? sig
  const at = view.submissions
  const errCount = new Map<string, number>()
  for (const a of at) if (!a.passed && a.diagnosis.subSkill) errCount.set(a.diagnosis.subSkill, (errCount.get(a.diagnosis.subSkill) ?? 0) + 1)
  const topErr = [...errCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const series = at.reduce<{ i: number; g: number }[]>((acc, a) => {
    const prev = acc.at(-1) ?? { i: 0, g: 0 }
    acc.push({ i: prev.i + (a.independent ? 1 : 0), g: prev.g + (a.guided ? 1 : 0) })
    return acc
  }, [])
  const integration = model.remediations.filter((r) => r.stage === 'done' || r.stage === 'integration' || r.stage === 'resume' || r.resumeAttempts > 0)
  const indSucc = sup.guidedVsIndependent.reduce((t, x) => t + x.independent.n, 0)
  const guiSucc = sup.guidedVsIndependent.reduce((t, x) => t + x.guided.n, 0)
  const after = sup.misconceptionRecurrence.filter((r) => r.after)
  const recurAfter = { n: after.reduce((t, r) => t + r.after!.n, 0), d: after.reduce((t, r) => t + r.after!.d, 0) }
  const functional = view.functional
  // with a filter on, a value that cannot exist says why (from notApplicable), and the primary ones show the overall value too
  const why = (reason: string | null, fallback = 'No matching records in this scope.') => (filtered ? reason ?? fallback : null)
  const meaning = (text: string, reason?: string | null | false, overall?: ReactNode) => <>{text}{reason && <span className="block">{reason}</span>}{overall != null && <span className="block">Overall, all records: {overall}</span>}</>
  // Supplementary indicators (proposal, "Supplementary Adaptive Performance Indicators"), as defined there; functional
  // correctness is an extra measure, not one of the proposal's indicators
  // one row per indicator: name, short code (the proposal defines codes only for the primary ones), value, benchmark, meaning
  const PRIMARY: Row[] = [
    ['Scenario completion rate', 'SCR', na.objectiveLevel ? NA : 'See by module', `≥ ${BENCHMARKS.scr}%`, meaning('Activities completed of activities attempted; the independent value is the primary one', filtered && na.objectiveLevel)],
    ['Code accuracy rate', 'CAR', 'See by objective', `≥ ${BENCHMARKS.car}%`, meaning('Concept criteria met on your final submissions; the independent value is the primary one')],
    ['Hard-level completion rate', 'HLCR', ratio(pri.hlcr), `≥ ${BENCHMARKS.hlcr}%`, meaning(pri.hlcr.d ? `${of(pri.hlcr)} Hard activities attempted were completed independently` : 'Hard activities completed independently; none attempted yet', !pri.hlcr.d && why(na.hlcr, 'No Hard activity attempted in this scope.'), official && ratio(official.hlcr))],
    ['Average retry count', 'ARC', pri.arc.value ?? NA, `≤ ${BENCHMARKS.arc}`, meaning(`Unsuccessful submissions per completed activity (${pri.arc.unsuccessful} on ${pri.arc.completed}); read with the abandonment rate`, pri.arc.value === null && why(na.objectiveLevel, 'No activity completed in this scope.'), official && (official.arc.value ?? NA))],
    ['Reinforcement transfer accuracy', 'RTA', ratio(pri.rta), `≥ ${BENCHMARKS.rta}%`, meaning(pri.rta.d ? `${of(pri.rta)} unseen activities given after reinforcement were completed independently` : 'Unseen activities completed independently after reinforcement; none tried yet', !pri.rta.d && why(na.rta, 'No unseen activity given after reinforcement was tried in this scope.'), official && ratio(official.rta))],
  ]
  const extra = (name: string, value: ReactNode, text: string, reason: string | null): Row => [name, '–', value, '–', meaning(text, value === NA && why(reason))]
  const SUPPLEMENTARY: Row[] = [
    extra('Independent completion rate', ratio(sup.independentCompletion), `${of(sup.independentCompletion)} attempted activities completed without any help`, na.objectiveLevel),
    extra('Guided vs. independent', sup.guidedVsIndependent.length ? `${guiSucc} vs. ${indSucc}` : NA, 'Activities completed with help and without help (per objective in the research data)', na.objectiveLevel),
    extra('Hint dependency', sup.hintDependency.meanHints ?? NA, sup.hintDependency.activities ? `Hints per attempted activity before completing it; highest level ${sup.hintDependency.meanHighestLevel} on average` : 'Hints per attempted activity before completing it', na.objectiveLevel),
    extra('Conceptual understanding', ratio(sup.conceptual.all), 'Correct items in your first completed skill check and quick checks; a skipped item counts as presented', na.conceptual),
    extra('Execution tracing accuracy', ratio(sup.tracing), 'Output lines and memory values you predicted correctly', null),
    extra('Error correction', ratio(sup.errorCorrection.all), 'Errors fixed without help, in seeded-error tasks and in your own code', na.objectiveLevel),
    extra('Performance consistency', sup.consistency.length ? sup.consistency.reduce((t, x) => t + x.distinctIndependent, 0) : NA, `Different activities completed independently, over ${sup.consistency.length} objective${sup.consistency.length === 1 ? '' : 's'}`, na.objectiveLevel),
    extra('Misconception recurrence', ratio({ ...recurAfter, pct: recurAfter.d ? Math.round((recurAfter.n / recurAfter.d) * 100) : null }), 'How often the same mistake came back after reinforcement', null),
    extra('Skill integration', ratio(sup.skillIntegration.all), 'Integrated challenges completed independently', na.challenges),
    extra('Knowledge transfer', sup.knowledgeTransfer.near.d || sup.knowledgeTransfer.far.d ? <>Near: {ratio(sup.knowledgeTransfer.near)}<br />Far: {ratio(sup.knowledgeTransfer.far)}</> : NA, 'Integrated challenges completed independently, by transfer distance', na.challenges),
    extra('Abandonment rate', ratio(sup.abandonment), 'Attempted activities left unfinished; read with ARC and SCR', na.objectiveLevel),
    extra('Functional correctness', ratio(functional), 'Tests passed of tests run (not a proposal indicator)', null),
  ]
  const EVIDENCE: [string, ReactNode, string][] = [
    ['Abandoned activities', ev.attempted ? `${ev.abandoned} of ${ev.attempted}` : NA, ev.abandonmentRate === null ? 'Attempted, not completed, then left' : `${ev.abandonmentRate}% of attempted activities were left unfinished`],
    ['Median response time', ev.medianResponseSec === null ? NA : ev.medianResponseSec < 1 ? 'under 1 s' : `${ev.medianResponseSec} s`, `Visible time before a submission (${ev.timedSubmissions} timed)`],
    ['Identical resubmissions', ev.duplicates, 'Counted once, not as new evidence'],
    ['Progress resets', ev.resets.length, ev.resets.length ? `Last on ${fmtTime(ev.resets.at(-1)!)}` : 'The history has never been reset'],
  ]
  // the Dashboard's next step; its objective's own status is shown, because there is no overall status to report
  const rec = recommend(model, content)
  const recSo = rec.activityId ? content.activities[rec.activityId].objective : rec.objective
  const noData = model.attempts.length === 0 && model.diagnostic.responses.length === 0
  if (noData) {
    return (
      <div className="space-y-8">
        <Header />
        <Panel><EmptyState action={<Link to="/diagnostic" className="btn btn-outline">Start the skill check</Link>}>No data yet. Complete the skill check or any activity and this page fills in, with real numbers from your attempts.</EmptyState></Panel>
        <AdaptiveEvidence model={model} next={rec.route} />
      </div>
    )
  }
  const rows = allHistory ? [...at].reverse() : [...at].reverse().slice(0, 8)
  // the Hints column only when a listed submission used a hint; then a submission without one shows 0
  const showHints = rows.some((a) => a.assistance.hintMax > 0)
  const reset = () => setF(NO_FILTERS)
  // only the filters that differ from their default, in the order of the filter row
  const active = [
    f.module && modTitle(f.module),
    f.objective && `SO ${f.objective}`,
    DIFFICULTIES.find((d) => d[0] === f.difficulty)?.[1],
    LEARNING_MODES.find((m) => m[0] === f.mode)?.[1],
    f.period === 'custom' ? `${f.start || 'the first record'} to ${f.end || 'today'}` : f.period !== 'all' && PERIODS.find((p) => p[0] === f.period)![1],
  ].filter(Boolean)
  const sosOf = (m: string) => content.sequence.filter((so) => content.objectives[so].module === m)
  const applying = (m: string) => sosOf(m).filter((so) => STATUS_RANK[statusOf(model, so)] >= STATUS_RANK.applying).length
  const modRows = pri.scr.filter((r) => !f.module || r.module === f.module)
  // a module with no attempt and no objective at Applying or higher goes on one muted line
  const idle = modRows.filter((r) => !r.all.d && !applying(r.module))
  const busy = modRows.filter((r) => !idle.includes(r))
  // side by side only when the skills list is about as tall as the chart; a short list stacks above it
  const skillsBeside = topErr.length >= 4
  const groups = catalog.modules.map((m) => ({ id: m.id, title: m.title, sos: sosOf(m.id) })).filter((g) => g.sos.length)
  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <Header about={<>
          <p>Computed only from your recorded work: {model.attempts.length} graded submissions, {model.diagnostic.responses.length} skill-check answers and {model.labRuns} lab runs.</p>
          <p>Compiling is never counted as competency. Percentages are indicators from real counts, not validated measures of competency.</p>
          <p>Adaptive evidence shows what happened after each change CForge made. It is not proof that the change caused it: an easier activity is also easier to pass.</p>
          <p>Filters change the three numbers, Activities completed, Skills to work on, the chart, the history and the research indicators. Up next, competency statuses, the competency matrix and the reinforcement and misconception records always cover your whole record. With a filter on, the overall primary values are shown beside the filtered ones.</p>
          <div><p className="font-medium text-ink">Competency statuses</p><Legend /></div>
        </>} />

        <div data-testid="analytics-filters" className="space-y-2">
          <FilterBar f={f} set={setF} reset={reset} clean={active.length === 0} />
          <p className="text-sm" aria-live="polite" data-testid="analytics-scope">{active.length > 0 && <><span className="text-ink-muted">Showing:</span> <span className="font-medium">{active.join(' · ')}</span></>}</p>
          {!bounds && <p role="alert" className="text-sm text-error">The start date is after the end date.</p>}
        </div>
      </div>

      <section aria-label="Summary" className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
        <div className={`${rise ? 'cf-rise ' : ''}flex flex-col items-start gap-2 rounded-[10px] bg-accent-soft p-6`} data-testid="up-next" style={{ '--i': 0 } as CSSProperties}>
          <p className="text-sm font-medium text-accent">Up next</p>
          <p className="text-xl font-semibold leading-snug">{recSo ? `SO ${recSo} ${content.objectives[recSo].title}` : rec.title}</p>
          {recSo && <StatusPill status={statusOf(model, recSo)} />}
          <Link to={rec.route} className="btn btn-primary mt-2 min-h-11">Continue</Link>
        </div>
        {empty ? (
          <div className="cf-panel" data-testid="analytics-empty">
            <EmptyState action={<button className="btn btn-outline min-h-11" onClick={reset}>Reset filters</button>}>{bounds ? 'No recorded work matches these filters. Try a longer time period, another learning mode or difficulty, or reset the filters to see all your work.' : 'Choose a start date on or before the end date.'}</EmptyState>
          </div>
        ) : (
          <dl className={`${rise ? 'cf-rise ' : ''}grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:pt-6`} style={{ '--i': 1 } as CSSProperties}>
            <Stat label="Done on your own" value={sup.independentCompletion.pct === null ? null : `${sup.independentCompletion.pct}%`}>
              {sup.independentCompletion.d ? `${of(sup.independentCompletion)} activities you tried were completed without any help` : 'Activities you complete without any help'}
              {sup.independentCompletion.pct === null && <span className="block">{why(na.objectiveLevel)}</span>}
              {sup.independentCompletion.d > 0 && sup.independentCompletion.d < MIN_RATE && <span className="block">{SMALL}</span>}
            </Stat>
            <Stat label="Average retries" value={pri.arc.value} goal={`Goal: ${BENCHMARKS.arc} or fewer`}>
              Tries that did not pass before each activity you completed
              {official && <span className="block">Overall, all records: {official.arc.value ?? 'not enough data'}</span>}
            </Stat>
            <Stat label="Hints per activity" value={sup.hintDependency.meanHints}>
              Hints you opened for each activity you tried
              {sup.hintDependency.meanHints === null && <span className="block">{why(na.objectiveLevel)}</span>}
            </Stat>
          </dl>
        )}
      </section>

      {!empty && <>
      <Section title="Activities completed" aside={<span className="text-sm text-ink-muted">By module</span>} testId="modules">
        {na.objectiveLevel ? <p className={QUIET}>Not available. {na.objectiveLevel}</p> : <>
          {busy.length > 0 && <ul className="divide-y divide-line border-y border-line">
            {busy.map((r) => {
              const sos = sosOf(r.module)
              const open = applying(r.module)
              const tried = r.all.d
              return (
                <li key={r.module} className="grid items-center gap-x-8 gap-y-2 py-4 lg:grid-cols-[160px_1fr_240px]">
                  <Link to={`/module/${r.module}`} className="flex min-h-11 items-center justify-self-start font-medium hover:underline">{modTitle(r.module)}</Link>
                  {tried ? (
                    <div className="space-y-2">
                      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
                        {r.independent.n > 0 && <span className="bg-ok" style={{ width: `${(r.independent.n / tried) * 100}%` }} />}
                        {r.guided.n > 0 && <span className="bg-warn" style={{ width: `${(r.guided.n / tried) * 100}%` }} />}
                      </div>
                      <p className="flex flex-wrap gap-x-4 text-sm text-ink-muted">
                        <span><Dot className="bg-ok" /><b className="font-semibold text-ink">{r.independent.n}</b> independent</span>
                        <span><Dot className="bg-warn" /><b className="font-semibold text-ink">{r.guided.n}</b> guided</span>
                        <span>of {tried} tried</span>
                      </p>
                    </div>
                  ) : <p className="text-sm text-ink-muted">Not started</p>}
                  <p className="text-sm text-ink-muted"><b className="font-semibold text-ink">{open}</b> of {sos.length} objectives at {STATUS_LABEL.applying} or higher</p>
                </li>
              )
            })}
          </ul>}
          {idle.length > 0 && (
            <p className="text-[15px] text-ink-muted">
              {idle.map((r, k) => <Fragment key={r.module}>{k === 0 ? '' : k === idle.length - 1 ? ' and ' : ', '}<Link to={`/module/${r.module}`} className="inline-flex min-h-11 items-center underline decoration-line-strong underline-offset-4 hover:text-ink">{modTitle(r.module)}</Link></Fragment>)}: not started yet
            </p>
          )}
        </>}
      </Section>

      <div className={skillsBeside ? 'grid items-start gap-8 lg:grid-cols-2' : 'space-y-8'}>
        <Section title="Skills to work on" testId="skills-to-work-on">
          {topErr.length ? (
            <ul className="divide-y divide-line border-y border-line">
              {topErr.map(([s, n]) => {
                const skill = content.subSkills[s]
                return (
                  <li key={s} className="flex items-center justify-between gap-4 py-2">
                    <div className="min-w-0">
                      <p className="font-medium leading-snug first-letter:uppercase">{skill?.label ?? s}</p>
                      <p className="text-sm text-ink-muted">{skill && `SO ${skill.objective}, `}found in {n} submission{n === 1 ? '' : 's'}</p>
                    </div>
                    {skill && <Link to={`/so/${skill.objective}`} className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-accent hover:underline">Practice this<span className="sr-only">: {skill.label}</span></Link>}
                  </li>
                )
              })}
            </ul>
          ) : <p className={QUIET}>{filtered ? 'No diagnosed errors in this scope.' : 'No repeated mistakes so far. Skills that cause errors in your submissions will be listed here.'}</p>}
        </Section>
        <Section title="Passing submissions over time" testId="success-chart">
          <div className={skillsBeside ? '' : 'max-w-4xl'}>
            {series.some((x) => x.i || x.g) ? <SuccessChart series={series} /> : <p className={QUIET}>{filtered ? 'No passing submissions in this scope.' : 'No passing submissions yet. This chart starts with your first one.'}</p>}
          </div>
        </Section>
      </div>
      </>}

      <Section title="Competency matrix" aside={<span className="text-sm text-ink-muted">{content.sequence.length} objectives{filtered && ', whole record, not filtered'}</span>} testId="competency-matrix">
        <div className="cf-panel">
        <Table label="Competency matrix" head={['Objective', 'Status', '>Easy', '>Medium', '>Hard', '>Independent', '>Guided']} groups className="min-w-[640px]">
          {groups.map((g) => {
            const open = openGroups.has(g.id)
            const counts = STATUS_ORDER.map((st) => [st, g.sos.filter((so) => statusOf(model, so) === st).length] as const).filter(([, n]) => n > 0)
            return (
              <Fragment key={g.id}>
                <tbody className="border-t border-line">
                  <tr>
                    <td colSpan={7} className="p-0">
                      <button type="button" aria-expanded={open} aria-controls={`matrix-${g.id}`} onClick={() => toggleGroup(g.id)} className="flex min-h-11 w-full flex-wrap items-center gap-x-3 px-4 py-2 text-left hover:bg-sunken max-sm:sticky max-sm:left-0 max-sm:max-w-[calc(100vw-2rem)]">
                        <Icon name="chevronRight" size={16} className={`shrink-0 text-ink-muted ${open ? 'rotate-90' : ''}`} />
                        <span className="font-semibold text-ink">{g.title}</span>
                        <span className="text-ink-muted">{g.sos.length} objectives · {counts.map(([st, n]) => `${n} ${STATUS_LABEL[st]}`).join(' · ')}</span>
                      </button>
                    </td>
                  </tr>
                </tbody>
                <tbody id={`matrix-${g.id}`} hidden={!open} className="divide-y divide-line border-t border-line">
                  {g.sos.map((so) => {
                    const a = model.attempts.filter((x) => x.objective === so)
                    const r = model.objectives[so]
                    const cell = (d: string) => { const l = a.filter((x) => x.difficulty === d); const p = new Set(l.filter((x) => x.passed).map((x) => x.activityId)).size; return l.length ? `${p} of ${l.length}` : '–' }
                    // a row with nothing recorded is dimmed; its status chip still says Not Assessed in words
                    const blank = !a.length && !r.independentSuccesses && !r.guidedSuccesses
                    return (
                      <tr key={so} data-empty={blank || undefined}>
                        <th scope="row" className="px-4 text-left font-normal"><Link to={`/so/${so}`} className={`relative inline-flex min-h-11 min-w-11 items-center gap-3 hover:underline ${blank ? 'text-ink-faint' : ''}`}><span className="code">{so}</span><span className={`max-sm:sr-only ${blank ? 'text-ink-faint' : 'text-ink-muted'}`}>{content.objectives[so].title}</span></Link></th>
                        <td className={TD}><StatusPill status={statusOf(model, so)} /></td>
                        {[cell('easy'), cell('medium'), cell('hard'), r.independentSuccesses || '–', r.guidedSuccesses || '–'].map((v, k) => <td key={k} className={`${NUM} whitespace-nowrap ${v === '–' ? 'text-ink-muted' : ''}`}>{v}</td>)}
                      </tr>
                    )
                  })}
                </tbody>
              </Fragment>
            )
          })}
        </Table>
        <p className="border-t border-line px-4 py-3 text-sm text-ink-muted">Easy, Medium and Hard show activities passed of submissions made. Independent and Guided count passing submissions.</p>
        </div>
      </Section>

      <AdaptiveEvidence model={model} next={rec.route} filtered={filtered} />

      {!empty && <Section title="Detailed performance history" aside={at.length > 8 ? <button className="-my-3 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline" onClick={() => setAllHistory((v) => !v)}>{allHistory ? 'Show fewer' : `View all ${at.length}`}</button> : undefined} testId="history">
        <div className="cf-panel">{at.length ? (
          <Table label="Detailed performance history" head={['When', 'Activity', 'SO', 'Level', 'Result', ...(showHints ? ['>Hints'] : []), 'Diagnosed sub-skill']} className="min-w-[860px]">
            {rows.map((a) => (
              <tr key={a.eventId}>
                <td className={`${TD} whitespace-nowrap text-ink-muted`}>{fmtTime(a.ts)}</td>
                <td className="px-4"><Link to={`/activity/${a.activityId}`} className="inline-flex min-h-11 items-center hover:underline">{content.activities[a.activityId]?.title}</Link></td>
                <td className={`code ${TD}`}>{a.objective}</td><td className={TD}><DiffBadge d={a.difficulty} /></td>
                <td className={TD}>{a.duplicate ? 'Resubmitted, no change' : a.passed ? (a.independent ? 'Passed · independent' : 'Passed · guided') : 'Not yet'}</td>
                {showHints && <td className={NUM}>{a.assistance.hintMax}</td>}
                <td className={TD}>{a.diagnosis.subSkill ? content.subSkills[a.diagnosis.subSkill]?.label : a.diagnosis.status === 'unidentified' ? 'not identified' : '–'}</td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState>{filtered ? 'No submissions in this scope.' : 'No submissions yet.'}</EmptyState>}</div>
      </Section>}

      <details className="group cf-panel" data-testid="research-indicators">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 rounded-[10px] px-4 [&::-webkit-details-marker]:hidden">
          <Icon name="chevronRight" size={18} className="shrink-0 text-ink-muted group-open:rotate-90" />
          <h2 className="text-lg font-semibold leading-tight">Detailed indicators (for research)</h2>
        </summary>
        <div className="divide-y divide-line border-t border-line">
          {!empty && <>
          <div>
            <Table label="Indicators" head={['Indicator', 'Code', '>Value', '>Benchmark', 'What it means']} className="min-w-[860px]" groups>
              {([['Primary indicators', 'primary-indicators', PRIMARY], ['Supplementary indicators', 'supplementary-indicators', SUPPLEMENTARY]] as const).map(([title, testId, list]) => (
                <tbody key={testId} data-testid={testId} className="divide-y divide-line border-t border-line">
                  <tr className="bg-sunken"><th scope="colgroup" colSpan={5} className="px-4 py-2 text-left font-semibold">{filtered ? `${title} · filtered summary` : title}</th></tr>
                  {list.map(([name, code, value, benchmark, meaning]) => (
                    <tr key={name}>
                      <th scope="row" className="px-4 py-2 text-left font-normal">{name}</th>
                      <td className={`${TD} ${code === '–' ? 'text-ink-muted' : ''}`}>{code}</td>
                      <td className={`${NUM} whitespace-nowrap ${typeof value === 'string' && value.startsWith('See') ? 'text-ink-muted' : 'font-semibold'}`}>{value}</td>
                      <td className={`${NUM} text-ink-muted`}>{benchmark}</td>
                      <td className={`${TD} text-ink-muted`}>{meaning}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </Table>
            <p className="border-t border-line px-4 py-3 text-sm text-ink-muted">Proposal Table 22; benchmarks are provisional.</p>
          </div>

          <div className="grid lg:grid-cols-2 lg:divide-x lg:divide-line">
            <Sub title="Scenario completion rate (SCR), by module" note={`Completed ÷ attempted activities. Independent is the primary value (benchmark ≥ ${BENCHMARKS.scr}%); the gap to guided shows reliance on help.`}>
              {na.objectiveLevel ? <p className={NONE}>Not available. {na.objectiveLevel}</p> : <Table label="Scenario completion rate by module" head={['Module', '>Independent', '>Guided', '>All']} className="min-w-[480px]">
                {pri.scr.filter((r) => !f.module || r.module === f.module).map((r) => <tr key={r.module}><th scope="row" className="px-4 py-2 text-left font-normal">{modTitle(r.module)}</th><td className={NUM}>{ratio(r.independent)}</td><td className={NUM}>{ratio(r.guided)}</td><td className={NUM}>{ratio(r.all)}</td></tr>)}
              </Table>}
            </Sub>
            <Sub title="Code accuracy rate (CAR), by objective" note={`Concept (rubric) criteria met on the final submission of each attempted activity. Tests decide completion and are not counted here, and activities without concept criteria are left out. Independent is the primary value (benchmark ≥ ${BENCHMARKS.car}%).`}>
              {pri.car.length ? (
                <Table label="Code accuracy rate by objective" head={['SO', '>Independent', '>All', '>Activities']}>
                  {pri.car.map((r) => <tr key={r.objective}><th scope="row" className="code px-4 py-2 text-left font-normal">{r.objective}</th><td className={NUM}>{ratio(r.independent)}</td><td className={NUM}>{ratio(r.all)}</td><td className={NUM}>{r.activities}</td></tr>)}
                </Table>
              ) : <p className={NONE}>{na.objectiveLevel ? `Not available. ${na.objectiveLevel}` : filtered ? 'No attempted activities in this scope.' : 'No attempted activities yet.'}</p>}
            </Sub>
          </div>
          <p className="px-4 py-3 text-sm text-ink-muted">Independent means no hint, tutor question, narration or concept reference on the activity, and on prediction tasks no visualizer before passing and no revealed answer. Attempts to correctness equal ARC + 1 on average. These are indicators from real counts, not grades or validated measures.</p>
          </>}

          <div className="grid lg:grid-cols-2 lg:divide-x lg:divide-line">
            <Sub title="Difficulty progression" note="Each dot is one submission. Filled: passed. Hollow: not yet. Amber ring: guided.">
              {at.length ? <div className="px-4 pb-4"><DiffTimeline at={at} /></div> : <p className={NONE}>{filtered ? 'No submissions in this scope.' : 'No submissions yet.'}</p>}
            </Sub>
            <Sub title={filtered ? 'Reinforcement and integration (whole record)' : 'Reinforcement and integration'} aside={<Link to="/path" className="-my-3 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline">Path adjustments</Link>}>
              {model.remediations.length ? (
                <ul className="divide-y divide-line">
                  {[...model.remediations].reverse().slice(0, 4).map((r) => (
                    <li key={r.id} className="space-y-1 px-4 py-3 text-[15px]">
                      <div>“{content.subSkills[r.subSkill]?.label}” <span className="text-sm text-ink-muted">from SO {r.objective}, found in SO {r.originObjective}, started {fmtTime(r.startedAt)}</span></div>
                      <div className="text-sm text-ink-muted">Quick check: {r.stage === 'confirm' ? 'pending' : r.stage === 'slip' ? 'passed (a slip)' : 'not passed (confirmed)'}, reinforcement {r.achieved} of {r.needed}{r.resumeAttempts ? `, resumed ${r.resumeAttempts}×` : ''}{r.outcome ? `, ${r.outcome}` : ''}</div>
                    </li>
                  ))}
                </ul>
              ) : <p className={NONE}>No cross-module reinforcement yet.</p>}
              {integration.length > 0 && <p className="border-t border-line px-4 py-3 text-sm text-ink-muted">{integration.filter((r) => r.stage === 'done').length} of {integration.length} resumed challenges confirmed integrated competency.</p>}
            </Sub>
          </div>

          <div data-testid="evidence-records">
            <Sub title="Evidence records" note={filtered ? 'Recorded for research; never changes a status. The first three rows cover the selected scope.' : 'Recorded for research; never changes a status.'}>
              <Table label="Evidence records" head={['Record', '>Value', 'What it means']} className="min-w-[560px]">
                {EVIDENCE.map(([name, value, meaning]) => <tr key={name}><th scope="row" className="px-4 py-2 text-left font-normal">{name}</th><td className={`${NUM} font-semibold`}>{value}</td><td className={`${TD} text-ink-muted`}>{meaning}</td></tr>)}
              </Table>
            </Sub>
            <Sub title={filtered ? 'Misconception records (whole record)' : 'Misconception records'} note="Suspected after a first sign, probable when it recurs in the same objective, supported when a quick check confirms it, resolved after reinforcement and a success on an activity you had not seen. These rules are proposed by the team and still to be confirmed.">
              {ev.misconceptions.length ? (
                <Table label="Misconception records" head={['Signature', 'SO', 'State', '>Times seen', 'Last seen']} className="min-w-[640px]">
                  {ev.misconceptions.map((r) => <tr key={`${r.objective}|${r.signature}`}><th scope="row" className="px-4 py-2 text-left font-normal">{signatureLabel(r.signature)}</th><td className={`code ${TD}`}>{r.objective}</td><td className={TD}>{MC_STATE[r.state]}</td><td className={NUM}>{r.occurrences}</td><td className={`${TD} whitespace-nowrap text-ink-muted`}>{fmtTime(r.lastAt)}</td></tr>)}
                </Table>
              ) : <p className={NONE}>No misconception signs recorded yet.</p>}
            </Sub>
          </div>
        </div>
      </details>
    </div>
  )
}

/** The one table style: it scrolls sideways inside its card on a narrow screen, never up and down. A head starting with ">" is a number column; with `groups` the children are its own tbody elements. */
function Table({ label, head, groups, className = '', children }: { label: string; head: string[]; groups?: boolean; className?: string; children: ReactNode }) {
  // on a narrow screen the right-hand columns sit outside the box: say so until the student has scrolled to them
  const box = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const el = box.current!
    const check = () => setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    ro.observe(el.firstElementChild!)
    el.addEventListener('scroll', check, { passive: true })
    return () => { ro.disconnect(); el.removeEventListener('scroll', check) }
  }, [])
  return (
    <>
      {more && <p className="px-4 pb-2 pt-3 text-sm text-ink-muted" data-testid="scroll-hint">Scroll sideways for more columns →</p>}
      <div className="relative">
        <div ref={box} className="overflow-x-auto rounded-[9px]" role="region" aria-label={label} tabIndex={0}>
          <table className={`w-full text-sm ${className}`}>
            <thead><tr>{head.map((h) => <th key={h} scope="col" className={`bg-surface px-4 py-2 font-medium text-ink-muted shadow-[inset_0_-1px_0_var(--line)] ${h[0] === '>' ? 'text-right' : 'text-left'}`}>{h.replace('>', '')}</th>)}</tr></thead>
            {groups ? children : <tbody className="divide-y divide-line">{children}</tbody>}
          </table>
        </div>
        {more && <div aria-hidden className="pointer-events-none absolute bottom-0 right-0 top-0 w-10 rounded-r-[9px] bg-gradient-to-l from-surface to-transparent" />}
      </div>
    </>
  )
}

/** A titled part of the research section. */
function Sub({ title, note, aside, children }: { title: string; note?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-4 px-4 pt-4"><h3 className="text-[15px] font-semibold">{title}</h3>{aside}</div>
      {note && <p className="max-w-[75ch] px-4 pb-2 pt-1 text-sm text-ink-muted">{note}</p>}
      {children}
    </div>
  )
}

/** Page title with one short line; what the numbers are built from sits behind the info button. */
/** Each change CForge made to the student's work, grouped by objective, with the result on that objective before and
 *  after; then the first and the last 10 graded submissions. Always the whole record (like the competency matrix), never
 *  filtered. The words and groups come from evidenceView.ts; the numbers from evidence.ts, unchanged. */
function AdaptiveEvidence({ model, next, filtered }: { model: LearnerModel; next: string; filtered?: boolean }) {
  const content = useApp((s) => s.content)!
  const [all, setAll] = useState(false)
  const changes = adaptiveChanges(model.decisions, model.attempts)
  const groups = groupByObjective(changes)
  const shown = all ? groups : groups.slice(0, GROUPS_SHOWN)
  const el = earlyLate(model.attempts)
  const graded = model.attempts.filter((a) => !a.duplicate).length
  if (!changes.length) return (
    <Section title="Adaptive evidence" testId="adaptive-evidence">
      <p className={QUIET}>No changes yet. When CForge changes your work after a mistake or a success, each change shows here with its reason and your results before and after.</p>
      <Link to={next} className="inline-flex min-h-11 items-center font-medium text-accent hover:underline">Continue to your next step</Link>
    </Section>
  )
  return (
    <Section title="Adaptive evidence" aside={filtered ? <span className="text-sm text-ink-muted">Whole record, not filtered</span> : undefined} testId="adaptive-evidence">
      <div className="max-w-[70ch] space-y-8">
        <p className="font-medium" data-testid="adaptive-summary">{summary(changes)}</p>
        <div>
          <div className="mb-2 flex items-baseline justify-between gap-4">
            <h3 className="text-base font-semibold">Changes CForge made</h3>
            {groups.length > GROUPS_SHOWN && <button type="button" className="-my-3 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline" onClick={() => setAll((v) => !v)}>{all ? `Show the latest ${GROUPS_SHOWN} objectives` : `Show all ${groups.length} objectives`}</button>}
          </div>
          <div className="space-y-4" data-testid="adaptive-changes">
            {shown.map((g) => (
              <div key={g.objective} data-testid="adaptive-group">
                <h4 className="text-sm">
                  <Link to={`/so/${g.objective}`} className="flex min-h-11 items-center gap-2 font-medium hover:underline"><span className="code shrink-0 whitespace-nowrap">SO {g.objective}</span><span>{content.objectives[g.objective]?.title}</span></Link>
                </h4>
                <ol className="ml-1 border-l border-line">
                  {g.changes.map((c) => <ChangeRow key={`${c.ts}|${c.objective}`} c={c} decisions={model.decisions} />)}
                </ol>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h3 className="mb-2 text-base font-semibold">First 10 and last 10 submissions</h3>
          {el ? (
            <ul className="divide-y divide-line border-y border-line text-sm" data-testid="early-late">
              {([['Passed', 'passed'], ['Passed on the first try', 'firstTry'], ['Used a hint', 'hints']] as const).map(([name, k]) => (
                <li key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
                  <span>{name}</span>
                  <span className="ml-auto tabular-nums">
                    {of10(el.early[k])} <span aria-hidden>→</span><span className="sr-only">, then</span> {of10(el.late[k])}
                    <span className="ml-4 inline-block min-w-[5.5rem] text-right font-medium"><span className="sr-only">Change: </span>{delta(el.early[k], el.late[k])}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="space-y-2 text-sm" data-testid="early-late-progress">
              <p className="tabular-nums">{graded} of {MIN_EARLY_LATE} submissions</p>
              <div role="progressbar" aria-label="Graded submissions toward the comparison" aria-valuemin={0} aria-valuemax={MIN_EARLY_LATE} aria-valuenow={graded} className="h-2 overflow-hidden rounded-full bg-sunken">
                <div className="h-full rounded-full bg-ink-muted" style={{ width: `${Math.min(100, (graded / MIN_EARLY_LATE) * 100)}%` }} />
              </div>
              <p className="text-ink-muted">The comparison starts at {MIN_EARLY_LATE} graded submissions.</p>
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}

const GROUPS_SHOWN = 4
const of10 = (c: Count) => `${c.n} of ${c.d}`

/** One change on the timeline: its types and rules, the date, one plain line per type, before and after, the result. */
function ChangeRow({ c, decisions }: { c: Change; decisions: LearnerModel['decisions'] }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const parts = partsOf(c, decisions)
  const result = outcome(c)
  return (
    <li className="relative space-y-1 py-3 pl-6" data-testid="adaptive-change">
      <span aria-hidden className="absolute -left-1 top-5 h-2 w-2 rounded-full border border-line-strong bg-canvas" />
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium text-ink-muted">{parts.map((p) => (p.rule ? `${p.label} (${p.rule})` : p.label)).join(', ')}</p>
        <p className="text-xs text-ink-faint">{fmtTime(c.ts)}</p>
      </div>
      <div className="space-y-1">{parts.map((p) => <p key={p.kind}>{shortLine(p, c)}</p>)}</div>
      {c.harder ? (
        <div className="space-y-1 text-sm">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Side label={c.harder.from ? `Before, at ${LEVEL[c.harder.from]}` : 'Before'} count={c.before} />
            <Side label={c.harder.to ? `After, at ${LEVEL[c.harder.to]}` : 'After'} count={c.harder.after} />
          </p>
          <p className="text-ink-muted">New, harder level. A lower pass rate at first is expected.</p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1"><Side label="Later at this level" count={c.harder.later} /><Result r={result} /></p>
        </div>
      ) : isMove(result) ? (
        <p className="text-sm"><Result r={result} /></p>
      ) : (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <Side label="Before" count={c.before} />
          <Side label="After" count={c.after} />
          <Result r={result} />
        </p>
      )}
      <button type="button" aria-expanded={open} aria-controls={id} className="-my-3 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline" onClick={() => setOpen((v) => !v)}>
        {open ? 'Hide full reason' : 'Show full reason'}
      </button>
      {open && <ul id={id} className="space-y-1 pt-2 text-sm text-ink-muted">{parts.flatMap((p) => p.reasons).map((r) => <li key={r}>{r}</li>)}</ul>}
    </li>
  )
}

/** One side of a before/after: dots for how many passed (not their order), then the counts in words. */
function Side({ label, count }: { label: string; count: Count | null }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-ink-muted">{label}:</span>
      {count ? (
        <>
          <span aria-hidden className="inline-flex gap-1">
            {Array.from({ length: count.d }, (_, i) => <span key={i} className={`h-2 w-2 rounded-full ${i < count.n ? 'bg-ink' : 'border border-line-strong'}`} />)}
          </span>
          <span className="font-medium tabular-nums">{count.n} of {count.d} passed</span>
        </>
      ) : <span className="text-ink-muted">Not enough data</span>}
    </span>
  )
}

function Result({ r }: { r: Outcome }) {
  return <span className={r === 'too_early' ? 'text-ink-muted' : 'font-medium'} data-testid="adaptive-result">{OUTCOME_LABEL[r]}</span>
}

function Header({ about }: { about?: ReactNode }) {
  return (
    <header>
      <div className="flex items-center gap-1">
        <h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.01em]">Learning Analytics</h1>
        {about && (
          <Popover.Root>
            <Popover.Trigger asChild><button className="btn btn-ghost min-h-11 w-11 px-0" aria-label="About these numbers"><Icon name="info" size={18} /></button></Popover.Trigger>
            <Popover.Portal>
              <Popover.Content sideOffset={4} collisionPadding={16} aria-label="About these numbers" className="z-[60] w-96 max-w-[calc(100vw-2rem)] space-y-3 rounded-md border border-line-strong bg-surface p-4 text-sm shadow-[var(--shadow-overlay)]">{about}</Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </div>
      <p className="text-[15px] text-ink-muted">Based on your submissions, skill checks and lab runs.</p>
    </header>
  )
}

/** One number of the summary strip: label, the number in tabular figures, one plain line, and a goal when a benchmark exists. */
function Stat({ label, value, goal, children }: { label: string; value: string | number | null; goal?: string; children: ReactNode }) {
  return (
    <div className="py-4 first:pt-0 last:pb-0 sm:px-6 sm:py-0 sm:first:pl-0 sm:last:pr-0">
      <dt className="text-sm text-ink-muted">{label}</dt>
      {value === null ? <dd className="my-2 text-[15px] text-ink-muted">Not enough data</dd> : <dd className="my-1 text-[1.75rem] font-semibold leading-tight tabular-nums">{value}</dd>}
      <dd className="text-sm text-ink-muted">{children}</dd>
      {goal && <dd className="mt-1 text-sm text-ink-faint">{goal}</dd>}
    </div>
  )
}

const Dot = ({ className }: { className: string }) => <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${className}`} aria-hidden />

/** Whole-number axis ticks from 0 to the first one at or above `max`, at most about `count` steps. */
function ticks(max: number, count: number) {
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => max / s <= count) ?? 1000
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, k) => k * step)
}

/** Charts are drawn at the width they have, so their text keeps its size on a phone. */
function useWidth() {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(480)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)))
    ro.observe(box.current!)
    return () => ro.disconnect()
  }, [])
  return [box, w] as const
}

const NO_HELP = 'No passing tries used help yet'
const NO_SOLO = 'No passing tries without help yet'

/** Passing submissions so far, after each submission. The lines differ by dash and end marker, not only by colour. */
function SuccessChart({ series }: { series: { i: number; g: number }[] }) {
  const [box, W] = useWidth()
  const H = 232, L = 36, R = 32, T = 12, B = 44
  const points = [{ i: 0, g: 0 }, ...series]
  const last = points.at(-1)!
  const yTicks = ticks(Math.max(last.i, last.g), 4), xTicks = ticks(series.length, 5).filter((k) => k <= series.length)
  const X = (k: number) => L + (k / series.length) * (W - L - R)
  const Y = (v: number) => H - B - (v / yTicks.at(-1)!) * (H - T - B)
  const path = (key: 'i' | 'g') => points.map((p, k) => `${k ? 'L' : 'M'}${X(k)},${Y(p[key])}`).join(' ')
  // keep the two end values apart when the lines end close together
  const close = last.i > 0 && last.g > 0 && Math.abs(Y(last.i) - Y(last.g)) < 16
  const nudge = (key: 'i' | 'g') => (close ? (last[key] > last[key === 'i' ? 'g' : 'i'] || (last.i === last.g && key === 'i') ? -8 : 8) : 0)
  const end = W - R
  return (
    <div className="space-y-2">
      <p className="flex min-h-6 flex-wrap gap-x-6 text-sm text-ink-muted">
        {last.i > 0 ? <Key className="stroke-ok" label="Independent" /> : <span>{NO_SOLO}</span>}
        {last.g > 0 ? <Key className="stroke-warn" dash label="Guided" /> : <span>{NO_HELP}</span>}
      </p>
      <div ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={`Passing submissions after ${series.length} submission${series.length === 1 ? '' : 's'}: ${last.i} independent, ${last.g} guided. ${last.i ? '' : `${NO_SOLO}. `}${last.g ? '' : `${NO_HELP}. `}The numbers are in the table below.`}>
          <g className="fill-ink-muted text-xs">
            {yTicks.map((v) => <g key={v}><line x1={L} x2={end} y1={Y(v)} y2={Y(v)} className={v ? 'stroke-line' : 'stroke-line-strong'} /><text x={L - 8} y={Y(v) + 4} textAnchor="end">{v}</text></g>)}
            {xTicks.map((k) => <text key={k} x={X(k)} y={H - B + 18} textAnchor="middle">{k}</text>)}
            <text x={(L + end) / 2} y={H - 6} textAnchor="middle">Submissions</text>
            <text transform={`translate(10 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle">Passed</text>
          </g>
          {last.g > 0 && <>
            <path d={path('g')} fill="none" strokeWidth={2} strokeDasharray="5 4" className="stroke-warn" />
            <rect x={end - 4} y={Y(last.g) - 4} width={8} height={8} strokeWidth={2} className="fill-warn stroke-surface" />
            <text x={end + 8} y={Y(last.g) + 4 + nudge('g')} className="fill-ink text-sm font-semibold">{last.g}</text>
          </>}
          {last.i > 0 && <>
            <path d={path('i')} fill="none" strokeWidth={2} className="stroke-ok" />
            <circle cx={end} cy={Y(last.i)} r={5} strokeWidth={2} className="fill-ok stroke-surface" />
            <text x={end + 8} y={Y(last.i) + 4 + nudge('i')} className="fill-ink text-sm font-semibold">{last.i}</text>
          </>}
        </svg>
      </div>
      <p id="chart-note" className="text-sm text-ink-muted">Each passing try counts on its own. An activity counts as guided if you used help on any try, so these numbers can differ from Activities completed.</p>
      <details className="group">
        <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-accent hover:underline"><Icon name="chevronRight" size={16} className="group-open:rotate-90" />Show the numbers</summary>
        <div role="region" aria-label="Passing submissions, as a table" aria-describedby="chart-note">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="text-ink-muted"><tr className="border-b border-line"><th scope="col" className="py-2 pr-4 font-medium">After submission</th><th scope="col" className="py-2 pr-4 font-medium">Independent</th><th scope="col" className="py-2 pr-4 font-medium">Guided</th></tr></thead>
            <tbody className="divide-y divide-line">{series.map((p, k) => <tr key={k}><th scope="row" className="py-1 pr-4 font-normal">{k + 1}</th><td className="py-1 pr-4">{p.i}</td><td className="py-1 pr-4">{p.g}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

function Key({ className, dash, label }: { className: string; dash?: boolean; label: string }) {
  return <span className="inline-flex items-center gap-2"><svg width={24} height={8} aria-hidden><line x1={0} x2={24} y1={4} y2={4} strokeWidth={2} strokeDasharray={dash ? '5 4' : undefined} className={className} /></svg>{label}</span>
}

function DiffTimeline({ at }: { at: AttemptView[] }) {
  const content = useApp((x) => x.content!)
  const [box, W] = useWidth()
  const H = 130, P = 30, L = 64
  const X = (k: number) => L + (k / Math.max(1, at.length - 1)) * (W - L - 12)
  const Y = (d: string) => (d === 'easy' ? H - P : d === 'medium' ? H / 2 : P)
  return (
    <div ref={box}><svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="Difficulty of each submission over time. The performance history table lists every submission with its level.">
      {['hard', 'medium', 'easy'].map((d) => <g key={d}><line x1={L - 8} x2={W} y1={Y(d)} y2={Y(d)} className="stroke-line" /><text x={0} y={Y(d) + 4} className="fill-ink-muted text-xs capitalize">{d}</text></g>)}
      <path d={at.map((a, k) => `${k ? 'L' : 'M'}${X(k)},${Y(a.difficulty)}`).join(' ')} fill="none" className="stroke-line-strong" />
      {at.map((a, k) => <circle key={a.eventId} cx={X(k)} cy={Y(a.difficulty)} r={4.5} className={a.passed ? 'fill-ok' : 'fill-surface stroke-error'} strokeWidth={a.passed || a.guided ? 2.5 : 2} stroke={a.guided ? 'var(--warn)' : undefined}><title>{`${content.activities[a.activityId]?.title} (SO ${a.objective}) ${a.passed ? (a.independent ? 'passed independently' : 'passed with help') : 'not yet'}`}</title></circle>)}
    </svg></div>
  )
}

/** FR-LA-03: the five filters in one compact row, with Reset beside them. The objectives offered follow the chosen module, in
 *  the instructional sequence. */
function FilterBar({ f, set, reset, clean }: { f: Filters; set: (f: Filters) => void; reset: () => void; clean: boolean }) {
  const catalog = useApp((s) => s.catalog)!
  const content = useApp((s) => s.content)!
  const inModule = (o: string, m: string) => !m || content.objectives[o as ObjectiveId]?.module === m
  const uid = useId()
  // a label linked by id, not wrapped around the control: the accessible name is then the label alone, without the options
  const box = (label: string, control: (id: string) => ReactNode) => <div className="flex min-w-0 flex-col gap-1"><label htmlFor={`${uid}${label}`} className="text-sm text-ink-muted">{label}</label>{control(`${uid}${label}`)}</div>
  const field = (label: string, value: string, change: (v: string) => void, options: [string, string][], width = 'sm:max-w-[11rem]') => box(label, (id) =>
    <select id={id} className={`input min-h-11 sm:w-auto ${width}`} value={value} onChange={(e) => change(e.target.value)}>
      {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>)
  return (
    <div className="grid grid-cols-2 items-end gap-x-4 gap-y-2 sm:flex sm:flex-wrap">
      {field('Module', f.module, (v) => set({ ...f, module: v, objective: inModule(f.objective, v) ? f.objective : '' }), [['', 'All Modules'], ...catalog.modules.map((m): [string, string] => [m.id, m.title])])}
      {field('Objective', f.objective, (v) => set({ ...f, objective: v }), [['', 'All Objectives'], ...content.sequence.filter((o) => inModule(o, f.module)).map((o): [string, string] => [o, `SO ${o} · ${content.objectives[o].title}`])], 'sm:max-w-[15rem]')}
      {field('Difficulty', f.difficulty, (v) => set({ ...f, difficulty: v }), [['', 'All Difficulties'], ...DIFFICULTIES])}
      {field('Mode', f.mode, (v) => set({ ...f, mode: v }), [['', 'All Learning Modes'], ...LEARNING_MODES], 'sm:max-w-[15rem]')}
      {field('Time', f.period, (v) => set({ ...f, period: v as Period }), PERIODS)}
      {f.period === 'custom' && <>
        {box('From', (id) => <input id={id} type="date" className="input min-h-11 sm:!w-auto" value={f.start} max={f.end || undefined} onChange={(e) => set({ ...f, start: e.target.value })} />)}
        {box('To', (id) => <input id={id} type="date" className="input min-h-11 sm:!w-auto" value={f.end} min={f.start || undefined} onChange={(e) => set({ ...f, end: e.target.value })} />)}
      </>}
      <button type="button" className="btn btn-ghost min-h-11 justify-self-start" aria-label="Reset filters" onClick={reset} disabled={clean}>Reset</button>
    </div>
  )
}
