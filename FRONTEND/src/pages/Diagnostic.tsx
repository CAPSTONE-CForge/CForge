import { useEffect, useMemo, useRef, useState } from 'react'
import type { ItemDTO, ItemResponse, ModuleId } from '../services/api/types'
import { answerItem, appendEvents, useApp } from '../state/store'
import { STATUS_LABEL, diagnosticWithheld } from '../adaptive'
import { ITEM_TYPE_LABEL, ItemView } from '../components/DiagItems'
import { askConfirm } from '../components/confirm'
import { DiffBadge, Link, Notice, navigate } from '../components/primitives'
import { Callout, PageHeader, Panel, Section, StatusPill } from '../components/ui'

const STAGES: { module: ModuleId; title: string }[] = [
  { module: 'functions', title: 'Functions' },
  { module: 'pointers', title: 'Pointers' },
  { module: 'params', title: 'Parameter Passing' },
]

export function DiagnosticPage() {
  const model = useApp((s) => s.model)!
  const catalog = useApp((s) => s.catalog)!
  const content = useApp((s) => s.content)!
  const dark = useApp((s) => s.settings.theme === 'dark')
  // FR-DIAG-04: an objective's items are not presented when a genuine prerequisite was failed in this run
  const withheld = diagnosticWithheld(model, content)
  const all = useMemo(() => {
    const seq = catalog.sequence
    return catalog.items.filter((i) => i.purpose === 'diagnostic').sort((a, b) => seq.indexOf(a.objective) - seq.indexOf(b.objective))
  }, [catalog])
  const items = all.filter((i) => !withheld.has(i.objective))
  const answered = new Set(model.diagnostic.responses.map((r) => r.itemId))
  const [started, setStarted] = useState(answered.size > 0)
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string; output?: string } | null>(null)
  const [current, setCurrent] = useState<ItemDTO | null>(null)
  const [busy, setBusy] = useState(false)
  const fbRef = useRef<HTMLDivElement>(null)
  // keep the result and the Next button in view after answering, even on a short screen
  useEffect(() => { if (feedback) fbRef.current?.scrollIntoView({ block: 'nearest' }) }, [feedback])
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
      <div className="space-y-8">
        <PageHeader title="Interactive skill check" summary={`About ${items.length} short hands-on items in three stages, so CForge can start you where you already are.`} />
        <section className="flex flex-col items-start gap-4 rounded-[10px] bg-accent-soft p-6" aria-label="What you will do">
          <div className="max-w-3xl space-y-1.5">
            <p className="text-sm font-medium text-accent">What you will do</p>
            <p className="text-[15px]">You will build declarations from pieces, put execution in order, type values into memory boxes, connect pointer arrows, match arguments to parameters, fix single lines and write tiny function bodies. There are no multiple-choice questions.</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2"><button className="btn btn-primary" onClick={() => setStarted(true)}>Begin</button><Link to="/" className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline">Not now</Link></div>
        </section>
        <Section title="Good to know">
          <ul className="max-w-3xl divide-y divide-line border-y border-line text-[15px] text-ink-muted">
            <li className="py-3">Never seen a topic? Press “I haven’t learned this yet”. That is useful information, not a failure.</li>
            <li className="py-3">You can skip a whole stage, for example Pointers, if you have not studied it.</li>
            <li className="py-3">One answer never decides a skill. The check only sets your starting points.</li>
          </ul>
        </Section>
      </div>
    )
  }
  if (!item) {
    return (
      <div className="space-y-6">
        <PageHeader title="All items answered" summary="Finish the skill check to set your starting points." />
        <button className="btn btn-primary" onClick={finish}>See my starting points</button>
      </div>
    )
  }
  const done = items.length - remaining.length
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-[15px]">
          <span className="font-medium">Stage {stageIdx + 1} of 3 · {STAGES[stageIdx]?.title}</span>
          <span className="text-ink-muted">Item {done + 1} of {items.length}</span>
        </div>
        <div role="progressbar" aria-label="Skill check progress" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done} className="h-2 w-full overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${(done / items.length) * 100}%` }} /></div>
      </div>
      <section className="cf-panel space-y-4 p-5 sm:p-6" aria-label="Current item">
        <div className="text-sm text-ink-muted">{ITEM_TYPE_LABEL[item.type]} · SO {item.objective} {catalog.objectives.find((o) => o.id === item.objective)?.title}</div>
        <h2 className="text-lg font-semibold leading-snug">{item.prompt}</h2>
        <ItemView key={item.id} item={item} disabled={!!feedback || busy} dark={dark} onSubmit={respond} />
        {feedback && (
          <div ref={fbRef} className="scroll-mb-4 space-y-3 border-t border-line pt-4">
            <Callout tone={feedback.correct ? 'ok' : 'warn'} title={feedback.correct ? 'Correct' : 'Not quite. This is noted for your learning path.'}>{feedback.text}</Callout>
            {feedback.output && <pre className="code rounded border border-line bg-sunken p-2 text-[13px]">{feedback.output}</pre>}
            <button className="btn btn-primary" onClick={next}>Next →</button>
          </div>
        )}
      </section>
      {!feedback && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <button className="btn btn-outline" disabled={busy} onClick={() => respond({ kind: 'skip' })}>I haven’t learned this yet</button>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <button className="font-medium text-accent hover:underline disabled:opacity-50" disabled={busy} onClick={skipStage}>Skip the {STAGES[stageIdx]?.title} stage</button>
            <button className="text-ink-muted hover:text-ink hover:underline disabled:opacity-50" disabled={busy} onClick={finish}>Finish now</button>
          </div>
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
  const withheld = [...diagnosticWithheld(model, content)]
  return (
    <div className="space-y-8">
      <PageHeader title="Skill check results" summary="These results set where you start. Nothing here is final: each objective still needs independent practical work. Strong evidence (every item correct, in at least two formats) offers verification at once." actions={<button className="btn btn-primary" onClick={() => navigate('/')}>Go to my dashboard</button>} />
      <div className="grid gap-6 md:grid-cols-3">
        <Panel title="Recommended assistance"><div className="space-y-1 p-5"><p className="text-lg font-semibold capitalize">{d.assistance ?? '—'}</p><p className="text-[15px] text-ink-muted">{d.assistance === 'full' ? 'Start with guided Easy activities, voiceover and all hint levels.' : d.assistance === 'moderate' ? 'A mix of guided and independent work.' : 'Mostly independent work; hints stay available on Easy and Medium.'}</p></div></Panel>
        <Panel title="Weak sub-skills">{d.weakSubSkills.length ? <ul className="space-y-1.5 p-5 text-[15px]">{d.weakSubSkills.map((s) => <li key={s}>{content.subSkills[s]?.label} <span className="text-sm text-ink-muted">SO {content.subSkills[s]?.objective}</span></li>)}</ul> : <p className="p-5 text-[15px] text-ink-muted">None detected.</p>}</Panel>
        <Panel title="Missing prerequisite knowledge">{d.missingPrerequisites.length ? <ul className="space-y-1.5 p-5 text-[15px]">{d.missingPrerequisites.map((o) => <li key={o}>SO {o} {content.objectives[o].title}</li>)}</ul> : <p className="p-5 text-[15px] text-ink-muted">None identified.</p>}</Panel>
      </div>
      <Panel title="Your starting point, objective by objective">
        <div className="overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead><tr className="border-b border-line text-left text-sm text-ink-muted"><th className="px-5 py-2.5 font-medium">Objective</th><th className="py-2.5 font-medium">Skill check items</th><th className="py-2.5 font-medium">Current status</th><th className="px-5 py-2.5 font-medium">Start at</th></tr></thead>
            <tbody className="divide-y divide-line">
              {assessed.map((o) => {
                const p = d.perObjective[o]!
                const rec = model.objectives[o]
                return (
                  <tr key={o}>
                    <td className="px-5 py-3"><Link to={`/so/${o}`} className="hover:underline">SO {o} {content.objectives[o].title}</Link></td>
                    <td className="py-3">{p.answered === 0 ? 'Not learned yet' : `${p.correct} of ${p.answered} correct`}{p.strong ? <span className="ml-1 text-sm text-ok">strong — verification offered</span> : null}</td>
                    <td className="py-3"><StatusPill status={rec.status} /></td>
                    <td className="px-5 py-3"><DiffBadge d={rec.recommendedDifficulty} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-sm text-ink-muted">A status needs at least two pieces of evidence, so the skill check alone gives {STATUS_LABEL.developing} or {STATUS_LABEL.needs_development} at most.{withheld.length ? ` Not presented, because a prerequisite skill was not shown: ${withheld.map((o) => `SO ${o}`).join(', ')} (${STATUS_LABEL.not_assessed}).` : ''}</p>
      </Panel>
      <div><button className="btn btn-ghost" disabled={!!model.remediation} onClick={async () => { if (await askConfirm('Retake the skill check? Previous skill-check answers will be replaced; your practice history stays.')) await appendEvents([{ type: 'diagnostic_reset', payload: {} }]) }}>Retake skill check</button></div>
    </div>
  )
}
