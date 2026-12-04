import { useEffect, useMemo, useRef, useState } from 'react'
import type { Vals } from '../content/labs'
import type { ModuleId } from '../services/api/types'
import { runC, type RunResult } from '../engine/c/interpreter'
import { recommend } from '../adaptive'
import { appendEvents, getState, sendVisitEvents, useApp } from '../state/store'
import { beginVisit, endVisit, flushSavedVisits, saveOpenVisits } from '../state/visitStats'
import { Icon } from '../components/icons'
import { CodeBlock, Link, Notice, navigate } from '../components/primitives'
import { Callout, PageHeader } from '../components/ui'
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

/** D29 / FR-PG-10: one engagement record per visit of an experiment (visible time, visualizer steps viewed, playback),
 *  sent as `lab_left` when the student moves to another experiment or page. Supplementary only: never competency evidence. */
function useLabVisit(module: ModuleId, experimentId: string, key: string) {
  useEffect(() => {
    let visible = 0
    let shownAt: number | null = document.visibilityState === 'visible' ? performance.now() : null
    const studentId = getState().student?.id ?? ''
    const visitId = beginVisit({ studentId, type: 'lab_left', key, base: { module, experimentId },
      activeMs: () => visible + (shownAt === null ? 0 : performance.now() - shownAt) })
    void flushSavedVisits(studentId, sendVisitEvents)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') shownAt ??= performance.now()
      else { if (shownAt !== null) { visible += performance.now() - shownAt; shownAt = null } saveOpenVisits() }
    }
    const leave = () => { void endVisit(visitId, sendVisitEvents) }
    document.addEventListener('visibilitychange', onVisibility)
    addEventListener('pagehide', leave)
    return () => { document.removeEventListener('visibilitychange', onVisibility); removeEventListener('pagehide', leave); leave() }
  }, [module, experimentId, key])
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
  const e = lab?.experiments.find((x) => x.id === exp) ?? lab?.experiments[0]
  const defaults = (x: typeof e): Vals => Object.fromEntries(x.controls.map((c) => [c.key, c.def]))
  const [vals, setVals] = useState<Vals>(() => defaults(e))
  const [run, setRun] = useState<RunResult>()
  const [step, setStep] = useState(0)
  const [asked, setAsked] = useState(false) // the student has run it themselves: only then is the predict-first answer shown
  const [guess, setGuess] = useState('')
  const [predicted, setPredicted] = useState('') // the prediction recorded with the first run (FR-PG-04)
  const code = useMemo(() => e.code(vals), [e, vals])
  const statsKey = `lab:${module}/${e.id}`
  useLabVisit(module, e.id, statsKey)
  // every experiment opens already run with its default controls, paused at step 1, so the right column is never empty
  useEffect(() => {
    const v = defaults(e)
    setVals(v)
    setRun(runC(e.code(v)))
    setStep(0)
    setAsked(false)
    setGuess('')
    setPredicted('')
  }, [e.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // FR-PG-02: only the experiment's predefined program runs here, built from the controls; student code never runs in a
  // laboratory. FR-PG-04/10: a prediction typed before the first run is recorded with that run, as formative evidence only.
  const go = (src: string) => {
    const r = runC(src)
    setRun(r)
    setStep(0)
    const prediction = !asked ? guess.trim().slice(0, 300) : ''
    if (prediction) setPredicted(prediction)
    setAsked(true)
    void appendEvents([{ type: 'lab_run', payload: { module, experimentId: e.id, ...(prediction ? { prediction } : {}) } }])
  }
  const change = (k: string, v: string | number | boolean) => {
    const nv = { ...vals, [k]: v }
    setVals(nv)
    go(e.code(nv))
  }
  const usesHeap = /\b(malloc|calloc|realloc|free)\s*\(/.test(code)
  // the intro card can collapse to one line; the choice is remembered per experiment
  const introKey = `cforge.lab.intro.${e.id}`
  const [introOpen, setIntroOpen] = useState(true)
  useEffect(() => { try { setIntroOpen(localStorage.getItem(introKey) !== 'closed') } catch { setIntroOpen(true) } }, [introKey])
  const toggleIntro = () => { const n = !introOpen; setIntroOpen(n); try { localStorage.setItem(introKey, n ? 'open' : 'closed') } catch { /* storage unavailable */ } }
  // follow the run: keep the highlighted code line and the changed value in view while stepping (focus never moves)
  const codeRef = useRef<HTMLDivElement>(null)
  const memRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const lastStep = useRef(0)
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 1023px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)')
    const f = () => setNarrow(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  useEffect(() => {
    if (step === lastStep.current) return
    lastStep.current = step
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    const off = (barRef.current?.offsetHeight ?? 150) + 49 + 12 // top bar + sticky playback bar + a little air
    const targets = [codeRef.current?.querySelector<HTMLElement>('.cf-line-hl'), memRef.current?.querySelector<HTMLElement>('.changed') ?? memRef.current?.querySelector<HTMLElement>('[data-testid=active-frame]')]
    // one scroll that brings both into view if it can (two smooth scrolls would cancel each other)
    const need = (t?: HTMLElement | null) => {
      if (!t) return 0
      const r = t.getBoundingClientRect()
      return r.top < off ? r.top - off : r.bottom > window.innerHeight - 16 ? r.bottom - (window.innerHeight - 16) : 0
    }
    const [dc, dm] = [need(targets[0]), need(targets[1])]
    const dy = dc && dm && Math.sign(dc) === Math.sign(dm) ? (Math.abs(dc) > Math.abs(dm) ? dc : dm) : dc || dm
    if (dy) window.scrollBy({ top: dy, behavior })
  }, [step])
  const codePanel = (
    <section ref={codeRef} className="cf-panel min-w-0" aria-label="Code">
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-2">
        <h2 className="text-base font-semibold">Code</h2>
        <span className="text-sm text-ink-muted" data-testid="lab-simulation-note">Prepared simulation, not your program</span>
      </div>
      <div className="p-3"><CodeBlock code={code} lines hl={run?.snapshots[step]?.line} className="!overflow-visible !border-0 !bg-transparent !p-0 text-sm" /></div>
    </section>
  )
  return (
    <div className="min-w-0 space-y-3">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5">
          <div className="text-sm text-ink-muted"><Link to="/labs" className="tap hover:underline">← All laboratories</Link> · {lab.title}</div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Experiments">
            {lab.experiments.map((x) => (
              <button key={x.id} aria-pressed={x.id === e.id} onClick={() => navigate(`/labs/${module}/${x.id}`)} className={`btn btn-sm ${x.id === e.id ? 'border border-accent bg-accent-soft font-medium text-ink' : 'btn-outline text-ink-muted'}`}>{x.title}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.01em]">{e.title}</h1>
          <span className="flex flex-wrap gap-2" aria-label="Objectives this experiment covers">{e.so.map((so) => <Link key={so} to={`/so/${so}`} className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-sm text-accent hover:bg-sunken">SO {so} · {content.objectives[so].title}</Link>)}</span>
        </div>
      </header>

      {introOpen ? (
        <section className="cf-panel grid md:grid-cols-2 md:divide-x md:divide-line" aria-label="Observe and predict">
          <div className="relative px-4 py-3 shadow-[inset_4px_0_0_var(--accent)]" data-testid="lab-observe">
            <h2 className="text-base font-semibold">What to observe</h2>
            <p className="mt-0.5 text-sm">{e.observe}</p>
            <p className="mt-1.5 text-sm text-ink-muted"><b className="font-medium text-ink">Try it:</b> {e.intro}</p>
          </div>
          <div className="px-4 py-3" data-testid="lab-predict">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-base font-semibold">Predict first <span className="text-sm font-normal text-ink-muted">· practice only, never counted</span></h2>
              <button className="btn btn-ghost btn-sm shrink-0" aria-expanded onClick={toggleIntro}>Hide</button>
            </div>
            <p className="mt-0.5 text-sm">{e.predict.q}</p>
            <div className="mt-1.5 grid">
              <div className={`col-start-1 row-start-1 flex flex-wrap items-center gap-x-3 gap-y-1 ${asked && run ? 'invisible' : ''}`}>
                <label className="min-w-[12rem] flex-1"><span className="sr-only">Your prediction (optional, saved as practice)</span><input className="input" maxLength={300} value={guess} onChange={(ev) => setGuess(ev.target.value)} placeholder="Your prediction (optional, saved as practice)" /></label>
                <span className="text-sm text-ink-muted">The answer appears after you run the experiment.</span>
              </div>
              <div className={`col-start-1 row-start-1 space-y-0.5 text-sm ${asked && run ? '' : 'invisible'}`}>
                {predicted && <p data-testid="lab-predict-yours"><b>You predicted:</b> {predicted}</p>}
                <p data-testid="lab-predict-answer"><b>Answer:</b> {e.predict.a}</p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="cf-panel flex items-center justify-between gap-3 px-4 py-2 shadow-[inset_4px_0_0_var(--accent)]" aria-label="Observe and predict">
          <span className="text-sm font-medium">What to observe · Predict first</span>
          <button className="btn btn-ghost btn-sm" aria-expanded={false} onClick={toggleIntro}>Show</button>
        </section>
      )}

      <section className="cf-panel flex flex-wrap items-end gap-x-5 gap-y-3 px-4 py-2.5" aria-label="Controls">
        {e.controls.map((c) => (
          <label key={c.key} className="block text-sm">
            <span className="label">{c.label}</span>
            {c.type === 'number' && (
              <div className="mt-1 flex h-9 items-center gap-2">
                <input type="range" min={c.min} max={c.max} value={Number(vals[c.key])} onChange={(ev) => change(c.key, +ev.target.value)} className="w-40 accent-[var(--accent)]" />
                <span className="code w-8 text-right">{String(vals[c.key])}</span>
              </div>
            )}
            {c.type === 'select' && (
              <select className="input mt-1 !w-auto min-w-[10rem]" value={String(vals[c.key])} onChange={(ev) => change(c.key, ev.target.value)}>
                {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            )}
            {c.type === 'toggle' && (
              <button type="button" onClick={() => change(c.key, !vals[c.key])} className={`mt-1 flex h-9 min-w-[7rem] items-center justify-between gap-3 rounded-md border px-3 ${vals[c.key] ? 'border-accent bg-accent-soft' : 'border-line'}`} aria-pressed={!!vals[c.key]}>
                <span>{vals[c.key] ? 'On' : 'Off'}</span><span className={`h-5 w-9 rounded-full p-0.5 transition ${vals[c.key] ? 'bg-accent' : 'bg-line-strong'}`}><span className={`block h-4 w-4 rounded-full bg-surface transition ${vals[c.key] ? 'translate-x-4' : ''}`} /></span>
              </button>
            )}
          </label>
        ))}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button className="btn btn-primary" onClick={() => go(code)}><Icon name="play" size={14} />Run experiment</button>
        </div>
      </section>

      {run && !run.compileErrors.length ? (
        <Visualizer
          snaps={run.snapshots}
          step={step}
          setStep={setStep}
          truncated={run.truncated}
          heap={usesHeap}
          compact={narrow}
          statsKey={statsKey}
          render={({ controls, slider, narration, memory }) => (
            <>
              {/* the playback bar and the narration stay under the top bar while the lab scrolls */}
              <div ref={barRef} className="cf-panel sticky top-[49px] z-10 grid min-w-0 gap-x-4 gap-y-2 px-3 py-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] max-lg:grid-cols-[minmax(0,1fr)] lg:px-4 lg:py-2.5" data-testid="lab-playback">
                <div className="order-2 min-w-0 lg:order-1">{narration}</div>
                <div className="order-1 min-w-0 space-y-2 lg:order-2">{controls}{!narrow && slider}</div>
              </div>
              <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                {codePanel}
                <section ref={memRef} className="cf-panel min-w-0" aria-label="Execution and memory">
                  <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-2">
                    <h2 className="text-base font-semibold">Execution and memory</h2>
                    <span className="text-sm text-ink-muted">Simulated narration; voice is optional</span>
                  </div>
                  <div className="space-y-3 p-4">
                    {run.runtimeError && <Callout tone="error" title="The simulator stopped the program">{run.runtimeError.msg}</Callout>}
                    {memory}
                    {run.warnings.length ? <div className="space-y-1">{run.warnings.map((w, i) => <div key={i} className="code rounded border border-warn bg-warn-soft p-1.5 text-sm text-warn">warning: {w.msg}</div>)}</div> : null}
                  </div>
                </section>
              </div>
            </>
          )}
        />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          {codePanel}
          <section className="cf-panel min-w-0" aria-label="Execution and memory">
            <h2 className="border-b border-line px-4 py-2 text-base font-semibold">Execution and memory</h2>
            <div className="p-4">
              {run?.compileErrors.length
                ? <Callout tone="error" title="Compile error (that is part of the experiment)">{e.id === 'const' && <p className="mb-1 text-sm" data-testid="lab-expected-fail">This program is meant to fail to compile. Read the error to see what const protects.</p>}{run.compileErrors.map((d, i) => <div key={i} className="code text-sm">line {d.line}: {d.msg}</div>)}</Callout>
                : <p className="text-[15px] text-ink-muted">Running…</p>}
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
