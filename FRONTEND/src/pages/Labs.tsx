import { useMemo, useState } from 'react'
import type { Vals } from '../content/labs'
import type { ModuleId } from '../services/api/types'
import { runC, type RunResult } from '../engine/c/interpreter'
import { recommend } from '../adaptive'
import { appendEvents, useApp } from '../state/store'
import Editor from '../components/Editor'
import { Icon } from '../components/icons'
import { CodeBlock, Link, Notice, navigate } from '../components/primitives'
import { Callout, PageHeader, Panel } from '../components/ui'
import { Visualizer } from '../components/Visualizer'

export function LabsIndex() {
  const LABS = useApp((s) => s.labs)!
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const rec = recommend(model, content)
  const modules = Object.keys(LABS) as ModuleId[]
  // Start here: the experiment that matches the student's next step, else the first one of that stage's laboratory, else the first of all
  const all = modules.flatMap((m) => LABS[m].experiments.map((e) => ({ m, e })))
  const start = (rec.objective && all.find((x) => x.e.so.includes(rec.objective!)))
    ?? (rec.objective && all.find((x) => x.m === content.objectives[rec.objective!].module))
    ?? all[0]
  const matches = !!rec.objective && start.e.so.includes(rec.objective)
  return (
    <div className="space-y-8">
      <PageHeader title="Interactive Laboratories" summary="Experiment before you code: change values, flip switches, break things on purpose, and watch memory react step by step. Laboratory work is practice only. It never counts toward a competency status." />

      <section className="cf-panel flex flex-wrap items-center justify-between gap-x-8 gap-y-3 p-5 shadow-[inset_4px_0_0_var(--accent),var(--shadow-rest)]" aria-label="Start here">
        <div className="min-w-0 max-w-3xl space-y-1">
          <p className="text-sm font-medium text-accent">Start here</p>
          <h2 className="text-xl font-semibold leading-tight">{start.e.title}</h2>
          <p className="text-[15px] text-ink-muted">{matches ? `It matches your next step, SO ${rec.objective} ${content.objectives[rec.objective!].title}.` : 'A good first experiment.'} {start.e.intro}</p>
        </div>
        <Link to={`/labs/${start.m}/${start.e.id}`} className="btn btn-primary">Open this experiment</Link>
      </section>

      <div className="grid gap-6 md:grid-cols-3">
        {modules.map((m) => {
          const mod = catalog.modules.find((x) => x.id === m)
          return (
            <section key={m} className="cf-panel flex flex-col" aria-label={LABS[m].title}>
              <div className="space-y-1 p-5">
                {mod && <div className="text-sm text-ink-muted">Stage {mod.stage} · {LABS[m].experiments.length} experiments</div>}
                <h2 className="text-lg font-semibold">{LABS[m].title}</h2>
                <p className="text-[15px] text-ink-muted">{LABS[m].intro}</p>
              </div>
              <ul className="divide-y divide-line border-t border-line">
                {LABS[m].experiments.map((e) => (
                  <li key={e.id} className="px-5 py-3">
                    <Link to={`/labs/${m}/${e.id}`} className="font-medium hover:underline">{e.title}</Link>
                    <div className="text-sm text-ink-muted">{e.so.map((so) => `SO ${so}`).join(', ')}</div>
                  </li>
                ))}
              </ul>
              <div className="mt-auto border-t border-line p-4"><Link to={`/labs/${m}`} className="btn btn-outline w-full">Open laboratory</Link></div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

export function LabPage({ module, exp }: { module: ModuleId; exp?: string }) {
  const LABS = useApp((s) => s.labs)!
  if (!LABS[module]) return <Notice tone="rose">Unknown laboratory.</Notice>
  return <LabInner module={module} exp={exp} />
}

function LabInner({ module, exp }: { module: ModuleId; exp?: string }) {
  const LABS = useApp((s) => s.labs)!
  const content = useApp((s) => s.content)!
  const lab = LABS[module]
  const dark = useApp((x) => x.settings.theme === 'dark')
  const e = lab?.experiments.find((x) => x.id === exp) ?? lab?.experiments[0]
  const [vals, setVals] = useState<Vals>(() => Object.fromEntries(e.controls.map((c) => [c.key, c.def])))
  const [free, setFree] = useState(false)
  const [freeCode, setFreeCode] = useState('')
  const [run, setRun] = useState<RunResult>()
  const [step, setStep] = useState(0)
  const code = useMemo(() => e.code(vals), [e, vals])
  const go = (src: string) => {
    const r = runC(src)
    setRun(r)
    setStep(0)
    void appendEvents([{ type: 'lab_run', payload: { module, experimentId: e.id } }])
  }
  const change = (k: string, v: string | number | boolean) => {
    const nv = { ...vals, [k]: v }
    setVals(nv)
    if (run) go(e.code(nv))
  }
  const [guess, setGuess] = useState('')
  const shown = free ? freeCode : code
  const usesHeap = /\b(malloc|calloc|realloc|free)\s*\(/.test(shown)
  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={<><Link to="/labs" className="tap hover:underline">← All laboratories</Link> · {lab.title}</>}
        title={e.title}
        summary={<span className="flex flex-wrap gap-2" aria-label="Topics this experiment covers">{e.so.map((so) => <Link key={so} to={`/so/${so}`} className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-sm text-accent hover:bg-sunken">SO {so} · {content.objectives[so].title}</Link>)}</span>}
        actions={<div className="flex flex-wrap gap-1.5" role="group" aria-label="Experiments">
          {lab.experiments.map((x) => (
            <button key={x.id} aria-pressed={x.id === e.id} onClick={() => { navigate(`/labs/${module}/${x.id}`); setVals(Object.fromEntries(x.controls.map((c) => [c.key, c.def]))); setRun(undefined); setFree(false); setGuess('') }} className={`btn btn-sm ${x.id === e.id ? 'border border-accent bg-accent-soft font-medium text-ink' : 'btn-outline text-ink-muted'}`}>{x.title}</button>
          ))}
        </div>}
      />
      <div className="grid items-start gap-4 md:grid-cols-2">
        <section className="cf-panel p-4 shadow-[inset_4px_0_0_var(--accent),var(--shadow-rest)]" aria-label="What to observe" data-testid="lab-observe">
          <h2 className="text-base font-semibold">What to observe</h2>
          <p className="mt-1 text-[15px]">{e.observe}</p>
        </section>
        <section className="cf-panel p-4" aria-label="Predict first" data-testid="lab-predict">
          <h2 className="text-base font-semibold">Predict first <span className="text-sm font-normal text-ink-muted">· practice only, never counted</span></h2>
          <p className="mt-1 text-[15px]">{e.predict.q}</p>
          <label className="mt-2 block"><span className="sr-only">Your guess (optional, not saved)</span>
            <input className="input" value={guess} onChange={(ev) => setGuess(ev.target.value)} placeholder="Your guess (optional, not saved)" />
          </label>
          {run ? <p className="mt-2 text-[15px]" data-testid="lab-predict-answer"><b>Answer:</b> {e.predict.a}</p> : <p className="mt-2 text-sm text-ink-muted">The answer appears after you run the experiment.</p>}
        </section>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="min-w-0 space-y-6">
          <Panel title="Controls">
            <div className="space-y-4 p-5">
              <p className="text-[15px] text-ink-muted">{e.intro}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {e.controls.map((c) => (
                  <label key={c.key} className="block text-sm">
                    <span className="label">{c.label}</span>
                    {c.type === 'number' && (
                      <div className="mt-1 flex items-center gap-2">
                        <input type="range" min={c.min} max={c.max} value={Number(vals[c.key])} onChange={(ev) => change(c.key, +ev.target.value)} className="flex-1 accent-[var(--accent)]" />
                        <span className="code w-8 text-right">{String(vals[c.key])}</span>
                      </div>
                    )}
                    {c.type === 'select' && (
                      <select className="input mt-1" value={String(vals[c.key])} onChange={(ev) => change(c.key, ev.target.value)}>
                        {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    )}
                    {c.type === 'toggle' && (
                      <button type="button" onClick={() => change(c.key, !vals[c.key])} className={`mt-1 flex min-h-[44px] w-full items-center justify-between rounded-md border px-3 py-2 ${vals[c.key] ? 'border-accent bg-accent-soft' : 'border-line'}`} aria-pressed={!!vals[c.key]}>
                        <span>{vals[c.key] ? 'On' : 'Off'}</span><span className={`h-5 w-9 rounded-full p-0.5 transition ${vals[c.key] ? 'bg-accent' : 'bg-line-strong'}`}><span className={`block h-4 w-4 rounded-full bg-surface transition ${vals[c.key] ? 'translate-x-4' : ''}`} /></span>
                      </button>
                    )}
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn btn-primary" onClick={() => go(free ? freeCode : code)}><Icon name="play" size={14} />Run experiment</button>
                <button className="btn btn-outline" onClick={() => { setFree(!free); setFreeCode(code) }}>{free ? 'Back to guided controls' : 'Edit the code freely'}</button>
              </div>
            </div>
          </Panel>
          <Panel title="Code">
            {free ? <div className="h-80 overflow-hidden"><Editor value={freeCode} onChange={setFreeCode} dark={dark} /></div> : <div className="p-3"><CodeBlock code={code} lines hl={run?.snapshots[step]?.line} /></div>}
            {free && <p className="border-t border-line px-3 py-1.5 text-xs text-ink-muted">Tab indents. To move on with the keyboard, press Esc, then Tab.</p>}
          </Panel>
        </div>
        <Panel className="lg:sticky lg:top-16" title="Execution and memory" aside={<span className="text-sm text-ink-muted">Simulated narration; voice is optional</span>}>
          <div className="p-5">
            {run ? (
              run.compileErrors.length ? (
                <Callout tone="error" title="Compile error (that is part of the experiment)">{run.compileErrors.map((d, i) => <div key={i} className="code text-sm">line {d.line}: {d.msg}</div>)}</Callout>
              ) : (
                <div>
                  {run.runtimeError && <div className="mb-3"><Callout tone="error" title="The simulator stopped the program">{run.runtimeError.msg}</Callout></div>}
                  <Visualizer snaps={run.snapshots} step={step} setStep={setStep} truncated={run.truncated} flow heap={usesHeap} />
                </div>
              )
            ) : <p className="text-[15px] text-ink-muted">Set the controls and press Run experiment. Change a control after running and the program re-runs automatically.</p>}
            {run?.warnings.length ? <div className="mt-2 space-y-1">{run.warnings.map((w, i) => <div key={i} className="code rounded border border-warn bg-warn-soft p-1.5 text-sm text-warn">warning: {w.msg}</div>)}</div> : null}
          </div>
        </Panel>
      </div>
    </div>
  )
}
