import { useApp } from '../state/store'
import { learningPath, recommend } from '../adaptive'
import { Card, DiffBadge, Link, Notice, Pill, StatusBadge, fmtTime, navigate } from '../components/primitives'

const PATH_KINDS = new Set(['continue_practice', 'explain_concept', 'interactive_demo', 'easier_activities', 'increase_difficulty', 'reduce_assistance', 'revisit_prerequisite', 'integrated_challenge', 'resume_challenge', 'quick_check', 'verification', 'integration_confirmed', 'diagnostic'])

export default function LearningPathPage() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const path = learningPath(model, content)
  const rec = recommend(model, content)
  const decisions = model.decisions.filter((d) => PATH_KINDS.has(d.kind)).slice(-25).reverse()
  const order = path.filter((p) => p.priority !== null).sort((a, b) => a.priority! - b.priority!)
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">My Learning Path</h1>
        <p className="text-sm text-ink-muted">Built from your own results. Objectives you have already demonstrated are skipped; locked ones show exactly which prerequisite is missing. Your path differs from other students’ paths.</p>
      </div>
      <Notice tone="violet" title={`Next: ${rec.title}`}>
        {rec.reason}
        <div className="mt-2"><button className="btn-primary btn-sm" onClick={() => navigate(rec.route)}>{rec.action}</button></div>
      </Notice>
      {order.length > 0 && !model.remediation && (
        <Card title="Your order of work" sub="Weakest unlocked skill first, then the teaching sequence">
          <ol className="flex flex-wrap gap-2 text-sm">{order.map((p) => <li key={p.objective}><Link to={`/so/${p.objective}`}><Pill tone="sky">{p.priority}. SO {p.objective}</Pill></Link></li>)}</ol>
        </Card>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          {catalog.modules.map((m) => (
            <Card key={m.id} title={`Stage ${m.stage} · ${m.title}`} sub={m.summary}>
              <ol className="relative space-y-2 border-l-2 border-line pl-4 dark:border-line">
                {path.filter((p) => content.objectives[p.objective].module === m.id).map((p) => (
                  <li key={p.objective} className="relative" data-testid={`path-${p.objective}`}>
                    <span className={`absolute -left-[23px] top-2 h-3 w-3 rounded-full border-2 border-white${p.unlocked ? (p.skipped ? 'bg-emerald-500' : 'bg-brand-500') : 'bg-line-strong'}`} aria-hidden />
                    <div className={`flex flex-wrap items-center gap-2 rounded-lg p-2 ${p.unlocked ? 'hover:bg-sunken' : 'opacity-75'}`}>
                      <Link to={`/so/${p.objective}`} className="code text-xs font-bold text-ink-muted">SO {p.objective}</Link>
                      <Link to={`/so/${p.objective}`} className="flex-1 text-sm font-medium hover:underline">{content.objectives[p.objective].title}</Link>
                      {content.objectives[p.objective].kind === 'integrated' && <Pill tone="violet">integrated</Pill>}
                      <StatusBadge st={p.status} small />
                      {p.unlocked && !p.skipped && <DiffBadge d={p.difficulty} />}
                      {p.skipped && <Pill tone="emerald">skipped — demonstrated</Pill>}
                      <div className="w-full pl-12 text-sm text-ink-muted">{p.unlocked ? p.reason : '🔒 ' + p.reason}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          ))}
        </div>
        <Card title="Learning path adjustments" sub="Every decision of the adaptive engine, with its reason (provisional rules)">
          {decisions.length ? (
            <ul className="space-y-2.5 text-sm" data-testid="path-adjustments">
              {decisions.map((d, i) => (
                <li key={i} className="border-l-2 border-line-strong pl-3">
                  <div className="text-xs text-ink-muted">{d.kind.replace(/_/g, ' ')} · {fmtTime(d.ts)}</div>
                  <div>{d.reason}</div>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-muted">No adjustments yet. They appear as soon as you submit work.</p>}
        </Card>
      </div>
    </div>
  )
}
