import { useMemo, useState } from 'react'
import type { ItemDTO, ItemResponse, ModuleId } from '../services/api/types'
import { answerItem, appendEvents, useApp } from '../state/store'
import { STATUS_LABEL } from '../adaptive'
import { ITEM_TYPE_LABEL, ItemView } from '../components/DiagItems'
import { askConfirm } from '../components/confirm'
import { Card, DiffBadge, Link, Notice, Pill, Progress, StatusBadge, navigate } from '../components/primitives'

const STAGES: { module: ModuleId; title: string }[] = [
  { module: 'functions', title: 'Functions' },
  { module: 'pointers', title: 'Pointers' },
  { module: 'params', title: 'Parameter Passing' },
]

export function DiagnosticPage() {
  const model = useApp((s) => s.model)!
  const catalog = useApp((s) => s.catalog)!
  const dark = useApp((s) => s.settings.theme === 'dark')
  const items = useMemo(() => {
    const seq = catalog.sequence
    return catalog.items.filter((i) => i.purpose === 'diagnostic').sort((a, b) => seq.indexOf(a.objective) - seq.indexOf(b.objective))
  }, [catalog])
  const answered = new Set(model.diagnostic.responses.map((r) => r.itemId))
  const [started, setStarted] = useState(answered.size > 0)
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string; output?: string } | null>(null)
  const [current, setCurrent] = useState<ItemDTO | null>(null)
  const [busy, setBusy] = useState(false)
  if (model.diagnostic.done) return <DiagnosticSummary />
  if (model.remediation) return <Notice tone="amber" title="Finish your reinforcement first">The skill check is paused while a reinforcement path is active.</Notice>

  const remaining = items.filter((i) => !answered.has(i.id))
  const item = current ?? remaining[0]
  const stageIdx = item ? STAGES.findIndex((s) => s.module === item.stage) : STAGES.length
  const finish = async () => { await appendEvents([{ type: 'diagnostic_completed', payload: {} }]) }
  const respond = async (r: ItemResponse) => {
    if (!item) return
    setBusy(true)
    try {
      const res = await answerItem(item.id, r)
      setCurrent(item)
      if (res.skipped) next()
      else setFeedback({ correct: res.correct, text: res.feedback, output: res.output })
    } finally { setBusy(false) }
  }
  const next = () => {
    setFeedback(null)
    setCurrent(null)
  }
  const skipStage = async () => {
    if (!item) return
    setBusy(true)
    try {
      for (const it of remaining.filter((x) => x.stage === item.stage)) await answerItem(it.id, { kind: 'skip' })
      next()
    } finally { setBusy(false) }
  }

  if (!started) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="text-2xl font-bold">Interactive skill check</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">About {items.length} short hands-on items in three stages — at least two for every technical sub-topic. You will build declarations from pieces, arrange execution order, type values into memory boxes, connect pointer arrows, match arguments to parameters, repair single lines and write tiny function bodies. There are no multiple-choice questions.</p>
        <Notice tone="sky">
          <ul className="list-disc space-y-1 pl-4">
            <li>Never seen a topic? Press <b>“I haven’t learned this yet”</b> — that is useful information, not a failure.</li>
            <li>You can skip a whole stage (for example Pointers) if you have not studied it.</li>
            <li>A single answer never decides a skill. The check only sets your starting points; mastery needs independent practical work.</li>
          </ul>
        </Notice>
        <div className="flex gap-2"><button className="btn-primary" onClick={() => setStarted(true)}>Begin</button><Link to="/" className="btn-ghost">Not now</Link></div>
      </div>
    )
  }
  if (!item) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Notice tone="emerald" title="All items answered">Finish the skill check to set your starting points.</Notice>
        <button className="btn-primary" onClick={finish}>See my starting points</button>
      </div>
    )
  }
  const done = items.length - remaining.length
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400"><span>Stage {stageIdx + 1} of 3 · {STAGES[stageIdx]?.title}</span><span>{done} / {items.length}</span></div>
        <Progress value={done / items.length} className="mt-1" label="Skill check progress" />
      </div>
      <Card title={<span className="flex flex-wrap items-center gap-2"><Pill tone="violet">{ITEM_TYPE_LABEL[item.type]}</Pill><span className="text-slate-600 dark:text-slate-400">SO {item.objective} · {catalog.objectives.find((o) => o.id === item.objective)?.title}</span></span>}>
        <p className="mb-3 text-sm font-medium">{item.prompt}</p>
        <ItemView key={item.id} item={item} disabled={!!feedback || busy} dark={dark} onSubmit={respond} />
        {feedback && (
          <div className="mt-4 space-y-2">
            <Notice tone={feedback.correct ? 'emerald' : 'amber'} title={feedback.correct ? 'Correct' : 'Not quite — noted for your learning path'}>{feedback.text}</Notice>
            {feedback.output && <pre className="code rounded bg-slate-900 p-2 text-xs text-slate-100">{feedback.output}</pre>}
            <button className="btn-primary" onClick={next}>Next →</button>
          </div>
        )}
      </Card>
      {!feedback && (
        <div className="flex flex-wrap gap-2">
          <button className="btn-outline" disabled={busy} onClick={() => respond({ kind: 'skip' })}>I haven’t learned this yet</button>
          <button className="btn-ghost" disabled={busy} onClick={skipStage}>Skip the {STAGES[stageIdx]?.title} stage</button>
          <button className="btn-ghost ml-auto" disabled={busy} onClick={finish}>Finish now</button>
        </div>
      )}
    </div>
  )
}

function DiagnosticSummary() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const d = model.diagnostic
  const assessed = content.sequence.filter((o) => d.perObjective[o])
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Skill check results</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">These results set where you start. Nothing is marked as mastered — each objective still needs independent practical work. Strong evidence lets you verify a skill with one independent Hard activity.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="Recommended assistance"><p className="text-lg font-semibold capitalize">{d.assistance ?? '—'}</p><p className="text-xs text-slate-600 dark:text-slate-400">{d.assistance === 'full' ? 'Start with guided Easy activities, voiceover and all hint levels.' : d.assistance === 'moderate' ? 'A mix of guided and independent work.' : 'Mostly independent work; hints stay available on Easy and Medium.'}</p></Card>
        <Card title="Weak sub-skills">{d.weakSubSkills.length ? <ul className="space-y-1 text-sm">{d.weakSubSkills.map((s) => <li key={s}>• {content.subSkills[s]?.label} <span className="text-xs text-slate-500">SO {content.subSkills[s]?.objective}</span></li>)}</ul> : <p className="text-sm text-slate-500">None detected.</p>}</Card>
        <Card title="Missing prerequisite knowledge">{d.missingPrerequisites.length ? <ul className="space-y-1 text-sm">{d.missingPrerequisites.map((o) => <li key={o}>• SO {o} {content.objectives[o].title}</li>)}</ul> : <p className="text-sm text-slate-500">None identified.</p>}</Card>
      </div>
      <Card title="Per-objective starting point">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-600 dark:text-slate-400"><th className="py-1">Objective</th><th>Items</th><th>Current status</th><th>Start at</th></tr></thead>
            <tbody>
              {assessed.map((o) => {
                const p = d.perObjective[o]!
                const rec = model.objectives[o]
                return (
                  <tr key={o} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1.5"><Link to={`/so/${o}`} className="hover:underline">SO {o} {content.objectives[o].title}</Link></td>
                    <td>{p.answered === 0 ? 'not learned yet' : `${p.correct}/${p.answered} correct`}{p.strong ? <span className="ml-1 text-[10px] text-emerald-700 dark:text-emerald-400">(strong — verify with one Hard)</span> : null}</td>
                    <td><StatusBadge st={rec.status} small /></td>
                    <td><DiffBadge d={rec.recommendedDifficulty} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">Statuses use at least two pieces of evidence: {STATUS_LABEL.developing} or {STATUS_LABEL.needs_development} at most from the skill check alone.</p>
      </Card>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={() => navigate('/')}>Go to my dashboard</button>
        <button className="btn-ghost" disabled={!!model.remediation} onClick={async () => { if (await askConfirm('Retake the skill check? Previous skill-check answers will be replaced; your practice history stays.')) await appendEvents([{ type: 'diagnostic_reset', payload: {} }]) }}>Retake skill check</button>
      </div>
    </div>
  )
}
