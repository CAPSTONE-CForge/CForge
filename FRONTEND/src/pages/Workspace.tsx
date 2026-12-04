import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { beginVisit, endVisit, flushSavedVisits, saveOpenVisits } from '../state/visitStats'
import * as Dialog from '@radix-ui/react-dialog'
import * as Popover from '@radix-ui/react-popover'
import { toast } from 'sonner'
import type { ActivityDTO, EvaluationDTO, Submission } from '../services/api/types'
import type { RunResult } from '../engine/c/interpreter'
import { runC } from '../engine/c/interpreter'
import { assembleProgram, firstMismatch } from '../engine/grading/harness'
import { STATUS_LABEL, activityAccess, hintCap, recommend, reinforcementCheck, verificationTries, type Decision } from '../adaptive'
import { appendEvents, getState, markVisualizerUsed, noteAssist, saveDraft, sendVisitEvents, submitOrQueue, svc, useApp } from '../state/store'
import { askConfirm } from '../components/confirm'
import Editor from '../components/Editor'
import { Icon, Mark } from '../components/icons'
import { CodeBlock, DiffBadge, Link, Notice, Pill, Tabs, navigate } from '../components/primitives'
import { StatusPill } from '../components/ui'
import { Transcript, Visualizer } from '../components/Visualizer'
import { Tutor } from '../components/Tutor'
import { MemoryBoxes, TokenBuilder } from '../components/DiagItems'

const KIND_LABEL: Record<ActivityDTO['kind'], string> = { code: 'Write code', fix: 'Debug and repair', trace: 'Trace and predict', build: 'Build a construction', memory: 'Predict memory' }
const ASSIST: Record<ActivityDTO['difficulty'], string> = {
  easy: 'Full: interactive demos, step-by-step visualization, voiceover, concept references, hints 1–3, immediate explanatory feedback.',
  medium: 'Reduced: visualizer, compiler diagnostics, hints 1–2, independent debugging.',
  hard: 'Independent: visualizer and compiler messages, a Level 1 hint only (using it makes the try guided), no voiceover or concept references, hidden tests.',
}
/** Decisions of the adaptive engine that deserve a short, non-blocking toast. */
const TOAST: Partial<Record<Decision['kind'], string>> = {
  increase_difficulty: 'Difficulty raised',
  easier_activities: 'Difficulty lowered',
  resume_challenge: 'Reinforcement complete',
  integration_confirmed: 'Integrated competency confirmed',
}
/** The bottom panel peeks as a 56px tab bar and opens to 45% of the viewport. */
const PEEK = 'peek'
const OPEN = 0.45

/** True when the viewport is at least `px` wide. */
function useMinWidth(px: number) {
  const q = `(min-width: ${px}px)`
  const [m, setM] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const on = () => setM(mq.matches)
    mq.addEventListener('change', on)
    on()
    return () => mq.removeEventListener('change', on)
  }, [q])
  return m
}

/** A vertical drag handle between two panels. Drag with the pointer or use the arrow keys. */
function Splitter({ label, value, min, max, invert, onChange }: { label: string; value: number; min: number; max: number; invert?: boolean; onChange: (v: number) => void }) {
  const from = useRef<{ x: number; v: number } | null>(null)
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  return (
    <div
      role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={min} aria-valuemax={max} tabIndex={0}
      className="group relative cursor-col-resize touch-none outline-none"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, v: value } }}
      onPointerMove={(e) => { if (from.current) onChange(clamp(from.current.v + (e.clientX - from.current.x) * (invert ? -1 : 1))) }}
      onPointerUp={() => { from.current = null }}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        e.preventDefault()
        onChange(clamp(value + (e.key === 'ArrowRight' ? 16 : -16) * (invert ? -1 : 1)))
      }}
    >
      <span className="absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-line-strong transition-colors group-hover:w-0.5 group-hover:bg-accent group-focus-visible:w-1 group-focus-visible:bg-accent" />
    </div>
  )
}

export default function Workspace({ aid }: { aid: string }) {
  const [a, setA] = useState<ActivityDTO>()
  const [loadErr, setLoadErr] = useState('')
  useEffect(() => {
    svc().content.activity(aid).then(setA, (e) => setLoadErr(e instanceof Error ? e.message : String(e)))
  }, [aid])
  if (loadErr) return <Notice tone="rose" title="Activity not available">{loadErr} Go back to the objective and pick another activity.</Notice>
  if (!a) return <div className="space-y-3" role="status" aria-label="Loading activity"><div className="h-16 animate-pulse rounded-lg bg-sunken" /><div className="h-96 animate-pulse rounded-lg bg-sunken" /></div>
  return <WorkspaceInner a={a} />
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <div className="mt-4 first:mt-0"><h3 className="label mb-1">{title}</h3>{children}</div>
}

function ProblemContent({ a, prereqs }: { a: ActivityDTO; prereqs: { id: string; label: string }[] }) {
  const isCode = a.kind === 'code' || a.kind === 'fix'
  return (
    <div className="text-sm">
      <Section title="Scenario and task">
        <p>{a.scenario}</p>
        <p className="mt-2 font-medium">{a.task}</p>
      </Section>
      <Section title="Requirements and constraints">
        <ul className="list-disc space-y-1 pl-5">
          {a.requirements.map((r, i) => <li key={i}>{r}</li>)}
          {a.constraints.map((r, i) => <li key={'k' + i}>{r}</li>)}
          {a.checks.filter((c) => c.basis !== 'response').map((c) => <li key={c.id}>{c.level === 'supplementary' ? `Quality (counted in code accuracy, not required to pass): ${c.description}` : c.description}</li>)}
        </ul>
      </Section>
      {a.sample && (
        <Section title={`Sample ${a.mode === 'function' ? 'test' : 'output'}`}>
          {a.sample.call && <CodeBlock code={a.sample.call} />}
          {a.sample.input && <div className="mt-1 text-ink-muted">Input: <span className="code text-[13px] text-ink">{a.sample.input}</span></div>}
          <div className="mt-1 text-ink-muted">Prints:</div>
          <pre className="code rounded-md border border-line bg-sunken p-2 text-[13px]">{a.sample.output}</pre>
        </Section>
      )}
      {isCode && <p className="mt-1 text-ink-muted">{a.tests.length} test case{a.tests.length === 1 ? '' : 's'}{a.tests.some((t) => t.hidden) ? `, ${a.tests.filter((t) => t.hidden).length} hidden` : ''}.</p>}
      <Section title="Target competencies"><ul className="list-disc space-y-1 pl-5">{a.competencies.map((c) => <li key={c}>{c}</li>)}</ul></Section>
      <Section title="Prerequisite skills">
        <div className="flex flex-wrap gap-1">{prereqs.length ? prereqs.map((p) => (a.difficulty === 'hard' ? <Pill key={p.id} tone="sky">SO {p.id} · {p.label}</Pill> : <Link key={p.id} to={`/so/${p.id}`} onClick={() => noteAssist(a.id, 'reference')}><Pill tone="sky">SO {p.id} · {p.label}</Pill></Link>)) : <span className="text-ink-muted">None — starting skill</span>}</div>
      </Section>
      <Section title="Assistance at this level"><p className="text-ink-muted">{ASSIST[a.difficulty]}</p></Section>
      <Section title="Evaluation criteria"><ul className="list-disc space-y-1 pl-5">{a.evaluationCriteria.map((c, i) => <li key={i}>{c}</li>)}</ul></Section>
    </div>
  )
}

/** Records opening and leaving the activity, and measures the time it is visible (response time, abandonment).
 *  Returns a function that gives the visible time since the activity was opened or last submitted, and restarts it.
 *  D29: each visit has an id; its record is saved in the browser while open, so a closed or crashed page loses nothing. */
function useVisit(activityId: string) {
  const since = useRef(0)
  const visit = useRef(0)
  const shownAt = useRef<number | null>(null)
  useEffect(() => {
    shownAt.current = document.visibilityState === 'visible' ? performance.now() : null
    since.current = 0
    visit.current = 0
    let left = false
    const studentId = getState().student?.id ?? ''
    const visitId = beginVisit({ studentId, type: 'activity_left', key: activityId, base: { activityId },
      activeMs: () => visit.current + (shownAt.current === null ? 0 : performance.now() - shownAt.current) })
    // records of earlier visits that never arrived go first, so they cannot follow this visit's opening
    void flushSavedVisits(studentId, sendVisitEvents).then(() => appendEvents([{ type: 'activity_opened', payload: { activityId, visitId } }])).catch(() => undefined)
    const pause = () => {
      if (shownAt.current === null) return
      const d = performance.now() - shownAt.current
      since.current += d
      visit.current += d
      shownAt.current = null
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') shownAt.current ??= performance.now()
      else { pause(); saveOpenVisits() }
    }
    // leaving: another page, a closed tab or an ended session (pagehide); sent with keepalive
    const leave = () => {
      if (left) return
      left = true
      pause()
      void endVisit(visitId, sendVisitEvents)
    }
    document.addEventListener('visibilitychange', onVisibility)
    addEventListener('pagehide', leave)
    return () => { document.removeEventListener('visibilitychange', onVisibility); removeEventListener('pagehide', leave); leave() }
  }, [activityId])
  return () => {
    if (shownAt.current !== null) { const now = performance.now(); since.current += now - shownAt.current; visit.current += now - shownAt.current; shownAt.current = now }
    const ms = since.current
    since.current = 0
    return Math.round(ms)
  }
}

function WorkspaceInner({ a }: { a: ActivityDTO }) {
  const takeActiveMs = useVisit(a.id)
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const access = activityAccess(model, content, a.id)
  const rem = model.remediation
  const isTrace = a.kind === 'trace'
  const isCode = a.kind === 'code' || a.kind === 'fix'
  const initial = useMemo(() => {
    if (rem && rem.originActivityId === a.id && rem.originCode) return rem.originCode
    return getState().drafts[a.id] ?? a.starter
  }, [a.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [code, setCode] = useState(initial)
  const [prediction, setPrediction] = useState('')
  const [predicting, setPredicting] = useState(false)
  const [stdinText, setStdinText] = useState(() => a.tests.find((t) => t.isSample && !t.hidden)?.stdin ?? '')
  const [runPrediction, setRunPrediction] = useState('')
  const [predictedFor, setPredictedFor] = useState<string | null>(null)
  const [run, setRun] = useState<RunResult>()
  const [step, setStep] = useState(0)
  const [ev, setEv] = useState<EvaluationDTO | undefined>(() => getState().evaluations[a.id])
  const [decisions, setDecisions] = useState<Decision[]>([])
  const [remOpened, setRemOpened] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const lastRem = model.remediations.at(-1)
  const slipHere = !!lastRem && lastRem.stage === 'slip' && lastRem.originActivityId === a.id && !model.attempts.some((x) => x.activityId === a.id && x.ts > (lastRem.endedAt ?? ''))
  const [rightTab, setRightTab] = useState<'viz' | 'tutor' | 'transcript'>(slipHere && a.difficulty !== 'hard' ? 'tutor' : 'viz')
  const [drawer, setDrawer] = useState<'results' | 'diagnostics' | 'console'>('results')
  const [snapPoint, setSnapPoint] = useState<number | string | null>(PEEK)
  const desk = useMinWidth(1024)
  const xl = useMinWidth(1280)
  const [showProblem, setShowProblem] = useState(true)
  const [sheet, setSheet] = useState(false)
  const [mobileTab, setMobileTab] = useState<'problem' | 'code' | 'memory' | 'tests'>('problem')
  const [problemW, setProblemW] = useState(260)
  const [rightW, setRightW] = useState<number | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const [gridW, setGridW] = useState(0)
  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setGridW(el.getBoundingClientRect().width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [desk])
  const expanded = snapPoint !== PEEK
  const openDrawer = (tab: typeof drawer) => { setDrawer(tab); setSnapPoint(OPEN) }
  const o = catalog.objectives.find((x) => x.id === a.objective)!
  const rec = model.objectives[a.objective]
  const checking = reinforcementCheck(model, content, a.id)
  const verifying = access.context === 'verification' || checking
  const hintMax = hintCap(model, content, a.id)
  const opened = model.pendingAssist[a.id]?.hintMax ?? 0
  const passedHere = model.passedActivities.has(a.id)
  const revealed = model.revealed.has(a.id)
  // trace and memory activities are predict-first: the visualizer would show the answer
  const isPredict = isTrace || a.kind === 'memory'
  const predictProgram = a.kind === 'memory' ? a.memory?.program ?? a.program ?? '' : a.program ?? ''
  const vizOpen = !isPredict || passedHere || revealed || !!ev?.passed
  const independentNow = opened === 0 && !(isPredict && model.pendingAssist[a.id]?.visualizer) && !revealed && !model.pendingAssist[a.id]?.help.length
  const hard = a.difficulty === 'hard'
  const readOnly = access.readOnly
  const snap = run?.snapshots[Math.min(step, (run?.snapshots.length ?? 1) - 1)]
  const sample = a.tests.find((t) => t.isSample && !t.hidden)
  const locked = isPredict && !vizOpen
  const tabNow = locked && rightTab === 'viz' ? 'tutor' : rightTab
  const answerRef = useRef<HTMLElement>(null)
  // "Try again" only moves focus to the answer; it never resets or recounts the attempt
  const tryAgain = () => {
    if (!desk) setMobileTab('code')
    setTimeout(() => answerRef.current?.querySelector<HTMLElement>('.cm-content, textarea:not([readonly]), input, [role=group] button')?.focus(), 0)
  }
  const askHint = () => { setRightTab('tutor'); if (!desk) setMobileTab('memory') }

  if (!access.allowed) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Notice tone="amber" title="Not available right now">{access.reason}</Notice>
        <div className="flex gap-2">
          <button className="btn btn-primary" onClick={() => navigate(recommend(model, content).route)}>{recommend(model, content).action}</button>
          <Link to={`/so/${a.objective}`} className="btn btn-outline">Open SO {a.objective}</Link>
        </div>
      </div>
    )
  }

  const doRun = () => {
    setErr('')
    openDrawer('console')
    if (!desk) setMobileTab(isCode && a.difficulty === 'easy' && !run ? 'tests' : 'memory')
    if (isPredict) {
      if (!vizOpen) return
      setRun(runC(predictProgram))
    } else if (isCode && a.difficulty === 'easy' && !run) {
      setPredicting(true) // Easy tasks start with a prediction; the visualizer then confirms it
      return
    } else runCode(null)
    setStep(0)
    setRightTab('viz')
  }
  const runCode = (pred: string | null) => {
    setRun(runC(assembleProgram(a.mode, code, sample?.main), { stdin: stdinText }))
    setPredictedFor(pred)
    setPredicting(false)
    setStep(0)
    setRightTab('viz')
    if (!desk) setMobileTab('memory')
  }

  const doSubmit = async () => {
    setErr('')
    let submission: Submission
    if (isTrace) submission = { kind: 'trace', lines: prediction.replace(/\r/g, '').split('\n') }
    else if (isCode) submission = { kind: 'code', code }
    else return
    await send(submission)
  }
  const send = async (submission: Submission) => {
    setBusy(true)
    try {
      const out = await submitOrQueue(a.id, submission, takeActiveMs())
      if ('queued' in out) {
        toast('Saved on this device', { description: 'The server cannot be reached right now. Your work will be checked as soon as the connection is back.' })
        return
      }
      if (out.duplicate) toast('Same as an earlier submission', { description: 'Identical submissions are counted once, so this one does not change your progress. Change your work and check again.' })
      setEv(out.evaluation)
      setDecisions(out.decisions)
      setRemOpened(out.remediationOpened)
      openDrawer('results')
      if (!desk && out.evaluation.passed) setMobileTab('tests') // after a pass, "Continue learning" is there; after a miss the student stays at the answer
      for (const d of out.decisions) {
        const title = TOAST[d.kind]
        if (title) toast(title, { description: d.reason })
      }
      if (isCode) setRun(runC(assembleProgram(a.mode, code, sample?.main), { stdin: sample?.stdin }))
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setErr(msg)
      toast.error('Could not check your work', { description: `${msg} Your code is saved — try again.` })
    } finally {
      setBusy(false)
    }
  }
  const reset = async () => {
    if (!(await askConfirm('Reset the editor to the starter code? Your current code will be replaced.'))) return
    setCode(a.starter)
    saveDraft(a.id, a.starter)
    setRun(undefined)
    toast('Editor reset to the starter code')
  }
  const openVisualizerEarly = async () => {
    if (!(await askConfirm('Open the visualizer before your prediction is correct? This attempt will then count as guided, not independent.'))) return
    await markVisualizerUsed(a.id)
    setRun(runC(predictProgram))
    setStep(0)
    setRightTab('viz')
  }
  const diagnostics = ev?.diagnostics ?? []
  const where = (d: { line?: number; location: string }) => (d.location === 'harness' ? 'in the test’s main(), which calls your function — check your parameter types' : d.line ? `line ${d.line}` : '')
  const skillLabel = (s: string) => content.subSkills[s]?.label ?? s
  const prereqs = o.prereqs.map((p) => ({ id: p, label: STATUS_LABEL[model.objectives[p].status] }))
  const msg = 'rounded-md border border-line px-3 py-2 text-sm code'

  const runBtn = (isCode || (isPredict && vizOpen)) && <button className="btn btn-outline btn-sm" onClick={doRun}><Icon name="play" size={14} />Run &amp; Visualize</button>
  const checkBtn = (isCode || isTrace) && <button className="btn btn-primary btn-sm" onClick={doSubmit} disabled={busy || readOnly || (isTrace && !prediction.trim())} data-testid="check-skill">{busy ? 'Checking…' : isTrace ? 'Check my prediction' : 'Check My Skill'}</button>
  const fileLabel = isTrace ? 'program.c (read-only — predict its output)' : a.kind === 'build' ? 'build the construction' : a.kind === 'memory' ? 'program.c (read-only — predict memory)' : a.mode === 'program' ? 'program.c' : 'solution.c — tests supply main()'

  // problem, then the sub-skills this activity checks
  const problem = (
    <>
      <ProblemContent a={a} prereqs={prereqs} />
      <Section title="Sub-skills this activity checks">
        <div className="flex flex-wrap gap-1.5 text-sm">{a.skillsUsed.length ? a.skillsUsed.map((s) => <Pill key={s} tone="sky">{skillLabel(s)}</Pill>) : <span className="text-ink-muted">Tagged per test in the feedback.</span>}</div>
      </Section>
    </>
  )

  const editorPanel = (
    <section ref={answerRef} className="cf-panel flex min-h-0 min-w-0 flex-col overflow-hidden" aria-label="Code">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <span className="code text-xs text-ink-muted">{fileLabel}</span>
        {desk && <div className="ml-auto flex flex-wrap items-center gap-2">{isCode && !readOnly && <button className="btn btn-ghost btn-sm" onClick={reset}>Reset</button>}{runBtn}</div>}
        {!desk && isCode && !readOnly && <button className="btn btn-ghost btn-sm ml-auto" onClick={reset}>Reset</button>}
      </div>
      <div className="min-h-[72px] flex-1 overflow-hidden">
        {a.kind === 'build' ? (
          <div className="scroll-thin h-full overflow-auto p-4">{a.starter && <CodeBlock code={a.starter} lines className="mb-3" />}<p className="mb-3 text-sm">{a.build?.prompt}</p><TokenBuilder tokens={a.build?.tokens ?? []} disabled={busy || readOnly} label="Check My Skill" onSubmit={(tokens) => void send({ kind: 'build', tokens })} /></div>
        ) : a.kind === 'memory' ? (
          <div className="scroll-thin h-full overflow-auto p-4"><p className="mb-3 text-sm">{a.memory?.prompt}</p><MemoryBoxes code={a.memory?.program} cells={a.memory?.cells ?? []} disabled={busy || readOnly} label="Check My Skill" onSubmit={(cells) => void send({ kind: 'memory', cells })} /></div>
        ) : (
          <Editor value={isTrace ? a.program ?? '' : code} onChange={isTrace || readOnly ? undefined : (v) => { setCode(v); saveDraft(a.id, v) }} readOnly={isTrace || readOnly} hlLine={snap?.line} errLine={diagnostics.find((d) => d.location === 'student' && d.severity !== 'warning')?.line} />
        )}
      </div>
      {isCode && !readOnly && <p className="shrink-0 border-t border-line px-3 py-1.5 text-xs text-ink-muted">Tab indents. To move on with the keyboard, press Esc, then Tab.</p>}
      {isTrace && (
        <div className="shrink-0 border-t border-line p-3">
          <label className="label" htmlFor="pred">Your predicted output (one line per printed line)</label>
          <textarea id="pred" value={prediction} onChange={(e) => setPrediction(e.target.value)} rows={2} className="input code mt-1" spellCheck={false} placeholder="One line per printed line" disabled={readOnly} />
          {ev?.trace && (
            <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-sm" aria-label="Your prediction, line by line" data-testid="trace-marks">
              {ev.trace.lines.map((l) => <li key={l.index} className={l.status === 'correct' ? 'text-ok' : 'text-error'}><Mark ok={l.status === 'correct'} />line {l.index + 1}: {l.status === 'correct' ? 'correct' : l.status === 'extra' ? 'the program prints fewer lines' : 'not what the program prints'}</li>)}
              {ev.trace.missingLines > 0 && <li className="text-error"><Mark ok={false} />{ev.trace.missingLines} more line(s) are printed</li>}
            </ol>
          )}
        </div>
      )}
      {(checkBtn || ev) && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-3 py-2" data-testid="answer-footer">
          {ev && <span role="status" data-testid="inline-result" className={`text-sm font-medium ${ev.passed ? 'text-ok' : 'text-error'}`}>{resultSummary(a, ev)}</span>}
          {ev && !desk && <button className="btn btn-ghost btn-sm" onClick={() => setMobileTab('tests')}>Details</button>}
          <span className="ml-auto">{checkBtn}</span>
        </div>
      )}
    </section>
  )

  const vizPanel = (
    <section className="cf-panel flex min-h-0 min-w-0 flex-col overflow-hidden" aria-label="Memory visualizer, tutor and transcript">
      <Tabs className="px-2" value={tabNow} onChange={setRightTab} tabs={[...(locked ? [] : [{ id: 'viz' as const, label: 'Memory visualizer' }]), { id: 'tutor' as const, label: 'AI tutor' }, { id: 'transcript' as const, label: 'Transcript' }]} />
      {locked && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3 py-2 text-sm" data-testid="viz-locked">
          <span><b className="font-medium">Visualizer locked.</b> <span className="text-ink-muted">{a.kind === 'memory' ? 'Predict the memory boxes first.' : 'Predict the output first.'} It unlocks after a correct prediction or two wrong tries.</span></span>
          {!readOnly && <button className="btn btn-outline btn-sm" onClick={openVisualizerEarly}>Open the visualizer now (this try becomes guided)</button>}
        </div>
      )}
      <div className="scroll-thin min-h-0 flex-1 overflow-auto p-3">
        {tabNow === 'viz' && (
          run && run.snapshots.length ? <Visualizer snaps={run.snapshots} step={step} setStep={setStep} truncated={run.truncated} voiceAllowed={!hard && !verifying} activityId={a.id} narration={a.difficulty === 'medium' ? 'short' : 'detailed'} />
            : run && run.compileErrors.length ? <Notice tone="rose" title="Did not compile">Fix the compile error to visualize execution. The Compiler diagnostics tab explains where.</Notice>
            : <Notice tone="slate">Select <b>Run &amp; Visualize</b> to step through your program: call stack and frames, parameters, returned values, simulated addresses, pointer arrows, arrays, structs, heap blocks and console output. Execution is real, by CForge’s built-in C interpreter for a teaching subset of C.</Notice>
        )}
        {tabNow === 'tutor' && <Tutor a={a} snap={snap} readOnly={readOnly} autoHint={slipHere} verifying={verifying} />}
        {tabNow === 'transcript' && (run ? <Transcript snaps={run.snapshots} step={step} setStep={(n) => { setStep(n); setRightTab('viz') }} /> : <div className="text-sm text-ink-muted">{locked ? 'The transcript appears once the visualizer is open.' : 'Run the program to generate a transcript.'}</div>)}
      </div>
    </section>
  )

  const bottomTabs = <Tabs className="flex-1 !border-b-0" value={drawer} onChange={(t) => openDrawer(t)} tabs={[{ id: 'results', label: 'Skill feedback' }, { id: 'diagnostics', label: `Compiler diagnostics${diagnostics.length ? ` (${diagnostics.length})` : ''}` }, { id: 'console', label: 'Console' }]} />
  const bottomBody = (
    <div data-vaul-no-drag className="scroll-thin overflow-auto p-4 text-sm" style={desk ? { maxHeight: '24dvh' } : undefined}>
      {err && <Notice tone="rose" title="Could not check your work">{err}</Notice>}
      {drawer === 'results' && (ev ? <Feedback a={a} ev={ev} decisions={decisions} remOpened={remOpened} skillLabel={skillLabel} onTryAgain={tryAgain} onHint={askHint} hintsLeft={Math.max(0, hintMax - opened)} /> : <div className="text-ink-muted">{isTrace ? 'Predict the output, then select “Check my prediction”.' : 'Select “Check My Skill” to run every test. Results are grouped by sub-skill — there is no score.'}</div>)}
      {drawer === 'diagnostics' && (
        <div className="space-y-2">
          {(run?.compileErrors ?? []).map((d, i) => <div key={'r' + i} className={`${msg} border-error bg-error-soft text-error`}>error (line {d.line}): {d.msg}</div>)}
          {diagnostics.map((d, i) => <div key={i} className={`${msg} ${d.severity === 'warning' ? 'border-warn bg-warn-soft text-warn' : 'border-error bg-error-soft text-error'}`}>{d.severity} ({where(d)}): {d.message}</div>)}
          {!diagnostics.length && !run?.compileErrors.length && <div className="text-ink-muted">No compiler or runtime messages.</div>}
        </div>
      )}
      {drawer === 'console' && sample?.stdin !== undefined && isCode && (
        <label className="mb-3 block"><span className="label">Standard input for Run</span>
          <textarea value={stdinText} onChange={(e) => setStdinText(e.target.value)} rows={2} className="input code mt-1" spellCheck={false} />
        </label>
      )}
      {drawer === 'console' && predicting && (
        <div className="space-y-2" data-testid="predict-first">
          <label className="label" htmlFor="runpred">Before you run: what will {a.mode === 'function' ? 'the sample test' : 'the program'} print?</label>
          <textarea id="runpred" value={runPrediction} onChange={(e) => setRunPrediction(e.target.value)} rows={3} className="input code" spellCheck={false} placeholder="The output you expect" />
          <button className="btn btn-primary btn-sm" disabled={!runPrediction.trim()} onClick={() => runCode(runPrediction)}>Run and compare</button>
        </div>
      )}
      {drawer === 'console' && !predicting && (run ? (
        <div className="space-y-2">
          {predictedFor !== null && !run.compileErrors.length && (() => {
            const diff = firstMismatch(predictedFor, run.output)
            return <Notice tone={diff ? 'amber' : 'emerald'}>{diff ? `Your prediction differs from what your code prints at line ${diff.line}. Step through the visualizer to see why.` : 'Your prediction matches what your code prints.'}</Notice>
          })()}
          {run.compileErrors.map((d, i) => <div key={i} className={`${msg} border-error bg-error-soft text-error`}>error (line {d.line}): {d.msg}</div>)}
          {run.runtimeError && <div className={`${msg} border-error bg-error-soft text-error`}>runtime error (line {run.runtimeError.line}): {run.runtimeError.msg}</div>}
          {run.warnings.map((d, i) => <div key={i} className={`${msg} border-warn bg-warn-soft text-warn`}>warning (line {d.line}): {d.msg}</div>)}
          {!run.compileErrors.length && <pre className="code rounded-md border border-line bg-sunken p-2 text-[13px]">{run.output || '(no output)'}{run.runtimeError ? '\n[program stopped]' : run.ok ? `\n[exited with ${run.exitCode ?? 0}]` : ''}</pre>}
          {isCode && a.mode === 'function' && sample && <div className="text-ink-muted">Ran with the sample test’s main().</div>}
        </div>
      ) : <div className="text-ink-muted">Select Run &amp; Visualize to execute your code in CForge’s C interpreter.</div>)}
    </div>
  )

  // geometry of the resizable panels (desktop only)
  const SPLIT = 8
  const W = gridW || 1000
  const inlineProblem = desk && xl && showProblem
  const pw = Math.min(Math.max(problemW, 220), 480)
  const rw = Math.max(340, Math.min(rightW ?? Math.round(W * 0.42), W - (inlineProblem ? pw + SPLIT : 0) - SPLIT - 380))
  const cols = inlineProblem ? `${pw}px ${SPLIT}px minmax(0,1fr) ${SPLIT}px ${rw}px` : `minmax(0,1fr) ${SPLIT}px ${rw}px`

  return (
    <div className={`flex flex-col gap-3 ${desk ? 'h-[calc(100dvh-6.5rem)] min-h-[520px]' : ''}`}>
      {/* top bar: where I am, what this is, how this try counts. Deliberately no score. */}
      <div className="cf-panel flex shrink-0 flex-col gap-1.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-6" data-testid="skill-bar">
        <div className="min-w-0">
          <Link to={`/so/${a.objective}`} className="tap block truncate text-sm text-ink-muted hover:text-ink hover:underline">← SO {a.objective} · {o.title}</Link>
          <h1 className="text-xl font-semibold leading-tight">{a.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink-muted lg:justify-end">
          <DiffBadge d={a.difficulty} />
          {a.challenge && <Pill tone="violet">Integrated challenge {a.challenge.category} · {a.challenge.transfer} transfer</Pill>}
          <span>{KIND_LABEL[a.kind]}</span>
          {access.context && access.context !== 'practice' && <Pill tone="amber">{access.context === 'remediation' ? (checking ? 'Reinforcement check · no help' : 'Reinforcement') : access.context === 'resume' ? 'Resumed challenge' : access.context === 'integration' ? 'Integration practice' : `Verification · try ${verificationTries(model, a.id) + 1} of ${model.thresholds.verificationMaxSubmissions}`}</Pill>}
          {!a.challenge && <StatusPill status={rec.status} />}
          <span data-testid="hints-remaining">Hints left: {hintMax === 0 ? 'none (verification)' : Math.max(0, hintMax - opened)}</span>
          <span className="inline-flex items-center gap-1">
            <span className="cf-try" data-try={independentNow ? 'independent' : 'guided'}>This try counts as {independentNow ? 'independent' : 'guided'}</span>
            <Popover.Root>
              <Popover.Trigger asChild><button className="btn btn-ghost btn-sm w-8 px-0" aria-label="What counts as independent or guided?"><Icon name="info" size={16} /></button></Popover.Trigger>
              <Popover.Portal>
                <Popover.Content sideOffset={6} className="z-[60] w-72 rounded-md border border-line-strong bg-surface p-3 text-sm text-ink shadow-[var(--shadow-overlay)]">
                  <p><b>Independent:</b> you pass without hints, tutor questions, narration (voice-over or read aloud) or concept references, without opening the visualizer early on a prediction task, and without a revealed answer.</p>
                  <p className="mt-2"><b>Guided:</b> you used any of those. It is still progress, but it does not count as independent skill.</p>
                  <Popover.Arrow style={{ fill: 'var(--surface)' }} />
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </span>
          {desk && (xl
            ? <button className="btn btn-ghost btn-sm" onClick={() => setShowProblem(!showProblem)} aria-expanded={showProblem}>{showProblem ? 'Hide problem' : 'Show problem'}</button>
            : <button className="btn btn-outline btn-sm" onClick={() => setSheet(true)}><Icon name="problem" size={16} />Problem</button>)}
        </div>
      </div>
      {readOnly && <Notice tone="amber" title={rem?.originActivityId === a.id ? 'Saved challenge (read-only)' : 'Read-only'}>{access.reason}</Notice>}
      {slipHere && <Notice tone="emerald" title="The quick check says it was a slip">You handled “{content.subSkills[lastRem!.subSkill]?.label}” on its own, so keep working here. {model.pendingAssist[a.id]?.hintMax ? 'The tutor’s Level 1 hint (where to look) is open; this try counts as guided.' : 'No hint is given on a verification try.'}</Notice>}
      {access.context === 'resume' && <Notice tone="violet" title="Welcome back to your original challenge">Your saved code is restored. Show that you can apply “{rem ? skillLabel(rem.subSkill) : ''}” in this context.</Notice>}

      {desk ? (
        <div ref={gridRef} className="grid min-h-0 flex-1" style={{ gridTemplateColumns: cols }}>
          {inlineProblem && (
            <>
              <aside className="cf-panel scroll-thin min-h-0 min-w-0 overflow-auto p-4" aria-label="Problem">{problem}</aside>
              <Splitter label="Resize the problem panel" value={pw} min={220} max={480} onChange={setProblemW} />
            </>
          )}
          {editorPanel}
          <Splitter label="Resize the visualizer panel" value={rw} min={320} max={Math.max(320, W - 380 - (inlineProblem ? pw + SPLIT : 0) - SPLIT)} invert onChange={setRightW} />
          {vizPanel}
        </div>
      ) : (
        <div className="space-y-3">
          {/* below 1024px: one view at a time; Run and Check stay in the tab bar */}
          <div className="sticky top-12 z-20 -mx-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-canvas px-4 sm:-mx-6 sm:px-6">
            <Tabs className="!border-b-0" value={mobileTab} onChange={setMobileTab} tabs={[{ id: 'problem', label: 'Problem' }, { id: 'code', label: 'Code' }, { id: 'memory', label: 'Memory' }, { id: 'tests', label: 'Tests' }]} />
            <div className="ml-auto flex items-center gap-2 py-1">{runBtn}</div>
          </div>
          {mobileTab === 'problem' && <aside className="cf-panel p-4" aria-label="Problem">{problem}</aside>}
          {mobileTab === 'code' && <div className="flex min-h-[420px] flex-col [&>section]:flex-1">{editorPanel}</div>}
          {mobileTab === 'memory' && <div className="flex min-h-[420px] flex-col [&>section]:flex-1">{vizPanel}</div>}
          {mobileTab === 'tests' && (
            <section className="cf-panel overflow-hidden" aria-label="Skill feedback, compiler diagnostics and console">
              <div className="flex items-center gap-2 px-2">{bottomTabs}</div>
              <div className="border-t border-line">{bottomBody}</div>
            </section>
          )}
        </div>
      )}

      {/* the problem as a side sheet between 1024px and 1279px */}
      <Dialog.Root open={sheet && desk && !xl} onOpenChange={setSheet}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgba(15,20,32,0.5)]" />
          <Dialog.Content aria-describedby={undefined} className="scroll-thin fixed inset-y-0 right-0 z-50 w-[min(440px,92vw)] overflow-auto border-l border-line bg-surface p-5 outline-none">
            <div className="mb-3 flex items-center justify-between"><Dialog.Title className="text-lg font-semibold">Problem</Dialog.Title><Dialog.Close className="btn btn-ghost btn-sm">Close</Dialog.Close></div>
            {problem}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* desktop dock: its own row, so it never covers the panels; it opens by itself after Check or Run */}
      {desk && (
        <section aria-label="Skill feedback, compiler diagnostics and console" className="cf-panel shrink-0 overflow-hidden">
          <div className="flex items-center gap-2 px-2" style={{ minHeight: 44 }}>
            {bottomTabs}
            {ev && <button className="max-w-[40%] truncate text-sm font-medium hover:underline" data-testid="dock-summary" onClick={() => openDrawer('results')}><span className={ev.passed ? 'text-ok' : 'text-error'}>{resultSummary(a, ev)}</span></button>}
            <button className="btn btn-ghost btn-sm w-8 px-0" aria-label={expanded ? 'Collapse panel' : 'Expand panel'} aria-expanded={expanded} onClick={() => setSnapPoint(expanded ? PEEK : OPEN)}><Icon name={expanded ? 'chevronDown' : 'chevronUp'} size={18} /></button>
          </div>
          {expanded && <div className="border-t border-line">{bottomBody}</div>}
        </section>
      )}
    </div>
  )
}

/** One short line for the collapsed dock and the answer footer: real counts only, never a score. */
function resultSummary(a: ActivityDTO, ev: EvaluationDTO) {
  const head = ev.passed ? 'Passed' : 'Not yet'
  let of = ''
  if (ev.trace) { const n = ev.trace.lines.length + ev.trace.missingLines; of = `${ev.trace.lines.filter((l) => l.status === 'correct').length} of ${n} lines correct` }
  else if (ev.cells) of = `${ev.cells.filter((c) => c.correct).length} of ${ev.cells.length} boxes correct`
  else if ((a.kind === 'code' || a.kind === 'fix') && ev.tests.length) of = `${ev.tests.filter((t) => t.passed).length} of ${ev.tests.length} tests passed`
  else if (ev.checks.length) of = `${ev.checks.filter((c) => c.passed).length} of ${ev.checks.length} criteria met`
  return of ? `${head} · ${of}` : head
}

/** Where to look, never what the answer is. */
function whereToLook(a: ActivityDTO, ev: EvaluationDTO) {
  if (ev.trace) {
    const bad = ev.trace.lines.find((l) => l.status !== 'correct')
    return bad ? `Check line ${bad.index + 1} of your prediction.` : 'The program prints more lines than your prediction has.'
  }
  const t = ev.tests.find((x) => !x.passed)
  if ((a.kind === 'code' || a.kind === 'fix') && t) return `Check the test “${t.name}”.`
  if (ev.cells?.some((c) => !c.correct) || ev.checks.some((c) => !c.passed && c.level !== 'supplementary' && c.basis !== 'response')) return 'Check the items marked “not yet” below.'
  return undefined
}

function Feedback({ a, ev, decisions, remOpened, skillLabel, onTryAgain, onHint, hintsLeft }: { a: ActivityDTO; ev: EvaluationDTO; decisions: Decision[]; remOpened: boolean; skillLabel: (s: string) => string; onTryAgain: () => void; onHint: () => void; hintsLeft: number }) {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const last = model.attempts.filter((x) => x.activityId === a.id).at(-1)
  const rec = recommend(model, content)
  // the engine's plain-language note about where this mistake comes from is the diagnosis; it is not repeated below
  const note = !ev.passed && ev.diagnosis.status === 'identified' ? decisions.find((d) => (d.kind === 'continue_practice' || d.kind === 'revisit_prerequisite') && d.subSkill === ev.diagnosis.subSkill) : undefined
  return (
    <div className="space-y-3" data-testid="feedback">
      <div className="flex flex-wrap items-center gap-2">
        {ev.passed ? <span className="cf-try" data-try={last?.independent ? 'independent' : 'guided'}><Mark ok />{last?.independent ? 'Skill shown independently' : 'Passed with guidance — counts as guided'}</span> : <span className="cf-status" data-status="needs_development">Not yet</span>}
        {ev.submissionNo > 1 && <span className="text-ink-muted">Submission {ev.submissionNo} on this activity (recorded for attempts-to-correctness).</span>}
      </div>
      {remOpened ? (
        <div className="flex flex-wrap gap-2"><button className="btn btn-primary" onClick={() => navigate('/check')} data-testid="start-quick-check">Start the quick check</button></div>
      ) : (
        ev.passed
          ? rec.activityId !== a.id && <div className="flex flex-wrap items-center gap-2"><button className="btn btn-primary" onClick={() => navigate(rec.route)}>{rec.action}</button><span className="text-ink-muted">Why: {rec.reason}</span></div>
          : <div className="flex flex-wrap items-center gap-2"><button className="btn btn-primary btn-sm" onClick={onTryAgain} data-testid="try-again">Try again</button>{hintsLeft > 0 && <button className="btn btn-outline btn-sm" onClick={onHint}>Get a hint</button>}</div>
      )}

      {!ev.passed && (
        <Notice tone={ev.diagnosis.status === 'identified' ? 'rose' : 'slate'} title={ev.diagnosis.status === 'identified' && !note ? `Weak sub-skill: ${skillLabel(ev.diagnosis.subSkill!)}` : undefined}>
          <span data-testid="diagnosis-reason">{ev.diagnosis.status === 'identified' ? note?.reason ?? ev.diagnosis.reason : whereToLook(a, ev) ?? ev.diagnosis.reason}</span>
        </Notice>
      )}
      {ev.bySubSkill.length > 0 && (
        <div>
          <div className="label mb-1">Skills this task checks</div>
          <div className="flex flex-wrap gap-1.5" data-testid="by-subskill">
            {ev.bySubSkill.map((x) => <Pill key={x.subSkill} tone={x.failed ? 'rose' : 'emerald'}>{skillLabel(x.subSkill)} <Mark ok={!x.failed} />{x.failed ? 'not yet' : 'passed'}</Pill>)}
          </div>
        </div>
      )}
      {(a.kind === 'code' || a.kind === 'fix') && ev.tests.length > 0 && (
        <ul className="space-y-1.5">
          {ev.tests.map((t) => (
            <li key={t.testId} className={`rounded-md border p-2 ${t.passed ? 'border-line' : 'border-error'}`}>
              <div className="flex flex-wrap items-center gap-2 font-medium"><span className={t.passed ? 'text-ok' : 'text-error'}><Mark ok={t.passed} />{t.passed ? 'Passed' : 'Not passed'}</span> {t.name}{t.isSample && <Pill tone="sky">sample</Pill>}{t.hidden && <Pill tone="slate">hidden</Pill>}<span className="font-normal text-ink-muted">checks: {t.skills.map(skillLabel).join(', ') || '—'}</span></div>
              {!t.passed && t.isSample && t.expectedOutput !== undefined && (
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <div><div className="text-xs text-ink-muted">Sample output</div><pre className="code rounded border border-line bg-sunken p-1.5 text-[13px]">{t.expectedOutput}</pre></div>
                  <div><div className="text-xs text-ink-muted">Your output</div><pre className="code rounded border border-line bg-sunken p-1.5 text-[13px]">{t.actualOutput || '(nothing)'}{t.error ? `\n[${t.error}]` : ''}</pre></div>
                </div>
              )}
              {!t.passed && !t.isSample && t.firstMismatch && <div className="code mt-1 text-[13px]">First difference at output line {t.firstMismatch.line}: expected <b>{t.firstMismatch.expected}</b>, yours <b>{t.firstMismatch.actual}</b></div>}
              {!t.passed && !t.isSample && !t.hidden && t.error && <div className="mt-1 text-error">{t.error}</div>}
              {!t.passed && t.hidden && <div className="mt-1 text-ink-muted">Hidden test — only the result and the sub-skill it checks are shown.</div>}
            </li>
          ))}
        </ul>
      )}
      {ev.checks.some((c) => c.basis !== 'response') && <ul className="space-y-1">{ev.checks.filter((c) => c.basis !== 'response').map((c) => <li key={c.id} className={c.passed ? '' : c.level === 'supplementary' ? 'text-ink-muted' : 'text-error'}><Mark ok={c.passed} />{c.description}{c.level === 'supplementary' ? ' (quality criterion, not required to pass)' : ''}</li>)}</ul>}
      {ev.cells && <ul className="flex flex-wrap gap-2">{ev.cells.map((c) => <li key={c.name}><Pill tone={c.correct ? 'emerald' : 'rose'}>{c.name} <Mark ok={c.correct} />{c.correct ? 'correct' : 'not yet'}</Pill></li>)}</ul>}
      {decisions.filter((d) => d.kind !== 'status_change' && d !== note).map((d, i) => <Notice key={i} tone="violet" title={i === 0 ? 'Adaptive engine (provisional rules)' : undefined}>{d.reason}</Notice>)}
    </div>
  )
}
