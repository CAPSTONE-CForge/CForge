// The topic overview on a module page: what it is, a sample program the student can step through (read-only), common
// mistakes and key terms. Loaded on its own so the module page stays light.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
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
const ROW = 'grid gap-6 lg:grid-cols-2'
/** Panel headers: the code panel and the Watch it run panel share this, so their tops line up. */
const PANEL_HEAD = 'flex min-h-[60px] flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-4 py-2'

/** The one card style of the overview: border, radius, a 60px header row with its title and a divider, 16px content padding.
 *  `flush`: the content runs to the card edges (the code editor). */
function Card({ id, title, head, flush, className = '', sectionRef, children }: { id: string; title: string; head?: ReactNode; flush?: boolean; className?: string; sectionRef?: RefObject<HTMLElement | null>; children: ReactNode }) {
  return (
    <section ref={sectionRef} className={`${className} flex min-w-0 flex-col overflow-hidden rounded-lg border border-line`} aria-labelledby={id}>
      <div className={PANEL_HEAD}>
        <h3 id={id} className={H3}>{title}</h3>
        {head}
      </div>
      <div className={`flex flex-1 flex-col ${flush ? '' : 'p-4'}`}>{children}</div>
    </section>
  )
}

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

        {/* three rows of cards on one shared grid: both cards in a row stretch to the same height */}
        <div className={ROW}>
          <Card id="overview-what" title="What it is">
            <p className="text-base leading-[1.6]"><Rich text={o.what} /></p>
            <h4 className="mt-6 text-lg font-semibold leading-tight">Why it matters</h4>
            <p className="mt-2 text-[15px] leading-[1.6] text-ink-muted"><Rich text={o.why} /></p>
          </Card>
          <Card id="overview-ideas" title="Key ideas">
            <ul className="space-y-3">
              {o.keyIdeas.map((k) => <li key={k} className="text-[15px] leading-[1.6]"><Rich text={k} /></li>)}
            </ul>
          </Card>

          <Card id="overview-mistakes" title="Common mistakes">
            <ul className="-my-3 divide-y divide-line">
              {o.mistakes.map((m) => (
                <li key={m.mistake} className="space-y-1.5 py-3 text-[15px] leading-[1.6]">
                  <p className="flex gap-2.5"><Icon name="close" size={14} className="mt-[0.3em] shrink-0 text-error" /><span><span className="sr-only">Mistake: </span><Rich text={m.mistake} /></span></p>
                  <p className="flex gap-2.5 text-ink-muted"><Icon name="check" size={14} className="mt-[0.3em] shrink-0 text-ok" /><span><b className="font-medium text-ink">Instead:</b> <Rich text={m.instead} /></span></p>
                </li>
              ))}
            </ul>
          </Card>
          <Card id="overview-terms" title="Key terms">
            <dl className="-my-3 divide-y divide-line">
              {o.terms.map((t) => (
                <div key={t.term} className="grid gap-x-6 gap-y-0.5 py-3 text-[15px] leading-[1.6] sm:grid-cols-[30%_minmax(0,1fr)]">
                  <dt className="font-semibold"><Rich text={t.term} /></dt>
                  <dd className="text-ink-muted"><Rich text={t.meaning.charAt(0).toUpperCase() + t.meaning.slice(1)} /></dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card id="overview-sample" title="Sample program" flush
            head={<><span className={META}>main.c, read-only</span>{snap && <span className={`${META} ml-auto`} data-testid="overview-line">Line {snap.line}</span>}</>}>
            {/* the activity page's dark editor; its dark background fills the card */}
            <div className="cf-lab-code cf-overview-code dark flex-1 bg-canvas" role="region" aria-label="Sample program, main.c" data-testid="overview-code">
              <Editor value={o.sample} readOnly focusable follow={false} wrap height="auto" hlLine={snap?.line} />
            </div>
          </Card>
          <Card id="overview-run" title="Watch it run" sectionRef={runRef} className="cf-lab cf-overview-run"
            head={!run && <button type="button" className="btn btn-primary ml-auto min-h-[44px]" onClick={() => { setRun(runC(o.sample)); setStep(0); requestAnimationFrame(() => runRef.current?.querySelector<HTMLButtonElement>('[aria-label="Next step"]')?.focus()) }}>Step through the sample</button>}>
            {/* once stepping has started the step controls take over; focus moves to Next step so it is not lost */}
            <div className="flex flex-1 flex-col gap-4">
              <p className="text-[15px] leading-[1.6] text-ink-muted"><Rich text={o.watch} /></p>
              {run ? (
                <Visualizer snaps={run.snapshots} step={step} setStep={setStep} truncated={run.truncated} heap={false} callMarks voiceAndSpeed={false} silentStepMs={900}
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
                // before stepping: the empty state sits in the middle of the free space
                <p className="flex flex-1 items-center justify-center py-6 text-center text-[15px]" data-testid="overview-empty">Nothing has run yet. Select Step through the sample to run it one line at a time.</p>
              )}
            </div>
          </Card>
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
