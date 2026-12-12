import type { ReactNode } from 'react'
import { Mark } from '../components/icons'
import { useApp } from '../state/store'
import { STATUS_LABEL, STATUS_RANK, isUnlocked, overall, recommend, statusOf } from '../adaptive'
import type { CompetencyStatus, ObjectiveId } from '../services/api/types'
import { DiffBadge, Link, Notice, STATUS_DOT, fmtTime } from '../components/primitives'
import { LockNote, PageHeader, RemediationSteps, STATUS_VAR, Section, StatusPill } from '../components/ui'

export const STATUS_ORDER: CompetencyStatus[] = ['not_assessed', 'needs_development', 'developing', 'applying', 'demonstrated', 'needs_reinforcement']
const OPEN = 'Applying Independently or higher'

/** Non-zero status counts for a set of objectives, in status order. */
function countStatuses(statuses: CompetencyStatus[]) {
  return STATUS_ORDER.map((st) => ({ st, n: statuses.filter((x) => x === st).length })).filter((x) => x.n > 0)
}

/** A bar of real counts (objectives per status), always followed by the words. */
function StatusBar({ counts, total }: { counts: { st: CompetencyStatus; n: number }[]; total: number }) {
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-sunken" aria-hidden>
      {counts.map((c) => <span key={c.st} style={{ width: `${(c.n / total) * 100}%`, background: STATUS_VAR[c.st] }} />)}
    </div>
  )
}
function StatusCounts({ counts, testId, column }: { counts: { st: CompetencyStatus; n: number }[]; testId?: string; column?: boolean }) {
  return (
    <ul className={`flex gap-x-4 gap-y-1 text-sm text-ink-muted ${column ? 'flex-col' : 'flex-wrap'}`} data-testid={testId}>
      {counts.map((c) => (
        <li key={c.st} className="flex items-center gap-1.5">
          <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[c.st]}`} aria-hidden />
          <b className="font-semibold text-ink">{c.n}</b> {STATUS_LABEL[c.st]}
        </li>
      ))}
    </ul>
  )
}
// 44px tall link; -my-3 keeps the heading row's height
const ViewAll = ({ to, what }: { to: string; what: string }) => <Link to={to} className="-my-3 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline">View all<span className="sr-only"> {what}</span></Link>

export default function Dashboard() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const student = useApp((s) => s.student)!
  const formal = useApp((s) => s.formal)
  const o = overall(model, content)
  const rec = recommend(model, content)
  const rem = model.remediation
  const isNew = model.attempts.length === 0 && !model.diagnostic.done
  const skillLabel = (id: string) => content.subSkills[id]?.label ?? id

  const statuses = content.sequence.map((so) => statusOf(model, so))
  const atOpen = statuses.filter((st) => STATUS_RANK[st] >= 3).length
  const inProgress = statuses.filter((st) => st !== 'not_assessed' && st !== 'demonstrated').length
  const recSo: ObjectiveId | undefined = rec.activityId ? content.activities[rec.activityId].objective : rec.objective
  const stage = recSo ? catalog.modules.findIndex((m) => m.id === content.objectives[recSo].module) + 1 : 0

  // weak sub-skills, grouped under the objective that owns them
  const weakSkills = Object.values(model.subSkills).filter((s) => s.status === 'weak' || s.status === 'reinforcing')
  const weakBy = (so: ObjectiveId) => weakSkills.filter((s) => content.subSkills[s.id]?.objective === so)
  const attention = content.sequence.filter((so) => {
    const st = statusOf(model, so)
    return st === 'needs_development' || st === 'needs_reinforcement' || weakBy(so).length > 0
  })
  const because = !rem && rec.objective ? weakBy(rec.objective).map((s) => skillLabel(s.id)) : []
  const allRecent = [...model.attempts].reverse()
  // two columns only when both lists are long enough to balance (same number of rows); otherwise stack, so no column is left half empty
  const both = attention.length >= 3 && allRecent.length >= 3
  const recent = allRecent.slice(0, both ? Math.min(4, attention.length) : 4)

  const attentionPanel = (
    <Section title="Needs attention" aside={<ViewAll to="/path" what="skills that need attention" />}>
      <ul className="divide-y divide-line border-y border-line">
        {attention.slice(0, 4).map((so) => {
          const st = statusOf(model, so)
          const sharp = st === 'demonstrated' // engine data is unchanged; only the wording is softer
          const weak = weakBy(so)
          return (
            <li key={so} className="py-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <Link to={`/so/${so}`} className="inline-flex min-h-11 min-w-0 items-center font-medium hover:underline">SO {so} {content.objectives[so].title}</Link>
                {sharp ? <span className="text-sm text-ink-muted">{STATUS_LABEL.demonstrated}, {weak.length} sub-skill{weak.length === 1 ? '' : 's'} to keep sharp</span> : <StatusPill status={st} />}
              </div>
              <p className="text-sm text-ink-muted">
                {weak.length
                  ? <>{sharp ? 'To keep sharp' : 'Weak sub-skill'}: <span className="text-ink">{weak.map((s) => skillLabel(s.id)).join(', ')}</span>{weak.some((s) => s.status === 'reinforcing') ? ' (being reinforced)' : ''}</>
                  : `Not yet at ${OPEN}`}
              </p>
            </li>
          )
        })}
      </ul>
    </Section>
  )
  const recentPanel = (
    <Section title="Recent activity" aside={<ViewAll to="/analytics" what="recent activity" />}>
      <ul className="divide-y divide-line border-y border-line">
        {recent.map((a) => (
          <li key={a.eventId} className="py-2">
            <div className="flex items-center justify-between gap-3">
              <Link to={`/activity/${a.activityId}`} className="flex min-h-11 min-w-0 items-center font-medium hover:underline"><span className="truncate">{content.activities[a.activityId]?.title}</span></Link>
              <span className="shrink-0 whitespace-nowrap text-sm text-ink-muted">{fmtTime(a.ts)}</span>
            </div>
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink-muted">
              <span className={a.passed ? 'text-ok' : 'text-error'}><Mark ok={a.passed} />{a.passed ? (a.independent ? 'Passed on your own' : 'Passed with help') : 'Not yet'}</span>
              <span>SO {a.objective}</span>
            </p>
          </li>
        ))}
      </ul>
    </Section>
  )

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome${isNew ? '' : ' back'}, ${student.displayName}`}
        summary={isNew
          ? 'You are starting with a brand-new profile. The skill check shows what you already know, so you start in the right place.'
          : `${stage ? `You are in stage ${stage} of ${catalog.modules.length}, ${catalog.modules[stage - 1].title}. ` : ''}${atOpen} of ${o.objectives} objectives at ${OPEN}.`}
      />
      {formal && formal.status !== 'expired' && (
        <div data-testid="formal-notice">
          <Notice tone="amber" title="A formal assessment is open for you">
            {formal.status === 'not_yet_open' ? `It opens at ${fmtTime(formal.validFrom)}.` : `Open until ${fmtTime(formal.expiresAt)}.`}{' '}
            <Link to="/formal" className="font-medium underline">See the details</Link>
          </Notice>
        </div>
      )}

      {/* the one next-step block, with the one main action */}
      <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-[10px] bg-accent-soft p-6" aria-label="Your next step">
        <div className="min-w-0 max-w-3xl space-y-1.5">
          <p className="text-sm font-medium text-accent">Your next step</p>
          <h2 className="text-xl font-semibold leading-tight" data-testid="rec-title">{rec.title}</h2>
          {recSo && rec.activityId && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
              <span>SO {recSo} {content.objectives[recSo].title}</span>
              <StatusPill status={statusOf(model, recSo)} />
              <DiffBadge d={content.activities[rec.activityId].difficulty} />
            </div>
          )}
          {because.length > 0 && <p className="text-[15px]">Because “{because.join('”, “')}” {because.length === 1 ? 'is' : 'are'} weak.</p>}
          <p className="text-[15px] text-ink-muted" data-testid="rec-reason">{rec.reason}</p>
          {rem && (
            <>
              <div className="pt-1"><RemediationSteps stage={rem.stage} /></div>
              <p className="text-sm text-ink-muted">Progress is paused until “{skillLabel(rem.subSkill)}” is developed. Objectives that build on it stay locked, and your challenge “{content.activities[rem.originActivityId]?.title}” is saved.</p>
            </>
          )}
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <Link to={rec.route} className="btn btn-primary">{rec.action}</Link>
          {isNew && <Link to="/so/1.1" className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline">Skip and start SO 1.1</Link>}
        </div>
      </section>

      {/* overview: counts only, never one overall score */}
      <section aria-label="Overview" className="space-y-4">
        <dl className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <Count label="Objectives at Demonstrated Competency" testId="stat-objectives">{o.demonstrated} / {o.objectives}</Count>
          <Count label="Activities passed" testId="stat-activities">{o.completed} / {o.total}</Count>
          <Count label="Objectives in progress">{inProgress}</Count>
        </dl>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-3">
          <span className="text-sm text-ink-muted">Your {o.objectives} objectives</span>
          <StatusCounts counts={countStatuses(statuses)} testId="status-summary" />
        </div>
      </section>

      <Section title="Your skills by module" aside={<ViewAll to="/path" what="skills by module" />}>
        <ul className="grid divide-y divide-line border-y border-line md:grid-cols-3 md:divide-x md:divide-y-0">
          {catalog.modules.map((m, i) => {
            const objs = content.sequence.filter((x) => content.objectives[x].module === m.id)
            const sts = objs.map((x) => statusOf(model, x))
            const done = sts.filter((st) => STATUS_RANK[st] >= 3).length
            const open = objs.some((x) => isUnlocked(model, content, x))
            return (
              <li key={m.id} className="flex flex-col gap-3 py-5 md:px-6 md:first:pl-0 md:last:pr-0">
                <div className="flex flex-col items-start">
                  <div className="text-sm text-ink-muted">Stage {i + 1}</div>
                  <Link to={`/module/${m.id}`} className="-my-2 inline-flex min-h-11 items-center text-lg font-semibold hover:underline">{m.title}</Link>
                </div>
                <StatusBar counts={countStatuses(sts)} total={objs.length} />
                <StatusCounts counts={countStatuses(sts)} column />
                <div className="mt-auto border-t border-line pt-3 text-sm text-ink-muted" data-testid={`module-${m.id}-state`}>
                  {open ? <><b className="font-semibold text-ink">{done}</b> of {objs.length} at {OPEN}</> : <LockNote so={objs[0]} />}
                </div>
              </li>
            )
          })}
        </ul>
      </Section>

      {attention.length === 0 && recent.length === 0 ? (
        <p className="text-[15px] text-ink-muted">Your checked work, and any skill that needs attention, will appear here once you start.</p>
      ) : (
        <div className={both ? 'grid gap-8 lg:grid-cols-2' : 'space-y-8'}>
          {attention.length > 0 ? attentionPanel : <p className="text-[15px] text-ink-muted">Nothing needs attention right now. Weak sub-skills found in your work will be listed here.</p>}
          {recent.length > 0 ? recentPanel : <p className="text-[15px] text-ink-muted">Your checked work will appear here.</p>}
        </div>
      )}
    </div>
  )
}

/** One number in the overview strip, as Learning Analytics shows its numbers: label, then the number, no box. */
function Count({ label, testId, children }: { label: string; testId?: string; children: ReactNode }) {
  return (
    <div className="py-4 first:pt-0 last:pb-0 sm:px-6 sm:py-0 sm:first:pl-0 sm:last:pr-0">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="mt-1 text-[1.75rem] font-semibold leading-tight tabular-nums" data-testid={testId}>{children}</dd>
    </div>
  )
}

export function Legend() {
  return (
    <div className="flex flex-wrap gap-3 pt-1 text-sm text-ink-muted">
      {STATUS_ORDER.map((st) => <span key={st} className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${STATUS_DOT[st]}`} aria-hidden />{STATUS_LABEL[st]}</span>)}
    </div>
  )
}

export function Stat({ label, value, sub, testId }: { label: string; value: string; sub?: string; testId?: string }) {
  return (
    <div className="rounded-md border border-line bg-sunken p-3">
      <div className="text-sm text-ink-muted">{label}</div>
      <div className="text-xl font-semibold" data-testid={testId}>{value}</div>
      {sub && <div className="text-sm text-ink-muted">{sub}</div>}
    </div>
  )
}
