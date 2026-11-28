import { useApp } from '../state/store'
import { STATUS_RANK, indicators, statusOf } from '../adaptive'
import { Card, DiffBadge, Empty, Link, Notice, Pill, Progress, StatusBadge, fmtTime } from '../components/primitives'
import { Legend, Stat } from './Dashboard'

export default function Analytics() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const student = useApp((s) => s.student)!
  const ind = indicators(model, content)
  const at = model.attempts
  const errCount = new Map<string, number>()
  for (const a of at) if (!a.passed && a.diagnosis.subSkill) errCount.set(a.diagnosis.subSkill, (errCount.get(a.diagnosis.subSkill) ?? 0) + 1)
  const topErr = [...errCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  const maxErr = Math.max(1, ...topErr.map((x) => x[1]))
  const series = at.reduce<{ i: number; g: number }[]>((acc, a) => {
    const prev = acc.at(-1) ?? { i: 0, g: 0 }
    acc.push({ i: prev.i + (a.independent ? 1 : 0), g: prev.g + (a.guided ? 1 : 0) })
    return acc
  }, [])
  const fmt = (v: number | null, suf = '%') => (v === null ? '—' : `${v}${suf}`)
  const integration = model.remediations.filter((r) => r.stage === 'done' || r.stage === 'integration' || r.stage === 'resume' || r.resumeAttempts > 0)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Learning Analytics</h1>
        <p className="text-sm text-ink-muted">Computed only from your recorded interactions ({at.length} graded submissions, {model.diagnostic.responses.length} skill-check answers, {model.labRuns} lab runs){student.demo ? ' — this is a simulated demo profile' : ''}. Compiling is never counted as competency. Percentages are indicators, not validated measures of competency; thresholds are provisional.</p>
      </div>
      {at.length === 0 && model.diagnostic.responses.length === 0 && <Notice tone="slate">No data yet. Complete the skill check or any activity and the indicators fill in.</Notice>}
      <Card title="Skill indicators" sub="Observable performance — not lesson completion or quiz scores">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label="Functional correctness" value={fmt(ind.functional)} sub="tests passed / tests run" />
          <Stat label="Conceptual understanding" value={fmt(ind.conceptual)} sub="interactive items correct" />
          <Stat label="Execution tracing accuracy" value={fmt(ind.tracing)} sub="trace prediction accuracy" />
          <Stat label="Hint-less completion (HLCR)" value={fmt(ind.hlcr)} sub="independent / all successes" />
          <Stat label="Attempts to correctness (ARC)" value={ind.arc ? String(ind.arc) : '—'} sub="average submissions per solved" />
          <Stat label="Error correction" value={fmt(ind.errorCorrection)} sub="debug tasks eventually solved" />
          <Stat label="Hint dependency" value={fmt(ind.hintDependency)} sub="submissions after hints" />
          <Stat label="Consistency" value={fmt(ind.consistency)} sub="attempted activities solved" />
          <Stat label="Skill integration" value={fmt(ind.integration)} sub="integrated / resumed pass rate" />
          <Stat label="Knowledge transfer" value={fmt(ind.transfer)} sub="Hard solved on first try" />
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Card title="Competency matrix (23 objectives)">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="text-left text-ink-muted"><th className="py-1">SO</th><th>Status</th><th className="text-center">Easy</th><th className="text-center">Med</th><th className="text-center">Hard</th><th className="text-center">Indep.</th><th className="text-center">Guided</th><th className="text-center">Hint tries</th></tr></thead>
              <tbody>
                {content.sequence.map((so) => {
                  const a = at.filter((x) => x.objective === so)
                  const r = model.objectives[so]
                  const cell = (d: string) => { const l = a.filter((x) => x.difficulty === d); const p = new Set(l.filter((x) => x.passed).map((x) => x.activityId)).size; return l.length ? `${p}✓ / ${l.length}` : '' }
                  return (
                    <tr key={so} className="border-t border-line">
                      <td className="py-1"><Link to={`/so/${so}`} className="code hover:underline" title={content.objectives[so].title}>{so}</Link></td>
                      <td><StatusBadge st={statusOf(model, so)} small /></td>
                      <td className="text-center">{cell('easy')}</td><td className="text-center">{cell('medium')}</td><td className="text-center">{cell('hard')}</td>
                      <td className="text-center">{r.independentSuccesses || ''}</td>
                      <td className="text-center">{r.guidedSuccesses || ''}</td>
                      <td className="text-center">{r.hintUsage.tries || ''}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Legend />
        </Card>
        <div className="space-y-5">
          <Card title="Progress by module" sub="Status-weighted indicator, not a validated measure">
            <div className="space-y-3">
              {catalog.modules.map((m) => {
                const objs = content.sequence.filter((o) => content.objectives[o].module === m.id)
                const v = objs.reduce((acc, o) => acc + STATUS_RANK[statusOf(model, o)], 0) / (objs.length * 4)
                return <div key={m.id}><div className="flex justify-between text-sm"><span>{m.title}</span><span className="text-ink-muted">{Math.round(v * 100)}%</span></div><Progress value={v} className="mt-1" label={`${m.title} progress`} /></div>
              })}
            </div>
          </Card>
          <Card title="Independent vs guided successes over time">{series.length ? <LineChart series={series} /> : <Empty>No submissions yet.</Empty>}</Card>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Difficulty progression" sub="Each dot is a submission: filled = passed, hollow = not yet, amber ring = guided">
          {at.length ? <DiffTimeline /> : <Empty>No submissions yet.</Empty>}
        </Card>
        <Card title="Recurring errors by sub-skill">
          {topErr.length ? (
            <ul className="space-y-2">
              {topErr.map(([s, n]) => (
                <li key={s}>
                  <div className="flex justify-between text-sm"><span>{content.subSkills[s]?.label ?? s}</span><span className="text-ink-muted">{n}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-sunken" aria-hidden><div className="h-2 rounded-full bg-error" style={{ width: `${(n / maxErr) * 100}%` }} /></div>
                  <div className="text-xs text-ink-muted">SO {content.subSkills[s]?.objective}</div>
                </li>
              ))}
            </ul>
          ) : <Empty>No diagnosed errors recorded.</Empty>}
        </Card>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Reinforcement history and integration performance">
          {model.remediations.length ? (
            <ul className="space-y-2 text-sm">
              {[...model.remediations].reverse().map((r) => (
                <li key={r.id} className="rounded-lg border border-line p-2 dark:border-line">
                  <div className="flex flex-wrap items-center gap-2"><Pill tone="amber">{r.stage}</Pill><span>SO {r.originObjective} → “{content.subSkills[r.subSkill]?.label}” (SO {r.objective})</span><span className="text-xs text-ink-muted">{fmtTime(r.startedAt)}</span></div>
                  <div className="mt-1 text-xs text-ink-muted">quick check: {r.stage === 'confirm' ? 'pending' : r.stage === 'slip' ? 'passed (slip)' : 'not passed (confirmed)'} · reinforcement {r.achieved}/{r.needed}{r.resumeAttempts ? ` · resumed ${r.resumeAttempts}×` : ''}{r.outcome ? ` · ${r.outcome}` : ''}</div>
                </li>
              ))}
            </ul>
          ) : <Empty>No cross-module reinforcement yet.</Empty>}
          {integration.length > 0 && <p className="mt-2 text-xs text-ink-muted">{integration.filter((r) => r.stage === 'done').length} of {integration.length} resumed challenges confirmed integrated competency.</p>}
        </Card>
        <Card title="Learning path adjustments">
          {model.decisions.length ? (
            <ul className="scroll-thin max-h-80 space-y-2 overflow-auto text-sm">
              {[...model.decisions].reverse().map((d, i) => <li key={i} className="border-l-2 border-line pl-2 dark:border-line"><span className="text-xs text-ink-muted">{d.kind.replace(/_/g, ' ')} · {fmtTime(d.ts)}</span><div>{d.reason}</div></li>)}
            </ul>
          ) : <Empty>No events yet.</Empty>}
        </Card>
      </div>
      <Card title="Detailed performance history">
        {at.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="text-left text-ink-muted"><th className="py-1">When</th><th>Activity</th><th>SO</th><th>Level</th><th>Result</th><th>Hints</th><th>Context</th><th>Diagnosed sub-skill</th></tr></thead>
              <tbody>
                {[...at].reverse().map((a) => (
                  <tr key={a.eventId} className="border-t border-line">
                    <td className="py-1 text-ink-muted">{fmtTime(a.ts)}</td>
                    <td><Link to={`/activity/${a.activityId}`} className="hover:underline">{content.activities[a.activityId]?.title}</Link></td>
                    <td className="code">{a.objective}</td><td><DiffBadge d={a.difficulty} /></td>
                    <td>{a.passed ? (a.independent ? 'passed · independent' : 'passed · guided') : 'not yet'}</td>
                    <td>{a.assistance.hintMax || ''}</td><td>{a.context}</td>
                    <td>{a.diagnosis.subSkill ? content.subSkills[a.diagnosis.subSkill]?.label : a.diagnosis.status === 'unidentified' ? 'not identified' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No submissions yet.</Empty>}
      </Card>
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
      <g className="text-xs"><line x1={W - 160} x2={W - 146} y1={10} y2={10} strokeWidth={2.5} className="stroke-ok" /><text x={W - 142} y={14} className="fill-ink-muted">independent</text><line x1={W - 76} x2={W - 62} y1={10} y2={10} strokeWidth={2} strokeDasharray="4 3" className="stroke-warn" /><text x={W - 58} y={14} className="fill-ink-muted">guided</text></g>
    </svg>
  )
}

function DiffTimeline() {
  const at = useApp((x) => x.model!.attempts)
  const content = useApp((x) => x.content!)
  const W = 460, H = 130, P = 30
  const X = (k: number) => P + (k / Math.max(1, at.length - 1)) * (W - 2 * P)
  const Y = (d: string) => (d === 'easy' ? H - P : d === 'medium' ? H / 2 : P)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Difficulty of each submission over time">
      {['hard', 'medium', 'easy'].map((d) => <g key={d}><line x1={P} x2={W - 10} y1={Y(d)} y2={Y(d)} className="stroke-line" /><text x={2} y={Y(d) + 3} className="fill-ink-muted text-xs">{d}</text></g>)}
      <path d={at.map((a, k) => `${k ? 'L' : 'M'}${X(k)},${Y(a.difficulty)}`).join(' ')} fill="none" className="stroke-line-strong" />
      {at.map((a, k) => <circle key={a.eventId} cx={X(k)} cy={Y(a.difficulty)} r={4.5} className={a.passed ? 'fill-ok' : 'fill-white stroke-error'} strokeWidth={a.passed ? 0 : 2} stroke={a.guided ? '#7c3aed' : undefined}><title>{`${content.activities[a.activityId]?.title} (SO ${a.objective}) ${a.passed ? (a.independent ? 'passed independently' : 'passed with guidance') : 'not yet'}`}</title></circle>)}
    </svg>
  )
}
