import { useApp } from '../state/store'
import { STATUS_LABEL, STATUS_RANK, indicators, isUnlocked, learningPath, lockReason, missingPrereqs, overall, recommend, reinforcementPath, statusOf } from '../adaptive'
import type { CompetencyStatus, ObjectiveId } from '../services/api/types'
import { DiffBadge, Link, Notice, Pill, STATUS_DOT, fmtTime } from '../components/primitives'
import { EmptyState, PageHeader, Panel, ProgressRing, STATUS_VAR, StatusPill, TryPill } from '../components/ui'

export const STATUS_ORDER: CompetencyStatus[] = ['not_assessed', 'needs_development', 'developing', 'applying', 'demonstrated', 'needs_reinforcement']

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
function StatusCounts({ counts, testId }: { counts: { st: CompetencyStatus; n: number }[]; testId?: string }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted" data-testid={testId}>
      {counts.map((c) => (
        <li key={c.st} className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${STATUS_DOT[c.st]}`} aria-hidden />
          <b className="font-semibold text-ink">{c.n}</b> {STATUS_LABEL[c.st]}
        </li>
      ))}
    </ul>
  )
}

export default function Dashboard() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const student = useApp((s) => s.student)!
  const o = overall(model, content)
  const rec = recommend(model, content)
  const ind = indicators(model, content)
  const path = learningPath(model, content)
  const rem = model.remediation
  const isNew = model.attempts.length === 0 && !model.diagnostic.done
  const skillLabel = (id: string) => content.subSkills[id]?.label ?? id

  // weak sub-skills, grouped under the objective that owns them
  const weakSkills = Object.values(model.subSkills).filter((s) => s.status === 'weak' || s.status === 'reinforcing')
  const weakBy = (so: ObjectiveId) => weakSkills.filter((s) => content.subSkills[s.id]?.objective === so)
  const attention = content.sequence.filter((so) => {
    const st = statusOf(model, so)
    return st === 'needs_development' || st === 'needs_reinforcement' || weakBy(so).length > 0
  })
  const because = !rem && rec.objective ? weakBy(rec.objective).map((s) => skillLabel(s.id)) : []
  const next = path.filter((p) => p.priority !== null).sort((a, b) => a.priority! - b.priority!).slice(0, 5)
  const recent = [...model.attempts].reverse().slice(0, 5)
  const integratedIds = content.sequence.filter((x) => content.objectives[x].kind === 'integrated')
  const integratedReady = integratedIds.filter((id) => isUnlocked(model, content, id))

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome${isNew ? '' : ' back'}, ${student.displayName}`}
        summary="Practise C functions, pointers and parameter passing, starting from what you already know."
        actions={student.demo && <Pill tone="amber">Demo data — simulated student</Pill>}
      />

      {/* the one main action on this screen */}
      <section className="cf-panel grid overflow-hidden lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]" aria-label="Your next step">
        <div className="p-6 shadow-[inset_4px_0_0_var(--accent)]">
          <p className="text-sm font-medium text-accent">{rem ? 'Your next step · reinforcement' : 'Your next step'}</p>
          {isNew && <p className="mt-1 text-[15px] text-ink-muted">You are starting with a brand-new profile</p>}
          <h2 className="mt-1 text-2xl font-semibold leading-tight" data-testid="rec-title">{rec.title}</h2>
          {rec.activityId && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-muted">
              <span>SO {content.activities[rec.activityId].objective} · {content.objectives[content.activities[rec.activityId].objective].title}</span>
              <DiffBadge d={content.activities[rec.activityId].difficulty} />
            </div>
          )}
          {because.length > 0 && <p className="mt-3 text-[15px]">Because “{because.join('”, “')}” {because.length === 1 ? 'is' : 'are'} weak.</p>}
          <p className="mt-3 max-w-2xl text-[15px] text-ink-muted" data-testid="rec-reason">{rec.reason}</p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link to={rec.route} className="btn btn-primary">{rec.action}</Link>
            {isNew && <Link to="/so/1.1" className="text-sm font-medium text-accent hover:underline">Skip and start SO 1.1</Link>}
          </div>
        </div>
        <div className="space-y-4 border-t border-line bg-canvas p-6 lg:border-l lg:border-t-0">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-sm text-ink-muted">Objectives demonstrated</div>
              <div className="text-2xl font-semibold" data-testid="stat-objectives">{o.demonstrated} / {o.objectives}</div>
            </div>
            <div>
              <div className="text-sm text-ink-muted">Activities passed</div>
              <div className="text-2xl font-semibold" data-testid="stat-activities">{o.completed} / {o.total}</div>
            </div>
          </div>
          <div>
            <div className="mb-1.5 text-sm text-ink-muted">Your {o.objectives} objectives</div>
            <StatusCounts counts={countStatuses(content.sequence.map((so) => statusOf(model, so)))} testId="status-summary" />
          </div>
        </div>
      </section>

      {rem && (
        <Notice tone="amber" title="Progress is paused until this sub-skill is developed">
          Only the reinforcement path is open: “{skillLabel(rem.subSkill)}” (SO {rem.objective}). {rem.stage === 'reinforce' && <>Activities: {reinforcementPath(model, content).map((a) => a.title).join(', ')}.</>} Objectives that build on it stay locked, and your original challenge “{content.activities[rem.originActivityId]?.title}” is saved.
        </Notice>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Your skills by module" aside={<Link to="/path" className="text-sm font-medium text-accent hover:underline">Learning path</Link>}>
          <ul className="divide-y divide-line">
            {catalog.modules.map((m) => {
              const objs = content.sequence.filter((x) => content.objectives[x].module === m.id)
              const statuses = objs.map((x) => statusOf(model, x))
              const done = statuses.filter((st) => STATUS_RANK[st] >= 3).length
              const unlockedHere = objs.filter((x) => isUnlocked(model, content, x))
              const first = objs.find((x) => !isUnlocked(model, content, x))
              return (
                <li key={m.id} className="space-y-2.5 p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <Link to={`/module/${m.id}`} className="text-base font-semibold hover:underline">{m.title}</Link>
                    <span className="text-sm text-ink-muted" data-testid={`module-${m.id}-state`}>
                      {unlockedHere.length ? `${done}/${objs.length} at Applying or better` : `Locked — needs ${[...new Set(objs.flatMap((x) => missingPrereqs(model, content, x)))].filter((p) => content.objectives[p].module !== m.id).map((p) => `SO ${p}`).join(', ') || (first ? lockReason(model, content, first) : '')}`}
                    </span>
                  </div>
                  <StatusBar counts={countStatuses(statuses)} total={objs.length} />
                  <StatusCounts counts={countStatuses(statuses)} />
                </li>
              )
            })}
          </ul>
        </Panel>

        <Panel title="Needs attention">
          {attention.length ? (
            <ul className="divide-y divide-line">
              {attention.map((so) => (
                <li key={so} className="space-y-1.5 p-4" style={{ boxShadow: `inset 3px 0 0 ${STATUS_VAR[statusOf(model, so)]}` }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link to={`/so/${so}`} className="font-medium hover:underline">SO {so} {content.objectives[so].title}</Link>
                    <StatusPill status={statusOf(model, so)} />
                  </div>
                  {weakBy(so).map((s) => <p key={s.id} className="text-sm text-ink-muted">Weak sub-skill: <span className="text-ink">{skillLabel(s.id)}</span>{s.status === 'reinforcing' ? ' · being reinforced' : ''}</p>)}
                </li>
              ))}
            </ul>
          ) : <EmptyState action={!isNew && <Link to="/path" className="btn btn-outline btn-sm">See your learning path</Link>}>Nothing needs attention right now. Weak sub-skills found in your work will be listed here.</EmptyState>}
        </Panel>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <Panel title="Coming up" aside={<span className="text-sm text-ink-muted">Ordered for you</span>}>
          {rem ? <EmptyState>Your path continues after you develop “{skillLabel(rem.subSkill)}”.</EmptyState> : next.length ? (
            <ol className="divide-y divide-line">
              {next.map((p) => (
                <li key={p.objective} className="flex items-center gap-3 px-5 py-3">
                  <span className="w-5 text-sm text-ink-muted">{p.priority}</span>
                  <Link to={`/so/${p.objective}`} className="min-w-0 flex-1 truncate hover:underline">SO {p.objective} {content.objectives[p.objective].title}</Link>
                  <DiffBadge d={p.difficulty} />
                </li>
              ))}
            </ol>
          ) : <EmptyState action={<Link to="/integrated" className="btn btn-outline btn-sm">Open integrated challenges</Link>}>Everything unlocked is at Applying Independently or better.</EmptyState>}
          {path.some((p) => p.skipped) && <p className="border-t border-line px-5 py-3 text-sm text-ink-muted">{path.filter((p) => p.skipped).length} objective(s) skipped because you already showed them.</p>}
        </Panel>

        <Panel title="Recent activity" aside={<Link to="/analytics" className="text-sm font-medium text-accent hover:underline">Analytics</Link>}>
          {recent.length ? (
            <ul className="divide-y divide-line">
              {recent.map((a) => (
                <li key={a.eventId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
                  <span className={a.passed ? 'text-ok' : 'text-error'}>{a.passed ? '✓ Passed' : '✗ Not yet'}</span>
                  <Link to={`/activity/${a.activityId}`} className="font-medium hover:underline">{content.activities[a.activityId]?.title}</Link>
                  <span className="text-ink-muted">SO {a.objective}</span>
                  {a.passed && <TryPill kind={a.independent ? 'independent' : 'guided'} />}
                  <span className="ml-auto whitespace-nowrap text-ink-muted">{fmtTime(a.ts)}</span>
                </li>
              ))}
            </ul>
          ) : <EmptyState>Your checked work will appear here, with whether it counted as independent or guided.</EmptyState>}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line px-5 py-4 text-sm">
            <span><b className="font-semibold">{ind.independent}</b> <span className="text-ink-muted">independent successes</span></span>
            <span><b className="font-semibold">{ind.guided}</b> <span className="text-ink-muted">guided</span></span>
            <Link to="/integrated" className="ml-auto hover:underline"><ProgressRing value={integratedReady.length} total={integratedIds.length} label="integrated challenges open" size={28} /></Link>
          </div>
        </Panel>
      </div>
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
