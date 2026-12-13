import { useEffect, useMemo, useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import type { Vals } from '../content/labs'
import type { ModuleId } from '../services/api/types'
import { runC, type RunResult } from '../engine/c/interpreter'
import { recommend } from '../adaptive'
import { appendEvents, getState, sendVisitEvents, useApp } from '../state/store'
import { beginVisit, endVisit, flushSavedVisits, saveOpenVisits } from '../state/visitStats'
import { Icon } from '../components/icons'
import { Link, Notice, Tip, navigate } from '../components/primitives'
import Editor from '../components/Editor'
import { Callout, PageHeader } from '../components/ui'
import { useStepKeys, Visualizer } from '../components/Visualizer'
import { Rich } from './Overview'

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
      <PageHeader
        title="Interactive Laboratories"
        summary="Experiment before you code. Laboratory work is practice only; it never counts toward a competency status."
        aboutLabel="About the laboratories"
        about={<p>Change values, flip switches, break things on purpose, and watch memory react step by step. Each experiment lists the objectives (SO) it helps with.</p>}
      />

      <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-[10px] bg-accent-soft p-6" aria-label="Start here">
        <div className="min-w-0 max-w-3xl space-y-1.5">
          <p className="text-sm font-medium text-accent">Start here</p>
          <h2 className="text-xl font-semibold leading-tight">{start.e.title}</h2>
          <p className="text-[15px] text-ink-muted">{matches ? `It matches your next step, SO ${rec.objective} ${content.objectives[rec.objective!].title}.` : 'A good first experiment.'} {start.e.intro}</p>
        </div>
        <Link to={`/labs/${start.m}/${start.e.id}`} className="btn btn-primary">Open this experiment</Link>
      </section>

      <div className="grid gap-x-10 gap-y-10 md:grid-cols-3 md:items-start">
        {modules.map((m) => {
          const mod = catalog.modules.find((x) => x.id === m)
          return (
            <section key={m} className="min-w-0" aria-label={LABS[m].title}>
              {mod && <div className="text-sm text-ink-muted">Stage {mod.stage}, {LABS[m].experiments.length} experiments</div>}
              <h2 className="text-lg font-semibold leading-tight">{LABS[m].title}</h2>
              <p className="mt-1 text-[15px] text-ink-muted">{LABS[m].intro}</p>
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {LABS[m].experiments.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-x-3">
                    <Link to={`/labs/${m}/${e.id}`} className="inline-flex min-h-11 items-center font-medium hover:underline">{e.title}</Link>
                    <span className="text-sm text-ink-muted">{e.so.map((so) => `SO ${so}`).join(', ')}</span>
                  </li>
                ))}
              </ul>
              <Link to={`/labs/${m}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline">Open the whole laboratory<span className="sr-only">: {LABS[m].title}</span></Link>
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
  // an experiment opens not yet run: the student chooses the setup, then runs it
  useEffect(() => {
    const v = defaults(e)
    setVals(v)
    setRun(undefined)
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
    // before the first run a choice only changes the code, so the prediction is not used up; afterwards it re-runs
    if (asked) go(e.code(nv))
  }
  const usesHeap = /\b(malloc|calloc|realloc|free)\s*\(/.test(code)
  // observe and predict starts collapsed; opening it is remembered per experiment
  const introKey = `cforge.lab.intro.${e.id}`
  const [introOpen, setIntroOpen] = useState(false)
  useEffect(() => { try { setIntroOpen(localStorage.getItem(introKey) === 'open') } catch { setIntroOpen(false) } }, [introKey])
  const toggleIntro = () => { const n = !introOpen; setIntroOpen(n); try { localStorage.setItem(introKey, n ? 'open' : 'closed') } catch { /* storage unavailable */ } }
  useStepKeys(!!run?.snapshots.length, run?.snapshots.length ?? 0, setStep)
  // follow the run inside the two cards (desktop only: on a narrow screen it would pull the page away from the controls)
  const codeRef = useRef<HTMLElement>(null)
  const memRef = useRef<HTMLElement>(null)
  const lastStep = useRef(0)
  useEffect(() => {
    if (step === lastStep.current) return
    lastStep.current = step
    if (!window.matchMedia('(min-width: 1024px)').matches) return
    ;(memRef.current?.querySelector('.changed') ?? memRef.current?.querySelector('[data-testid=active-frame]'))?.scrollIntoView({ block: 'nearest' })
  }, [step])
  const snap = run?.snapshots[step]
  const failed = snap?.kind === 'error'
  const card = 'cf-panel flex min-w-0 flex-col lg:min-h-0 lg:overflow-hidden'
  const head = 'flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line px-6'
  const at = lab.experiments.indexOf(e)
  const goTo = (i: number) => navigate(`/labs/${module}/${lab.experiments[i].id}`)
  const [pickerOpen, setPickerOpen] = useState(false)
  const arrow = 'flex w-11 items-center justify-center hover:bg-sunken disabled:cursor-not-allowed disabled:bg-sunken disabled:opacity-40'
  const codePanel = (
    <section ref={codeRef} className={card} aria-label="Code">
      <div className={`${head} max-sm:h-auto max-sm:min-h-14 max-sm:flex-wrap max-sm:py-2 whitespace-nowrap`}>
        <div className="flex items-center gap-3">
          <h2 className="text-base font-semibold" data-testid="lab-code-note">Example program</h2>
          <span className="code rounded border border-line bg-sunken px-2 py-1 text-xs text-ink-muted" data-testid="lab-file">main.c</span>
        </div>
        {snap && <span className={`text-sm font-medium ${failed ? 'text-error' : ''}`} data-testid="exec-line">Line {snap.line}: {failed ? 'stops here' : 'executing'}</span>}
      </div>
      {/* always dark: the .dark tokens scoped to the editor, so the activity page keeps following the theme */}
      <div className="cf-lab-code dark min-h-0 flex-1 overflow-hidden rounded-b-[inherit]"><Editor value={code.replace(/\n$/, '')} readOnly focusable follow={window.matchMedia('(min-width: 1024px)').matches} hlLine={failed ? undefined : snap?.line} errLine={failed ? snap.line : undefined} /></div>
    </section>
  )
  return (
    <div className="cf-activity cf-lab flex min-w-0 flex-col gap-4 lg:min-h-0 lg:flex-1">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-xl font-semibold leading-tight">{e.title}</h1>
        <span className="flex flex-wrap gap-2" aria-label="Objectives this experiment covers">{e.so.map((so) => <Tip key={so} label={content.objectives[so].title} side="bottom"><a href={`#/so/${so}`} aria-label={`SO ${so} · ${content.objectives[so].title}`} className="items-center rounded-md bg-sunken px-3 text-sm text-ink-muted hover:text-ink hover:underline">SO {so}</a></Tip>)}</span>
        <div className="ml-auto flex divide-x divide-line-strong rounded-md border border-line-strong bg-surface" role="group" aria-label="Experiment">
          <Tip label="Previous experiment" side="bottom"><button type="button" className={arrow} aria-label="Previous experiment" disabled={at === 0} onClick={() => goTo(at - 1)}><Icon name="chevronLeft" size={18} /></button></Tip>
          <Popover.Root open={pickerOpen} onOpenChange={setPickerOpen}>
            <Popover.Trigger asChild><button type="button" className="flex items-center gap-2 px-4 text-sm font-medium hover:bg-sunken" data-testid="lab-picker">Experiment {at + 1} of {lab.experiments.length}<Icon name="chevronDown" size={16} /></button></Popover.Trigger>
            <Popover.Portal>
              <Popover.Content align="end" sideOffset={6} aria-label="Experiments" className="cf-activity z-[60] w-80 max-w-[90vw] rounded-md border border-line-strong bg-surface p-1 text-ink shadow-[var(--shadow-overlay)]">
                {lab.experiments.map((x, i) => (
                  <button key={x.id} aria-current={x.id === e.id || undefined} onClick={() => { setPickerOpen(false); goTo(i) }} className={`block w-full rounded px-3 text-left text-sm hover:bg-sunken ${x.id === e.id ? 'bg-sunken font-semibold' : ''}`}>{i + 1}. {x.title}</button>
                ))}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
          <Tip label="Next experiment" side="bottom"><button type="button" className={arrow} aria-label="Next experiment" disabled={at === lab.experiments.length - 1} onClick={() => goTo(at + 1)}><Icon name="chevronRight" size={18} /></button></Tip>
        </div>
      </header>

      <section className="cf-panel shrink-0" aria-label="Setup">
        <button type="button" className="flex min-h-[44px] w-full items-center gap-2 border-b border-line px-6 text-left text-base font-medium hover:bg-sunken" aria-expanded={introOpen} aria-controls="lab-intro" onClick={toggleIntro}><Icon name="chevronRight" size={16} className={`transition-transform ${introOpen ? 'rotate-90' : ''}`} />What to observe · Predict first</button>
        <div id="lab-intro" hidden={!introOpen} className="scroll-thin max-h-[30vh] overflow-auto border-b border-line">
          <div className="grid md:grid-cols-2 md:divide-x md:divide-line">
            <div className="px-6 py-4" data-testid="lab-observe">
              <h2 className="text-base font-semibold">What to observe</h2>
              <p className="mt-0.5 text-sm">{e.observe}</p>
              <p className="mt-1.5 text-sm text-ink-muted"><b className="font-medium text-ink">Try it:</b> {e.intro}</p>
            </div>
            <div className="px-6 py-4" data-testid="lab-predict">
              <h2 className="text-base font-semibold">Predict first <span className="text-sm font-normal text-ink-muted">· practice only, never counted</span></h2>
              <p className="mt-0.5 text-sm">{e.predict.q}</p>
              {asked && run ? (
                <div className="mt-1.5 space-y-0.5 text-sm">
                  {predicted && <p data-testid="lab-predict-yours"><b>You predicted:</b> {predicted}</p>}
                  <p data-testid="lab-predict-answer"><b>Answer:</b> {e.predict.a}</p>
                </div>
              ) : (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <label className="min-w-[12rem] flex-1"><span className="sr-only">Your prediction (optional, saved as practice)</span><input className="input" maxLength={300} value={guess} onChange={(ev) => setGuess(ev.target.value)} placeholder="Your prediction (optional, saved as practice)" /></label>
                  <span className="text-sm text-ink-muted">The answer appears after you run the experiment.</span>
                </div>
              )}
            </div>
          </div>
        </div>
        {/* one row for every experiment: each label above its control (long labels wrap), controls 44px high and
            aligned on the bottom edge, Run experiment last */}
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4 p-6">
          {e.controls.map((c) => (
            <label key={`${e.id}.${c.key}`} className="flex min-w-0 max-w-full flex-col items-start text-sm">
              <span className="label mb-2 max-w-[14rem]"><Rich text={c.label} /></span>
              {c.type === 'number' && <input type="number" className="input h-11 !w-24" min={c.min} max={c.max} defaultValue={Number(vals[c.key] ?? c.def)} onChange={(ev) => { const n = ev.target.valueAsNumber; if (Number.isInteger(n) && n >= c.min && n <= c.max) change(c.key, n) }} />}
              {c.type === 'select' && (
                <select className="input h-11 !w-auto max-w-full" value={String(vals[c.key])} onChange={(ev) => change(c.key, ev.target.value)}>
                  {c.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              )}
              {c.type === 'toggle' && (
                <select className="input h-11 !w-auto" value={vals[c.key] ? 'on' : 'off'} onChange={(ev) => change(c.key, ev.target.value === 'on')}>
                  <option value="on">On</option><option value="off">Off</option>
                </select>
              )}
            </label>
          ))}
          <button className="btn btn-primary w-full justify-center sm:ml-auto sm:w-auto" onClick={() => go(code)}><Icon name="play" size={14} />Run experiment</button>
        </div>
      </section>

      <div className="grid gap-4 lg:min-h-[280px] lg:flex-1 lg:grid-cols-2 lg:grid-rows-1">
        {codePanel}
        <section ref={memRef} className={card} aria-label="Execution and memory">
          <div className={head}>
            <h2 className="text-base font-semibold">Execution and memory</h2>
          </div>
          <div className="scroll-thin min-h-0 flex-1 space-y-4 overflow-auto px-6 py-4">
            {run && !run.compileErrors.length ? (
              <Visualizer snaps={run.snapshots} step={step} setStep={setStep} truncated={run.truncated} heap={usesHeap} statsKey={statsKey} callMarks
                render={({ controls, slider, narration, memory }) => (
                  <>
                    {run.runtimeError && <Callout tone="error" title="The program stopped with an error">{run.runtimeError.msg}</Callout>}
                    {memory}
                    <div className="space-y-2" data-testid="lab-playback">{controls}{slider}</div>
                    <div><h3 className="label mb-1">What’s happening</h3>{narration}</div>
                    <div>
                      <h3 className="label mb-1">Console output</h3>
                      <pre className="code whitespace-pre-wrap rounded-md bg-sunken p-3 text-[13px]" data-testid="lab-console">{snap?.out || <span className="text-ink-faint">(nothing printed yet)</span>}</pre>
                    </div>
                    {run.warnings.length ? <div className="space-y-1">{run.warnings.map((w, i) => <div key={i} className="code rounded border border-warn bg-warn-soft p-1.5 text-sm text-warn">warning: {w.msg}</div>)}</div> : null}
                  </>
                )} />
            ) : run?.compileErrors.length ? (
              <Callout tone="error" title="Compile error (that is part of the experiment)">{e.id === 'const' && <p className="mb-1 text-sm" data-testid="lab-expected-fail">This program is meant to fail to compile. Read the error to see what const protects.</p>}{run.compileErrors.map((d, i) => <div key={i} className="code text-sm">line {d.line}: {d.msg}</div>)}</Callout>
            ) : (
              <div className="flex min-h-full flex-col items-center justify-center gap-2 py-8 text-center">
                <Icon name="flask" size={32} className="text-ink-faint" />
                <h3 className="text-base font-semibold">Nothing has run yet</h3>
                <p className="max-w-[40ch] text-sm text-ink-muted">Pick a setup, predict what will happen, then select Run experiment.</p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
