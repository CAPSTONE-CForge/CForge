import { useMemo, useState } from 'react'
import type { Vals } from '../content/labs'
import type { ModuleId } from '../services/api/types'
import { runC, type RunResult } from '../engine/c/interpreter'
import { appendEvents, useApp } from '../state/store'
import Editor from '../components/Editor'
import { Card, CodeBlock, Link, Notice, Pill, navigate } from '../components/primitives'
import { Visualizer } from '../components/Visualizer'

export function LabsIndex() {
  const LABS = useApp((s) => s.labs)!
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Interactive Laboratories</h1>
        <p className="text-sm text-slate-500">Experiment before you code: change values, flip switches, break things on purpose, and watch memory react step by step. Laboratory work is formative — it never counts toward competency.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {(Object.keys(LABS) as ModuleId[]).map((m) => (
          <Card key={m} title={LABS[m].title}>
            <p className="text-sm text-slate-600 dark:text-slate-300">{LABS[m].intro}</p>
            <ul className="mt-3 space-y-1 text-sm">
              {LABS[m].experiments.map((e) => <li key={e.id}><Link to={`/labs/${m}/${e.id}`} className="text-brand-600 hover:underline">{e.title}</Link> <span className="text-xs text-slate-400">SO {e.so.join(', ')}</span></li>)}
            </ul>
            <Link to={`/labs/${m}`} className="btn-outline btn-sm mt-3">Open laboratory</Link>
          </Card>
        ))}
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
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link to="/labs" className="text-xs text-slate-500 hover:underline">← Laboratories</Link>
          <h1 className="text-2xl font-bold">{lab.title}</h1>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {lab.experiments.map((x) => (
            <button key={x.id} onClick={() => { navigate(`/labs/${module}/${x.id}`); setVals(Object.fromEntries(x.controls.map((c) => [c.key, c.def]))); setRun(undefined); setFree(false) }} className={`rounded-full px-3 py-1 text-xs font-medium ${x.id === e.id ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'}`}>{x.title}</button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="space-y-4">
          <Card title={e.title} right={<div className="flex gap-1">{e.so.map((so) => <Link key={so} to={`/so/${so}`}><Pill tone="sky">SO {so}</Pill></Link>)}</div>}>
            <p className="text-sm">{e.intro}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {e.controls.map((c) => (
                <label key={c.key} className="block text-sm">
                  <span className="label">{c.label}</span>
                  {c.type === 'number' && (
                    <div className="mt-1 flex items-center gap-2">
                      <input type="range" min={c.min} max={c.max} value={Number(vals[c.key])} onChange={(ev) => change(c.key, +ev.target.value)} className="flex-1 accent-brand-600" />
                      <span className="code w-8 text-right">{String(vals[c.key])}</span>
                    </div>
                  )}
                  {c.type === 'select' && (
                    <select className="input mt-1" value={String(vals[c.key])} onChange={(ev) => change(c.key, ev.target.value)}>
                      {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  )}
                  {c.type === 'toggle' && (
                    <button type="button" onClick={() => change(c.key, !vals[c.key])} className={`mt-1 flex w-full items-center justify-between rounded-lg border px-3 py-2 ${vals[c.key] ? 'border-brand-400 bg-brand-50 dark:bg-brand-950' : 'border-slate-300 dark:border-slate-700'}`} aria-pressed={!!vals[c.key]}>
                      <span>{vals[c.key] ? 'On' : 'Off'}</span><span className={`h-5 w-9 rounded-full p-0.5 transition ${vals[c.key] ? 'bg-brand-600' : 'bg-slate-300'}`}><span className={`block h-4 w-4 rounded-full bg-white transition ${vals[c.key] ? 'translate-x-4' : ''}`} /></span>
                    </button>
                  )}
                </label>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn-primary" onClick={() => go(free ? freeCode : code)}>▶ Run experiment</button>
              <button className="btn-outline" onClick={() => { setFree(!free); setFreeCode(code) }}>{free ? 'Back to guided controls' : 'Edit the code freely'}</button>
            </div>
          </Card>
          <Card title="Code">
            {free ? <div className="h-80 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700"><Editor value={freeCode} onChange={setFreeCode} dark={dark} /></div> : <CodeBlock code={code} lines hl={run?.snapshots[step]?.line} />}
          </Card>
          <Notice tone="violet" title="What to observe">{e.observe}</Notice>
        </div>
        <Card title="Execution and memory" sub="Simulated AI narration explains each step; turn on voice for a spoken explanation">
          {run ? (
            run.compileErrors.length ? (
              <Notice tone="rose" title="Compile error (that is part of the experiment)">{run.compileErrors.map((d, i) => <div key={i} className="code text-xs">line {d.line}: {d.msg}</div>)}</Notice>
            ) : (
              <div className="h-[70vh] min-h-[480px]">
                {run.runtimeError && <Notice tone="rose" title="The simulator stopped the program">{run.runtimeError.msg}</Notice>}
                <Visualizer snaps={run.snapshots} step={step} setStep={setStep} truncated={run.truncated} />
              </div>
            )
          ) : <Notice tone="slate">Set the controls and press <b>Run experiment</b>. Change a control after running and the program re-runs automatically.</Notice>}
          {run?.warnings.length ? <div className="mt-2 space-y-1">{run.warnings.map((w, i) => <div key={i} className="code rounded bg-amber-50 p-1.5 text-[11px] text-amber-800 dark:bg-amber-950 dark:text-amber-200">warning: {w.msg}</div>)}</div> : null}
        </Card>
      </div>
      <p className="text-xs text-slate-500">Related objectives: {e.so.map((so) => `SO ${so} ${content.objectives[so].title}`).join(' · ')}</p>
    </div>
  )
}
