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

const H3 = 'text-[15px] font-semibold leading-snug'
const READ = 'text-[15px] leading-relaxed'

/**
 * `focus`: the page was opened from a "Read the overview" link (`?overview`), so the overview opens and scrolls into view
 * for this visit, whatever the student chose before (the caller remounts it with a key when this changes).
 * `start`: where Start practice goes, and the objective it opens (shown next to the button).
 */
export default function Overview({ module, focus, start }: { module: ModuleId; focus: boolean; start: { to: string; label: string; next: string } }) {
  const o = OVERVIEWS[module]
  const studentId = useApp((s) => s.student?.id ?? '')
  // remembered per student on this device, only as a convenience: open unless this student closed it
  const key = `cforge.overview.${studentId}.${module}`
  const [open, setOpen] = useState(() => { try { return focus || localStorage.getItem(key) !== 'closed' } catch { return true } })
  const toggle = () => { const n = !open; setOpen(n); try { localStorage.setItem(key, n ? 'open' : 'closed') } catch { /* storage unavailable */ } }
  const ref = useRef<HTMLElement>(null)
  useEffect(() => { if (focus) requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'start' })) }, [focus])

  const [run, setRun] = useState<RunResult>()
  const [step, setStep] = useState(0)
  useStepKeys(open && !!run?.snapshots.length, run?.snapshots.length ?? 0, setStep)
  const snap = run?.snapshots[step]
  const lines = o.sample.split(/\r?\n/).length

  return (
    <section ref={ref} id="overview" className="cf-panel scroll-mt-20" aria-labelledby="overview-title" data-testid="overview">
      <h2 id="overview-title" className="text-lg font-semibold">
        <button type="button" className="flex min-h-[52px] w-full items-center gap-3 rounded-[inherit] px-5 text-left hover:bg-sunken" aria-expanded={open} aria-controls="overview-body" onClick={toggle}>
          <Icon name="chevronRight" size={16} className={`shrink-0 text-ink-muted transition-transform ${open ? 'rotate-90' : ''}`} />
          <span className="flex-1">Overview</span>
          <span className="text-sm font-normal text-ink-muted">About 3 minutes</span>
        </button>
      </h2>
      <div id="overview-body" hidden={!open} className="space-y-10 border-t border-line px-5 py-6 lg:px-6">

        {/* the idea: one reading column, key ideas beside it in their own box */}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-10">
          <div className="max-w-[68ch] space-y-5">
            <div><h3 className={H3}>What it is</h3><p className={`mt-1.5 ${READ}`}><Rich text={o.what} /></p></div>
            <div><h3 className={H3}>Why it matters</h3><p className={`mt-1.5 ${READ} text-ink-muted`}><Rich text={o.why} /></p></div>
          </div>
          <div className="self-start rounded-lg bg-sunken p-4">
            <h3 className={H3}>Key ideas</h3>
            <ul className="mt-2 space-y-2.5">
              {o.keyIdeas.map((k) => (
                <li key={k} className={`flex gap-2.5 ${READ}`}>
                  <span className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                  <span><Rich text={k} /></span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* the sample: code on the left stays in view while the run on the right grows */}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <section className="min-w-0 lg:sticky lg:top-20" aria-labelledby="overview-sample">
            <h3 id="overview-sample" className={H3}>Sample program</h3>
            <div className="mt-2 overflow-hidden rounded-lg border border-line" role="region" aria-label="Sample program, main.c">
              <div className="flex h-10 items-center gap-3 border-b border-line bg-surface px-4 text-sm">
                <span className="code text-ink">main.c</span>
                <span className="text-ink-muted">Read-only</span>
                {snap && <span className="ml-auto font-medium" data-testid="overview-line">Line {snap.line}</span>}
              </div>
              {/* always dark, like the code in activities and laboratories; tall enough for every line (about 19.6px each) */}
              <div className="cf-lab-code dark" style={{ height: `${lines * 19.6 + 12}px` }}><Editor value={o.sample} readOnly focusable follow={false} hlLine={snap?.line} /></div>
            </div>
          </section>
          <section className="cf-lab min-w-0" aria-labelledby="overview-run">
            <h3 id="overview-run" className={H3}>Watch it run</h3>
            <p className={`mt-1.5 ${READ} text-ink-muted`}><Rich text={o.watch} /></p>
            {run ? (
              <div className="mt-4 space-y-4">
                <Visualizer snaps={run.snapshots} step={step} setStep={setStep} truncated={run.truncated} heap={false} callMarks
                  render={({ controls, slider, narration, memory }) => (
                    <>
                      <div className="space-y-2" data-testid="overview-playback">{controls}{slider}</div>
                      <div><h4 className="label mb-1">What’s happening</h4>{narration}</div>
                      {memory}
                      <div>
                        <h4 className="label mb-1">Console output</h4>
                        <pre className="code whitespace-pre-wrap rounded-md bg-sunken p-3 text-[13px]" data-testid="overview-console">{snap?.out || <span className="text-ink-muted">(nothing printed yet)</span>}</pre>
                      </div>
                    </>
                  )} />
              </div>
            ) : (
              <div className="mt-4 flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line-strong px-6 py-10 text-center">
                <Icon name="play" size={24} className="text-ink-muted" />
                <p className="max-w-[36ch] text-[15px] text-ink-muted">Run the sample one line at a time. The call stack, values and teaching addresses update at each step.</p>
                <button type="button" className="btn btn-primary min-h-[44px]" onClick={() => { setRun(runC(o.sample)); setStep(0) }}>Step through the sample</button>
              </div>
            )}
          </section>
        </div>

        {/* before you practise: mistakes and terms, each in its own quiet list */}
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-10">
          <div>
            <h3 className={H3}>Common mistakes</h3>
            <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
              {o.mistakes.map((m) => (
                <li key={m.mistake} className={`space-y-1.5 px-4 py-3 ${READ}`}>
                  <p className="flex gap-2"><Icon name="close" size={16} className="mt-[0.2em] shrink-0 text-error" /><span><span className="sr-only">Mistake: </span><Rich text={m.mistake} /></span></p>
                  <p className="flex gap-2 text-ink-muted"><Icon name="check" size={16} className="mt-[0.2em] shrink-0 text-ok" /><span><b className="font-medium text-ink">Instead:</b> <Rich text={m.instead} /></span></p>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className={H3}>Key terms</h3>
            <dl className="mt-2 divide-y divide-line rounded-lg border border-line">
              {o.terms.map((t) => (
                <div key={t.term} className={`grid gap-x-4 gap-y-0.5 px-4 py-2.5 sm:grid-cols-[9rem_minmax(0,1fr)] ${READ}`}>
                  <dt className="font-medium"><Rich text={t.term} /></dt>
                  <dd className="text-ink-muted"><Rich text={t.meaning.charAt(0).toUpperCase() + t.meaning.slice(1)} /></dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-5">
          <p className="text-[15px] text-ink-muted">{start.next}</p>
          <Link to={start.to} className="btn btn-primary min-h-[44px]" data-testid="overview-start">{start.label}</Link>
        </div>
      </div>
    </section>
  )
}
