// The topic overview on a module page: what it is, a sample program the student can step through (read-only), common
// mistakes and key terms. Loaded on its own so the module page stays light.
import { useEffect, useRef, useState } from 'react'
import type { ModuleId } from '../services/api/types'
import { OVERVIEWS } from '../overviews/topics'
import { runC, type RunResult } from '../engine/c/interpreter'
import { useApp } from '../state/store'
import Editor from '../components/Editor'
import { useStepKeys, Visualizer } from '../components/Visualizer'
import { Icon } from '../components/icons'
import { Link } from '../components/primitives'

/** Prose with `code` spans. */
function Rich({ text }: { text: string }) {
  return <>{text.split('`').map((s, i) => (i % 2 ? <code key={i} className="code rounded bg-sunken px-1 text-[0.9em]">{s}</code> : s))}</>
}

/** One heading size for every section: clearly above the 16px body, more space above than below. */
const H3 = 'text-xl font-semibold leading-tight'
/** One small-label style (12px, muted ink: at least 6.4:1 on every surface in both themes). */
const META = 'text-[13px] font-medium leading-snug text-ink-muted'
/** One two-column grid for every row, so the right-hand sections all start at the same x. */
const ROW = 'grid gap-x-12 lg:grid-cols-2'
/** Panel headers: the code panel and the Watch it run panel share this, so their tops line up. */
const PANEL_HEAD = 'flex min-h-[60px] flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-4 py-2'

/**
 * `focus`: the page was opened from a "Read the overview" link (`?overview`), so the overview opens and scrolls into view
 * for this visit, whatever the student chose before (the caller remounts it with a key when this changes).
 * `start`: where Start practice goes, and the objective it opens (shown next to the button).
 */
export default function Overview({ module, focus, start }: { module: ModuleId; focus: boolean; start: { to: string; label: string; upNext?: string; note?: string } }) {
  const o = OVERVIEWS[module]
  const studentId = useApp((s) => s.student?.id ?? '')
  // remembered per student on this device, only as a convenience: open unless this student closed it
  const key = `cforge.overview.${studentId}.${module}`
  const [open, setOpen] = useState(() => { try { return focus || localStorage.getItem(key) !== 'closed' } catch { return true } })
  const toggle = () => { const n = !open; setOpen(n); try { localStorage.setItem(key, n ? 'open' : 'closed') } catch { /* storage unavailable */ } }
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { if (focus) requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'start' })) }, [focus])

  const [run, setRun] = useState<RunResult>()
  const runRef = useRef<HTMLElement>(null)
  const [step, setStep] = useState(0)
  useStepKeys(open && !!run?.snapshots.length, run?.snapshots.length ?? 0, setStep)
  const snap = run?.snapshots[step]

  return (
    <section ref={ref} id="overview" className="scroll-mt-20 rounded-[10px] bg-surface" aria-labelledby="overview-title" data-testid="overview">
      <h2 id="overview-title" className="text-lg font-semibold">
        <button type="button" className={`flex min-h-[56px] w-full items-center gap-3 ${open ? 'rounded-t-[10px]' : 'rounded-[10px]'} px-5 text-left hover:bg-sunken lg:px-8`} aria-expanded={open} aria-controls="overview-body" onClick={toggle}>
          <Icon name="chevronRight" size={16} className={`shrink-0 text-ink-muted transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />
          <span className="flex-1">Overview</span>
          <span className={META}>About 3 minutes</span>
        </button>
      </h2>
      <div id="overview-body" hidden={!open} className="border-t border-line px-5 pb-8 pt-8 lg:px-8">

        {/* the idea: the main paragraph, then key ideas as a plain list with a light rule */}
        <div className={`${ROW} gap-y-10`}>
          <div>
            <h3 className={H3}>What it is</h3>
            <p className="mt-3 max-w-[34rem] text-base leading-[1.6]"><Rich text={o.what} /></p>
            <h4 className="mt-8 text-lg font-semibold leading-tight">Why it matters</h4>
            <p className="mt-2 max-w-[34rem] text-[15px] leading-[1.6] text-ink-muted"><Rich text={o.why} /></p>
          </div>
          <div>
            <h3 className={H3}>Key ideas</h3>
            <ul className="cf-overview-tint mt-3 space-y-3 px-5 py-4">
              {o.keyIdeas.map((k) => <li key={k} className="text-[15px] leading-[1.6]"><Rich text={k} /></li>)}
            </ul>
          </div>
        </div>

        {/* before you practise: rows with thin dividers, no boxes */}
        <div className={`mt-12 ${ROW} gap-y-10`}>
          <div>
            <h3 className={H3}>Common mistakes</h3>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {o.mistakes.map((m) => (
                <li key={m.mistake} className="space-y-1.5 py-3 text-[15px] leading-[1.6]">
                  <p className="flex gap-2.5"><Icon name="close" size={14} className="mt-[0.3em] shrink-0 text-error" /><span><span className="sr-only">Mistake: </span><Rich text={m.mistake} /></span></p>
                  <p className="flex gap-2.5 text-ink-muted"><Icon name="check" size={14} className="mt-[0.3em] shrink-0 text-ok" /><span><b className="font-medium text-ink">Instead:</b> <Rich text={m.instead} /></span></p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className={H3}>Key terms</h3>
            <dl className="mt-3 divide-y divide-line border-y border-line">
              {o.terms.map((t) => (
                <div key={t.term} className="grid gap-x-6 gap-y-0.5 py-3 text-[15px] leading-[1.6] sm:grid-cols-[30%_minmax(0,1fr)]">
                  <dt className="font-semibold"><Rich text={t.term} /></dt>
                  <dd className="text-ink-muted"><Rich text={t.meaning.charAt(0).toUpperCase() + t.meaning.slice(1)} /></dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* the sample, last before Start practice: two panels with their tops aligned; stacked below 1024px */}
        <div className={`mt-12 ${ROW} gap-y-6`}>
          <section className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-line" aria-labelledby="overview-sample">
            <div className={PANEL_HEAD}>
              <h3 id="overview-sample" className={H3}>Sample program</h3>
              <span className={META}>main.c, read-only</span>
              {snap && <span className={`${META} ml-auto`} data-testid="overview-line">Line {snap.line}</span>}
            </div>
            {/* the activity page's dark editor, as tall as the sample */}
            <div className="cf-lab-code cf-overview-code dark flex-1 bg-canvas" role="region" aria-label="Sample program, main.c" data-testid="overview-code">
              <Editor value={o.sample} readOnly focusable follow={false} wrap height="auto" hlLine={snap?.line} />
            </div>
          </section>
          <section ref={runRef} className="cf-lab cf-overview-run flex min-w-0 flex-col overflow-hidden rounded-lg border border-line" aria-labelledby="overview-run">
            <div className={PANEL_HEAD}>
              <h3 id="overview-run" className={H3}>Watch it run</h3>
              {/* once stepping has started the step controls take over; focus moves to Next step so it is not lost */}
              {!run && <button type="button" className="btn btn-primary ml-auto min-h-[44px]" onClick={() => { setRun(runC(o.sample)); setStep(0); requestAnimationFrame(() => runRef.current?.querySelector<HTMLButtonElement>('[aria-label="Next step"]')?.focus()) }}>Step through the sample</button>}
            </div>
            <div className="flex-1 space-y-4 p-4">
              <p className="max-w-[34rem] text-[15px] leading-[1.6] text-ink-muted"><Rich text={o.watch} /></p>
              {run ? (
                <Visualizer snaps={run.snapshots} step={step} setStep={setStep} truncated={run.truncated} heap={false} callMarks voiceAndSpeed={false}
                  render={({ controls, slider, narration, memory }) => (
                    // the activity page's order: memory first, the step controls under it, then the explanation
                    <>
                      {memory}
                      <div className="space-y-2" data-testid="overview-playback">{controls}{slider}</div>
                      <div><h4 className={`${META} mb-1.5`}>What’s happening</h4>{narration}</div>
                      <div>
                        <h4 className={`${META} mb-1.5`}>Console output</h4>
                        <pre className="code whitespace-pre-wrap rounded-md bg-sunken p-3 text-[13px]" data-testid="overview-console">{snap?.out || <span className="text-ink-muted">(nothing printed yet)</span>}</pre>
                      </div>
                    </>
                  )} />
              ) : (
                <p className="text-[15px]" data-testid="overview-empty">Nothing has run yet. Select Step through the sample to run it one line at a time.</p>
              )}
            </div>
          </section>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-6">
          {start.upNext
            ? <div><p className={META}>Up next</p><p className="mt-1 text-[15px] font-medium">{start.upNext}</p></div>
            : <p className="text-[15px] text-ink-muted">{start.note}</p>}
          <Link to={start.to} className="btn btn-primary min-h-[44px]" data-testid="overview-start">{start.label}</Link>
        </div>
      </div>
    </section>
  )
}
