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

const H3 = 'text-base font-semibold'
const PROSE = 'max-w-[70ch] text-[15px] leading-relaxed'

/**
 * `focus`: the page was opened from a "Read the overview" link (`?overview`), so the overview opens and scrolls into view
 * for this visit, whatever the student chose before (the caller remounts it with a key when this changes).
 * `start`: where Start practice goes.
 */
export default function Overview({ module, focus, start }: { module: ModuleId; focus: boolean; start: { to: string; label: string } }) {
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

  return (
    <section ref={ref} id="overview" className="cf-panel scroll-mt-20" aria-labelledby="overview-title" data-testid="overview">
      <h2 id="overview-title" className="text-lg font-semibold">
        <button type="button" className="flex min-h-[44px] w-full items-center gap-2 rounded-[inherit] px-5 py-2 text-left hover:bg-sunken" aria-expanded={open} aria-controls="overview-body" onClick={toggle}>
          <Icon name="chevronRight" size={16} className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
          Overview
          <span className="text-sm font-normal text-ink-muted">· about 3 minutes</span>
        </button>
      </h2>
      <div id="overview-body" hidden={!open} className="border-t border-line">
        <div className="grid gap-x-8 gap-y-5 p-5 lg:grid-cols-2">
          <div className="space-y-4">
            <div><h3 className={H3}>What it is</h3><p className={`mt-1 ${PROSE}`}><Rich text={o.what} /></p></div>
            <div><h3 className={H3}>Why it matters</h3><p className={`mt-1 ${PROSE}`}><Rich text={o.why} /></p></div>
          </div>
          <div>
            <h3 className={H3}>Key ideas</h3>
            <ul className={`mt-1 list-disc space-y-1.5 pl-5 ${PROSE}`}>{o.keyIdeas.map((k) => <li key={k}><Rich text={k} /></li>)}</ul>
          </div>
        </div>

        <div className="grid gap-5 border-t border-line p-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <section className="min-w-0" aria-labelledby="overview-sample">
            <h3 id="overview-sample" className={H3}>Sample program</h3>
            <p className="mt-1 text-sm text-ink-muted">Read-only. The comments label what each line does.</p>
            <div className="mt-2 overflow-hidden rounded-md border border-line" role="region" aria-label="Sample program, main.c">
              <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2">
                <span className="code rounded border border-line bg-sunken px-2 py-0.5 text-xs text-ink-muted">main.c</span>
                {snap && <span className="text-sm font-medium" data-testid="overview-line">Line {snap.line}</span>}
              </div>
              {/* always dark, like the code in activities and laboratories */}
              {/* tall enough for every line of the sample: about 19.6px per line plus padding */}
              <div className="cf-lab-code dark" style={{ height: `${o.sample.split(/\r?\n/).length * 19.6 + 12}px` }}><Editor value={o.sample} readOnly focusable follow={false} hlLine={snap?.line} /></div>
            </div>
          </section>
          <section className="cf-lab min-w-0" aria-labelledby="overview-run">
            <h3 id="overview-run" className={H3}>Watch it run</h3>
            <p className={`mt-1 ${PROSE}`}><Rich text={o.watch} /></p>
            <div className="mt-3 space-y-3">
              {run ? (
                <Visualizer snaps={run.snapshots} step={step} setStep={setStep} truncated={run.truncated} heap={false} callMarks
                  render={({ controls, slider, narration, memory }) => (
                    <>
                      <div className="space-y-2" data-testid="overview-playback">{controls}{slider}</div>
                      <div><h4 className="label mb-1">What’s happening</h4>{narration}</div>
                      {memory}
                      <div>
                        <h4 className="label mb-1">Console output</h4>
                        <pre className="code whitespace-pre-wrap rounded-md bg-sunken p-3 text-[13px]" data-testid="overview-console">{snap?.out || <span className="text-ink-faint">(nothing printed yet)</span>}</pre>
                      </div>
                    </>
                  )} />
              ) : (
                <button type="button" className="btn btn-outline min-h-[44px]" onClick={() => { setRun(runC(o.sample)); setStep(0) }}><Icon name="play" size={14} />Step through the sample</button>
              )}
            </div>
          </section>
        </div>

        <div className="grid gap-x-8 gap-y-5 border-t border-line p-5 lg:grid-cols-2">
          <div>
            <h3 className={H3}>Common mistakes</h3>
            <ul className="mt-1 space-y-3">
              {o.mistakes.map((m) => (
                <li key={m.mistake} className={PROSE}>
                  <Rich text={m.mistake} />
                  <span className="mt-0.5 block text-ink-muted"><b className="font-medium text-ink">Instead:</b> <Rich text={m.instead} /></span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className={H3}>Key terms</h3>
            <dl className={`mt-1 space-y-1.5 ${PROSE}`}>
              {o.terms.map((t) => <div key={t.term}><dt className="inline font-medium"><Rich text={t.term} /></dt>: <dd className="inline text-ink-muted"><Rich text={t.meaning} /></dd></div>)}
            </dl>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line p-5">
          <Link to={start.to} className="btn btn-primary min-h-[44px]" data-testid="overview-start">{start.label}</Link>
        </div>
      </div>
    </section>
  )
}
