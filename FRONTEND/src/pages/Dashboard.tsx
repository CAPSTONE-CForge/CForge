import { useApp } from '../state/store'
import { STATUS_RANK, indicators, isUnlocked, learningPath, lockReason, missingPrereqs, overall, recommend, reinforcementPath, statusOf } from '../adaptive'
import type { CompetencyStatus } from '../services/api/types'
import { Card, DiffBadge, Empty, Link, Notice, Pill, Progress, STATUS_DOT, StatusBadge, fmtTime, navigate } from '../components/primitives'

export const STATUS_ORDER: CompetencyStatus[] = ['not_assessed', 'needs_development', 'developing', 'applying', 'demonstrated', 'needs_reinforcement']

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
  const statuses = content.sequence.map((so) => ({ so, st: statusOf(model, so) }))
  const strengths = statuses.filter((x) => STATUS_RANK[x.st] >= 3)
  const weak = statuses.filter((x) => x.st === 'needs_development' || x.st === 'needs_reinforcement')
  const weakSkills = Object.values(model.subSkills).filter((s) => s.status === 'weak' || s.status === 'reinforcing').sort((a, b) => b.errors - a.errors).slice(0, 6)
  const recent = [...model.attempts].reverse().slice(0, 6)
  const integratedIds = content.sequence.filter((x) => content.objectives[x].kind === 'integrated')
  const integratedReady = integratedIds.filter((id) => isUnlocked(model, content, id))
  const isNew = model.attempts.length === 0 && !model.diagnostic.done
  const next = path.filter((p) => p.priority !== null).sort((a, b) => a.priority! - b.priority!).slice(0, 5)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Welcome{isNew ? '' : ' back'}, {student.displayName}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">CForge develops practical skill in C functions, pointers and parameter passing — step by step, starting from what you already know.</p>
        </div>
        {student.demo && <Pill tone="amber">Demo data — simulated student</Pill>}
      </div>

      <section className="card overflow-hidden" aria-label="Recommended next">
        <div className="grid gap-0 md:grid-cols-[1.6fr_1fr]">
          <div className="bg-gradient-to-br from-brand-600 to-violet-700 p-5 text-white">
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-90">{rem ? 'Reinforcement path' : 'Recommended next'}</div>
            <div className="mt-1 text-xl font-bold" data-testid="rec-title">{rec.title}</div>
            {rec.activityId && <div className="mt-1 flex items-center gap-2 text-sm opacity-95"><span>SO {content.activities[rec.activityId].objective} · {content.objectives[content.activities[rec.activityId].objective].title}</span><span className="rounded bg-white/20 px-1.5 text-[10px] font-bold uppercase">{content.activities[rec.activityId].difficulty}</span></div>}
            <p className="mt-3 max-w-xl text-sm leading-relaxed" data-testid="rec-reason"><span className="font-semibold">Why: </span>{rec.reason}</p>
            <button className="mt-4 min-h-[44px] rounded-lg bg-white px-4 py-2 text-sm font-semibold text-brand-700 shadow hover:bg-brand-50" onClick={() => navigate(rec.route)}>{rec.action} →</button>
          </div>
          <div className="grid grid-cols-2 gap-3 p-5">
            <Stat label="Objectives demonstrated" value={`${o.demonstrated} / ${o.objectives}`} sub={`${o.applying} applying independently`} testId="stat-objectives" />
            <Stat label="Activities completed" value={`${o.completed} / ${o.total}`} sub="passed at least once" testId="stat-activities" />
            <div className="col-span-2">
              <div className="flex justify-between text-xs"><span className="label">Overall skill development</span><span className="font-semibold" data-testid="stat-progress">{Math.round(o.progress * 100)}%</span></div>
              <Progress value={o.progress} className="mt-1.5" label="Overall skill development" />
              <p className="mt-1.5 text-[11px] text-slate-500">Weighted by the competency status of the 23 objectives, not by lessons opened. A progress indicator, not a validated measure of competency.</p>
            </div>
          </div>
        </div>
      </section>

      {isNew && (
        <Notice tone="sky" title="You are starting with a brand-new profile">
          Every competency is <b>Not Assessed</b>. Start with the interactive skill check — you will connect pointers, arrange calls, fill memory boxes and repair code, not answer a multiple-choice quiz. You can also skip it and begin with SO 1.1.
          <div className="mt-2 flex flex-wrap gap-2"><Link to="/diagnostic" className="btn-primary btn-sm">Start skill check</Link><Link to="/so/1.1" className="btn-outline btn-sm">Skip and start SO 1.1</Link></div>
        </Notice>
      )}

      {rem && (
        <Notice tone="amber" title="Progress is paused until this sub-skill is developed">
          Only the reinforcement path is open: “{content.subSkills[rem.subSkill]?.label}” (SO {rem.objective}). {rem.stage === 'reinforce' && <>Activities: {reinforcementPath(model, content).map((a) => a.title).join(', ')}.</>} Objectives that build on it stay locked, and your original challenge “{content.activities[rem.originActivityId]?.title}” is saved.
        </Notice>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Module progression" className="lg:col-span-2" sub="Functions → Pointers → Parameter Passing → Integrated challenges">
          <div className="space-y-4">
            {catalog.modules.map((m) => {
              const objs = content.sequence.filter((x) => content.objectives[x].module === m.id)
              const done = objs.filter((x) => STATUS_RANK[statusOf(model, x)] >= 3).length
              const unlockedHere = objs.filter((x) => isUnlocked(model, content, x))
              const first = objs.find((x) => !isUnlocked(model, content, x))
              return (
                <div key={m.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link to={`/module/${m.id}`} className="text-sm font-semibold hover:underline">Stage {m.stage} · {m.title}</Link>
                    <span className="text-xs text-slate-600 dark:text-slate-400" data-testid={`module-${m.id}-state`}>
                      {unlockedHere.length ? `${done}/${objs.length} at Applying or better` : `🔒 Locked — needs ${[...new Set(objs.flatMap((x) => missingPrereqs(model, content, x)))].filter((p) => content.objectives[p].module !== m.id).map((p) => `SO ${p}`).join(', ') || (first ? lockReason(model, content, first) : '')}`}
                    </span>
                  </div>
                  <div className="mt-2 flex gap-1">
                    {objs.map((x) => {
                      const st = statusOf(model, x)
                      const un = isUnlocked(model, content, x)
                      return (
                        <Link key={x} to={`/so/${x}`} title={`SO ${x} ${content.objectives[x].title}: ${un ? '' : '🔒 '}${st.replace('_', ' ')}`} className={`relative flex h-8 flex-1 items-center justify-center rounded ${STATUS_DOT[st]} ${un ? '' : 'opacity-40'}`}>
                          <span className="code text-[10px] font-bold text-white drop-shadow">{x}{un ? '' : '🔒'}</span>
                          <span className="sr-only">{content.objectives[x].title}, {st.replace('_', ' ')}{un ? '' : ', locked'}</span>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              )
            })}
            <Legend />
          </div>
        </Card>
        <Card title="Personalized learning path" right={<Link to="/path" className="text-xs text-brand-700 hover:underline dark:text-brand-300">Full path</Link>}>
          {rem ? <p className="text-sm text-slate-600 dark:text-slate-400">While reinforcement is active, the path continues after you develop “{content.subSkills[rem.subSkill]?.label}”.</p> : (
            <ol className="space-y-2">
              {next.map((p) => (
                <li key={p.objective} className="flex items-center gap-2 text-sm">
                  <span className="w-4 text-xs text-slate-500">{p.priority}.</span>
                  <Link to={`/so/${p.objective}`} className="flex-1 truncate hover:underline">SO {p.objective} {content.objectives[p.objective].title}</Link>
                  <DiffBadge d={p.difficulty} />
                </li>
              ))}
              {next.length === 0 && <li className="text-sm text-slate-500">Everything unlocked is at Applying Independently or better.</li>}
            </ol>
          )}
          {path.some((p) => p.skipped) && <p className="mt-3 text-[11px] text-slate-500">{path.filter((p) => p.skipped).length} objective(s) skipped because you already demonstrated them.</p>}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Strengths">
          {strengths.length ? <div className="flex flex-wrap gap-1.5">{strengths.map((x) => <Link key={x.so} to={`/so/${x.so}`}><Pill tone="emerald">SO {x.so} {content.objectives[x.so].title}</Pill></Link>)}</div> : <Empty>No objective applied independently yet.</Empty>}
        </Card>
        <Card title="Objectives needing development or reinforcement">
          {weak.length ? <ul className="space-y-1.5">{weak.map((x) => <li key={x.so} className="flex items-center justify-between gap-2 text-sm"><Link to={`/so/${x.so}`} className="truncate hover:underline">SO {x.so} {content.objectives[x.so].title}</Link><StatusBadge st={x.st} small /></li>)}</ul> : <Empty>Nothing flagged right now.</Empty>}
        </Card>
        <Card title="Sub-skills needing reinforcement" sub="From failed tests, checks, diagnostics and the skill check">
          {weakSkills.length ? <ul className="space-y-1.5 text-sm">{weakSkills.map((s) => <li key={s.id} className="flex justify-between gap-2"><span>{content.subSkills[s.id]?.label} <span className="text-xs text-slate-500">SO {content.subSkills[s.id]?.objective}</span></span><Pill tone={s.status === 'reinforcing' ? 'amber' : 'rose'}>{s.status}</Pill></li>)}</ul> : <Empty>No weak sub-skill recorded.</Empty>}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Independent performance" className="lg:col-span-2" sub="Guided successes are tracked separately from independent ones">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Independent successes" value={String(ind.independent)} />
            <Stat label="Guided successes" value={String(ind.guided)} />
            <Stat label="Hint-less completion" value={ind.hlcr === null ? '—' : `${ind.hlcr}%`} />
            <Stat label="Attempts to correctness" value={ind.arc ? String(ind.arc) : '—'} sub="ARC, average per solved activity" />
          </div>
        </Card>
        <Card title="Integrated challenge readiness">
          <p className="text-sm">{integratedReady.length} of {integratedIds.length} integrated objectives unlocked.</p>
          <Progress value={integratedReady.length / integratedIds.length} className="mt-2" tone="bg-violet-600" label="Integrated objectives unlocked" />
          <Link to="/integrated" className="btn-outline btn-sm mt-3">Open integrated challenges</Link>
        </Card>
      </div>

      <Card title="Recent activities" right={<Link to="/analytics" className="text-xs text-brand-700 hover:underline dark:text-brand-300">Analytics</Link>}>
        {recent.length ? (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {recent.map((a) => (
              <li key={a.eventId} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span>{a.passed ? '✅' : '❌'}<span className="sr-only">{a.passed ? 'passed' : 'not passed'}</span></span>
                <Link to={`/activity/${a.activityId}`} className="font-medium hover:underline">{content.activities[a.activityId]?.title}</Link>
                <DiffBadge d={a.difficulty} />
                <span className="text-xs text-slate-500">SO {a.objective}</span>
                {a.passed && <Pill tone={a.independent ? 'emerald' : 'violet'}>{a.independent ? 'independent' : 'guided'}</Pill>}
                {a.context !== 'practice' && <Pill tone="amber">{a.context}</Pill>}
                <span className="ml-auto text-xs text-slate-500">{fmtTime(a.ts)}</span>
              </li>
            ))}
          </ul>
        ) : <Empty>No activities yet. Your first submission will appear here.</Empty>}
      </Card>
      <button className="btn-primary min-h-[48px] w-full py-3 text-base sm:w-auto" onClick={() => navigate(rec.route)}>Continue Learning →</button>
    </div>
  )
}

export function Legend() {
  return (
    <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-slate-600 dark:text-slate-400">
      {STATUS_ORDER.map((st) => <span key={st} className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${STATUS_DOT[st]}`} aria-hidden />{st.replace('_', ' ')}</span>)}
    </div>
  )
}

export function Stat({ label, value, sub, testId }: { label: string; value: string; sub?: string; testId?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
      <div className="text-[11px] text-slate-600 dark:text-slate-400">{label}</div>
      <div className="text-xl font-bold" data-testid={testId}>{value}</div>
      {sub && <div className="text-[10px] text-slate-500">{sub}</div>}
    </div>
  )
}
