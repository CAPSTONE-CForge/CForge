import { useApp } from '../state/store'
import { activityAccess, isUnlocked, lockReason, statusOf } from '../adaptive'
import { Card, DiffBadge, Link, Notice, Pill, StatusBadge, fmtTime } from '../components/primitives'

export default function Integrated() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const objs = content.sequence.filter((o) => content.objectives[o].kind === 'integrated')
  const history = model.remediations.filter((r) => content.objectives[r.originObjective]?.kind === 'integrated' || r.resumeAttempts > 0)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Integrated Challenges</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">Problems that combine functions, pointers and parameter passing. Each unlocks once the objectives it builds on are applied independently. If one sub-skill breaks down inside a mixed problem, CForge revisits only that sub-skill and then brings you back to the problem.</p>
      </div>
      <Notice tone="violet">Hard integrated activities run without hints or voiceover, include hidden tests and use unfamiliar scenarios to check knowledge transfer.</Notice>
      <div className="grid gap-4 md:grid-cols-2">
        {objs.map((o) => {
          const un = isUnlocked(model, content, o)
          const acts = content.byObjective[o] ?? []
          const combined = [...new Set(acts.flatMap((a) => [...(content.activitySkills[a.id] ?? [])]))].filter((s) => content.subSkills[s])
          const ready = content.objectives[o].prereqs.filter((p) => ['applying', 'demonstrated'].includes(statusOf(model, p))).length
          return (
            <Card key={o} title={<span><span className="code text-slate-500">SO {o}</span> {content.objectives[o].title}</span>} right={<StatusBadge st={statusOf(model, o)} small />} sub={`Builds on ${content.objectives[o].prereqs.map((p) => `SO ${p}`).join(', ')} · readiness ${ready}/${content.objectives[o].prereqs.length}`}>
              {!un && <p className="mb-2 text-xs text-amber-800 dark:text-amber-300">🔒 {lockReason(model, content, o)}</p>}
              <div className="label mb-1">Sub-skills it combines</div>
              <div className="mb-3 flex flex-wrap gap-1">{combined.length ? combined.map((s) => <Pill key={s} tone="sky">{content.subSkills[s].label}</Pill>) : <span className="text-xs text-slate-500">Tagged per activity (see each activity’s sub-skills).</span>}</div>
              <ul className="space-y-1.5">
                {acts.filter((a) => a.difficulty !== 'easy').map((a) => {
                  const acc = activityAccess(model, content, a.id)
                  return (
                    <li key={a.id} className="flex items-center gap-2 text-sm">
                      <span className="w-4" aria-hidden>{model.passedActivities.has(a.id) ? '✅' : '·'}</span>
                      {acc.allowed ? <Link to={`/activity/${a.id}`} className="hover:underline">{a.title}</Link> : <span className="text-slate-500" title={acc.reason}>{a.title}</span>}
                      <DiffBadge d={a.difficulty} />
                      {a.kind === 'fix' && <Pill tone="slate">debug</Pill>}
                    </li>
                  )
                })}
              </ul>
              <Link to={`/so/${o}`} className="mt-3 inline-block text-xs text-brand-700 hover:underline dark:text-brand-300">All 15 activities, including Easy warm-ups →</Link>
            </Card>
          )
        })}
      </div>
      <Card title="Integration history" sub="Skills that failed in context and were revisited">
        {history.length ? (
          <ul className="space-y-2 text-sm">
            {history.map((r) => (
              <li key={r.id} className="border-l-2 border-violet-300 pl-3">
                <div className="text-[10px] text-slate-500">{fmtTime(r.startedAt)}</div>
                “{content.subSkills[r.subSkill]?.label}” (SO {r.objective}) revisited from “{content.activities[r.originActivityId]?.title}” (SO {r.originObjective}) · {r.outcome ?? r.stage}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-500">No integration events yet.</p>}
      </Card>
    </div>
  )
}
