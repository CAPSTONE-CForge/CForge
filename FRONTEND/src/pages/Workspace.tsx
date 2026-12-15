import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { beginVisit, endVisit, flushSavedVisits, saveOpenVisits } from '../state/visitStats'
import { toast } from 'sonner'
import type { ActivityDTO, EvaluationDTO, Submission } from '../services/api/types'
import type { RunResult } from '../engine/c/interpreter'
import { runC } from '../engine/c/interpreter'
import { assembleProgram, firstMismatch } from '../engine/grading/harness'
import { STATUS_LABEL, activityAccess, hintCap, recommend, reinforcementCheck, verificationTries, type Decision } from '../adaptive'
import { serverRun } from '../services/features'
import { appendEvents, getState, markVisualizerUsed, noteAssist, saveDraft, sendVisitEvents, submitOrQueue, svc, useApp } from '../state/store'
import { askConfirm } from '../components/confirm'
import Editor from '../components/Editor'
import { Icon, Mark } from '../components/icons'
import { CodeBlock, DiffBadge, Link, Notice, Pill, Tip, navigate } from '../components/primitives'
import { ExecutionToolbar, SnapshotConsole, useStepKeys, Visualizer } from '../components/Visualizer'
import { HeaderActions } from '../components/HeaderActions'
import { GENERAL_RULES, shortCall } from '../components/taskRules'
import { stepsFor } from '../content/steps'
import { ToolRail, type Tool } from '../components/ToolRail'
import { Tutor } from '../components/Tutor'
import { MemoryBoxes, TokenBuilder } from '../components/DiagItems'

/** Decisions of the adaptive engine that deserve a short, non-blocking toast. */
const TOAST: Partial<Record<Decision['kind'], string>> = {
  increase_difficulty: 'Difficulty raised',
  easier_activities: 'Difficulty lowered',
  resume_challenge: 'Reinforcement complete',
  integration_confirmed: 'Integrated competency confirmed',
}
const TOOL_TITLE: Record<Tool, string> = { tutor: 'AI tutor', viz: 'Memory visualizer', feedback: 'Skill feedback', errors: 'Errors', console: 'Console' }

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

// h2: the task's sections sit right under the activity title (h1)
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <div className="mt-3 first:mt-0"><h2 className="label mb-1">{title}</h2>{children}</div>
}

/** A section of the task panel that starts closed. Its state is remembered per student on this device, only as a convenience. */
function Fold({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const key = `cforge.task.${id}.${useApp((s) => s.student?.id ?? '')}`
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(key) === 'open' } catch { return false } })
  const toggle = () => { const n = !open; setOpen(n); try { localStorage.setItem(key, n ? 'open' : 'closed') } catch { /* storage unavailable */ } }
  return (
    <div className="border-t border-line">
      <h2>
        <button type="button" className="label flex min-h-[44px] w-full items-center gap-2 text-left hover:text-ink" aria-expanded={open} aria-controls={`task-${id}`} onClick={toggle}>
          <Icon name="chevronRight" size={16} className={`shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} />{title}
        </button>
      </h2>
      <div id={`task-${id}`} hidden={!open} className="pb-3">{children}</div>
    </div>
  )
}

const LIST = 'list-disc pl-5'
const SAMPLE = 'code whitespace-pre-wrap break-words text-[13px] text-ink'

/** "Input: 6 3 → Prints: 18" on one line; a value of several lines gets a block of its own. */
function Sample({ sample }: { sample: NonNullable<ActivityDTO['sample']> }) {
  const call = sample.call && shortCall(sample.call)
  const given = call || sample.input?.trim()
  const prints = sample.output.trimEnd()
  const block = (t: string) => t.includes('\n')
  const show = (t: string) => block(t) ? <pre className={`${SAMPLE} my-1 rounded-md border border-line bg-sunken p-2`}>{t}</pre> : <span className={SAMPLE}>{t}</span>
  return (
    <div className="text-ink-muted" data-testid="task-sample">
      {given && <>{!call && 'Input: '}{show(given)}{!block(given) && ' → '}</>}Prints: {show(prints)}
    </div>
  )
}

function ProblemContent({ a, prereqs, steps }: { a: ActivityDTO; prereqs: { id: string; label: string }[]; steps?: string[] }) {
  const isCode = a.kind === 'code' || a.kind === 'fix'
  const checks = a.checks.filter((c) => c.basis !== 'response')
  const lines = [...new Set([...a.requirements, ...a.constraints, ...checks.filter((c) => c.level !== 'supplementary').map((c) => c.description)])]
  const own = lines.filter((t) => !GENERAL_RULES.has(t))
  const quality = checks.filter((c) => c.level === 'supplementary')
  const hidden = a.tests.filter((t) => t.hidden).length
  return (
    <div className="text-sm">
      <Section title="Scenario">
        <p>{a.scenario}</p>
        <p className="mt-1.5 font-semibold">{a.task}</p>
      </Section>
      {steps && <Section title="What to do"><ol className="list-decimal space-y-1 pl-5 marker:text-ink-muted" data-testid="task-steps">{steps.map((s) => <li key={s} className="pl-1">{s}</li>)}</ol></Section>}
      {a.sample && <Section title="Sample"><Sample sample={a.sample} /></Section>}
      {own.length + quality.length > 0 && (
        <Section title="Requirements">
          {own.length > 0 && <ul className={LIST} data-testid="task-requirements">{own.map((t) => <li key={t}>{t}</li>)}</ul>}
          {quality.length > 0 && <><p className="mt-1.5 text-ink-muted">Counts for code accuracy, not required to pass:</p><ul className={LIST}>{quality.map((c) => <li key={c.id}>{c.description}</li>)}</ul></>}
        </Section>
      )}
      <div className="mt-3">
        <Fold id="rules" title="Rules">
          <ul className={LIST}>
            {lines.filter((t) => GENERAL_RULES.has(t)).map((t) => <li key={t}>{t}</li>)}
            {isCode && <li>{a.tests.length} test case{a.tests.length === 1 ? '' : 's'}{hidden ? `, ${hidden} hidden` : ''}.</li>}
          </ul>
        </Fold>
        <Fold id="about" title="About this activity">
          <h3 className="label mb-1">Target competencies</h3>
          <ul className={LIST}>{a.competencies.map((c) => <li key={c}>{c}</li>)}</ul>
          <h3 className="label mb-1 mt-3">Prerequisite skills</h3>
          <div className="flex flex-wrap gap-1">{prereqs.length ? prereqs.map((p) => (a.difficulty === 'hard' ? <Pill key={p.id} tone="sky">SO {p.id} · {p.label}</Pill> : <Link key={p.id} to={`/so/${p.id}`} onClick={() => noteAssist(a.id, 'reference')}><Pill tone="sky">SO {p.id} · {p.label}</Pill></Link>)) : <span className="text-ink-muted">None — starting skill</span>}</div>
        </Fold>
      </div>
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
  // the code that produced `run`, and the failed runs of this visit (kept only while the page is open)
  const [ran, setRan] = useState('')
  const [failedRuns, setFailedRuns] = useState<{ run: RunResult; source: string; no: number }[]>([])
  const runCount = useRef(0)
  const [zoom, setZoom] = useState(1)
  const record = (result: RunResult, source: string) => {
    setRun(result)
    setRan(source)
    const no = ++runCount.current
    if (result.compileErrors.length || result.runtimeError) setFailedRuns((list) => [...list, { run: result, source, no }].slice(-10))
  }
  const [step, setStep] = useState(0)
  const [ev, setEv] = useState<EvaluationDTO | undefined>(() => getState().evaluations[a.id])
  const [decisions, setDecisions] = useState<Decision[]>([])
  const [remOpened, setRemOpened] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const lastRem = model.remediations.at(-1)
  const slipHere = !!lastRem && lastRem.stage === 'slip' && lastRem.originActivityId === a.id && !model.attempts.some((x) => x.activityId === a.id && x.ts > (lastRem.endedAt ?? ''))
  const [tool, setTool] = useState<Tool | null>(slipHere && a.difficulty !== 'hard' ? 'tutor' : null)
  // the tutor stays mounted once opened, so hints already shown survive switching tools
  const [tutorSeen, setTutorSeen] = useState(tool === 'tutor')
  const panelRef = useRef<HTMLElement>(null)
  const desk = useMinWidth(1024)
  const xl = useMinWidth(1280)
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
  const openTool = (t: Tool | null) => {
    setTool(t)
    if (t === 'tutor') setTutorSeen(true)
    if (t && !desk) setTimeout(() => panelRef.current?.scrollIntoView({ block: 'nearest' }), 0)
  }
  const o = catalog.objectives.find((x) => x.id === a.objective)!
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
  const hard = a.difficulty === 'hard'
  const readOnly = access.readOnly
  const snap = run?.snapshots[Math.min(step, (run?.snapshots.length ?? 1) - 1)]
  const sample = a.tests.find((t) => t.isSample && !t.hidden)
  const locked = isPredict && !vizOpen
  const answerRef = useRef<HTMLElement>(null)
  // State B: the visualizer is open on a run with steps; the middle shows only the code
  const stepping = tool === 'viz' && !predicting && !locked && a.kind !== 'build' && !!run?.snapshots.length
  const steps = run?.snapshots.length ?? 0
  useStepKeys(stepping, steps, setStep)
  const [checkSlot, setCheckSlot] = useState<HTMLSpanElement | null>(null)
  const [answerNo, setAnswerNo] = useState(0) // remounts the pieces or memory boxes on Reset
  const [jump, setJump] = useState<{ line: number }>()
  // Ctrl or Cmd + Enter checks the skill; taken before the editor, which would insert a line
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return
      if (e.target !== document.body && !answerRef.current?.contains(e.target as Node)) return
      if (answerRef.current?.dataset.stepping === 'true') return
      e.preventDefault()
      e.stopPropagation()
      answerRef.current?.querySelector<HTMLButtonElement>('[data-check]')?.click()
    }
    addEventListener('keydown', onKey, true)
    return () => removeEventListener('keydown', onKey, true)
  }, [])
  // "Try again" only moves focus to the answer; it never resets or recounts the attempt
  const tryAgain = () => {
    setTimeout(() => answerRef.current?.querySelector<HTMLElement>('.cm-content, textarea:not([readonly]), input, [role=group] button')?.focus(), 0)
  }
  const askHint = () => openTool('tutor')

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

  // opening Visualize runs the current work and starts at step 1; it never runs the reference solution
  const visualize = () => {
    setErr('')
    openTool('viz')
    if (isPredict) {
      if (vizOpen) record(runC(predictProgram), predictProgram)
    } else if (isCode && a.difficulty === 'easy' && !run) {
      setPredicting(true) // Easy tasks start with a prediction; the visualizer then confirms it
      return
    } else if (isCode) runCode(null)
    setStep(0)
  }
  const selectTool = (t: Tool | null) => (t === 'viz' ? visualize() : openTool(t))
  const runCode = (pred: string | null) => {
    const program = assembleProgram(a.mode, code, sample?.main)
    const local = () => record(runC(program, { stdin: stdinText }), code)
    // the server's visualizer when it offers one; otherwise, or when it fails, the built-in one (with a note and Retry)
    if (getState().capabilities.serverVisualization) {
      void serverRun(svc().features, a.id, program, stdinText || undefined).then((r) => {
        if ('run' in r) { record(r.run, code); return }
        local()
        toast('Built-in visualizer used', { description: r.note, action: { label: 'Retry', onClick: () => runCode(pred) } })
      })
    } else local()
    setPredictedFor(pred)
    setPredicting(false)
    setStep(0)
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
      openTool('feedback')
      for (const d of out.decisions) {
        const title = TOAST[d.kind]
        if (title) toast(title, { description: d.reason })
      }
      if (isCode) record(runC(assembleProgram(a.mode, code, sample?.main), { stdin: sample?.stdin }), code)
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      setErr(msg)
      toast.error('Could not check your work', { description: `${msg} Your code is saved — try again.` })
    } finally {
      setBusy(false)
    }
  }
  const reset = async () => {
    if (!(await askConfirm(isCode ? 'Reset the editor to the starter code? Your current code will be replaced.' : 'Clear your current answer?'))) return
    if (isCode) { setCode(a.starter); saveDraft(a.id, a.starter) }
    setPrediction('')
    setAnswerNo((n) => n + 1)
    setRun(undefined)
    setJump(undefined)
    toast(isCode ? 'Editor reset to the starter code' : 'Answer cleared')
  }
  const openVisualizerEarly = async () => {
    if (!(await askConfirm('Open the visualizer before your prediction is correct? This attempt will then count as guided, not independent.'))) return
    await markVisualizerUsed(a.id)
    record(runC(predictProgram), predictProgram)
    setStep(0)
  }
  const diagnostics = ev?.diagnostics ?? []
  const where = (d: { line?: number; location: string }) => (d.location === 'harness' ? 'in the test’s main(), which calls your function — check your parameter types' : d.line ? `line ${d.line}` : '')
  const skillLabel = (s: string) => content.subSkills[s]?.label ?? s
  const prereqs = o.prereqs.map((p) => ({ id: p, label: STATUS_LABEL[model.objectives[p].status] }))
  const msg = 'rounded-md border border-line px-3 py-2 text-sm code'
  // a runtime message is shown once, under the visible test it stopped; the diagnostics list keeps the rest
  const testErrors = (ev?.tests ?? []).filter((t) => !t.passed && !t.hidden && t.error).map((t) => t.error!)
  const otherDiags = diagnostics.filter((d) => d.severity !== 'runtime' || !testErrors.some((e) => diagFor([d], e)))

  const checkBtn = (isCode || isTrace) && <button className="btn btn-primary btn-sm" onClick={doSubmit} disabled={busy || readOnly || (isTrace && !prediction.trim())} data-testid="check-skill" data-check title="Ctrl + Enter">{busy ? 'Checking…' : 'Check my skill'}</button>
  const fileLabel = isTrace ? 'program.c (read-only — predict its output)' : a.kind === 'build' ? 'build the construction' : a.kind === 'memory' ? 'program.c (read-only — predict memory)' : a.mode === 'program' ? 'program.c' : 'solution.c — tests supply main()'

  // What to do steps are guidance: none on a verification or check try, which is without help
  const task = <ProblemContent a={a} prereqs={prereqs} steps={verifying ? undefined : stepsFor(a.id, a.kind)} />

  const editorPanel = (
    <section ref={answerRef} data-stepping={stepping} className="cf-panel flex min-h-0 min-w-0 flex-col overflow-hidden" aria-label="Code">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        {stepping && snap ? (
          <>
            <span className={`text-sm font-medium ${snap.kind === 'error' ? 'text-error' : 'text-ink'}`} data-testid="exec-line">Line {snap.line}: {snap.kind === 'error' ? 'stops here' : 'executing'}</span>
            <button type="button" className="btn btn-outline btn-sm ml-auto min-h-[44px]" onClick={() => openTool(null)}>Back to building</button>
          </>
        ) : <span className="code text-xs text-ink-muted">{fileLabel}</span>}
      </div>
      {stepping && (a.kind === 'build' || a.kind === 'memory') && <div className="min-h-[240px] flex-1 overflow-hidden"><Editor value={ran} readOnly hlLine={snap?.kind === 'error' ? undefined : snap?.line} errLine={snap?.kind === 'error' ? snap.line : undefined} /></div>}
      <div className={`min-h-[72px] flex-1 overflow-hidden ${stepping && (a.kind === 'memory') ? 'hidden' : ''}`}>
        {a.kind === 'build' ? (
          <div className="scroll-thin h-full overflow-auto p-4">{a.starter && <CodeBlock code={a.starter} lines className="mb-3" />}<p className="mb-3 text-sm">{a.build?.prompt}</p><TokenBuilder key={answerNo} actionSlot={checkSlot} tokens={a.build?.tokens ?? []} disabled={busy || readOnly} label="Check my skill" onSubmit={(tokens) => void send({ kind: 'build', tokens })} /></div>
        ) : a.kind === 'memory' ? (
          <div className="scroll-thin h-full overflow-auto p-4"><p className="mb-3 text-sm">{a.memory?.prompt}</p><MemoryBoxes key={answerNo} actionSlot={checkSlot} code={a.memory?.program} cells={a.memory?.cells ?? []} disabled={busy || readOnly} label="Check my skill" onSubmit={(cells) => void send({ kind: 'memory', cells })} /></div>
        ) : (
          <Editor value={stepping ? ran : isTrace ? a.program ?? '' : code} onChange={stepping || isTrace || readOnly ? undefined : (v) => { setJump(undefined); setCode(v); saveDraft(a.id, v) }} readOnly={stepping || isTrace || readOnly}
            hlLine={stepping && snap?.kind !== 'error' ? snap?.line : undefined}
            errLine={stepping ? (snap?.kind === 'error' ? snap.line : undefined) : jump?.line ?? diagnostics.find((d) => d.location === 'student' && d.severity !== 'warning')?.line} jump={jump} />
        )}
      </div>
      {isCode && !readOnly && !stepping && <p className="shrink-0 border-t border-line px-3 py-1.5 text-xs text-ink-muted">Tab indents. To move on with the keyboard, press Esc, then Tab.</p>}
      {isTrace && !stepping && (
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
      <div className={`shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-3 py-2 ${stepping ? 'hidden' : 'flex'}`} data-testid="answer-footer">
        {checkBtn}
        <span ref={setCheckSlot} className="contents" />
        {!readOnly && (
          <Tip label="Reset your answer" side="top">
            <button className="btn btn-outline w-11 px-0" aria-label="Reset your answer" onClick={reset}><Icon name="replay" size={16} /></button>
          </Tip>
        )}
        {ev && <button type="button" className={`text-sm font-medium hover:underline ${ev.passed ? 'text-ok' : 'text-error'}`} onClick={() => openTool('feedback')}><span role="status" data-testid="inline-result">{resultSummary(a, ev)}</span></button>}
        <button className="btn btn-ghost ml-auto" disabled={readOnly || hintMax - opened <= 0} onClick={askHint}>Use a hint ({Math.max(0, hintMax - opened)})</button>
      </div>
    </section>
  )

  const runErrors = run?.compileErrors ?? []
  const errorCount = runErrors.length + diagnostics.length + (run?.runtimeError ? 1 : 0)
  const failed = ev ? failedCount(a, ev) : 0
  const badges: Partial<Record<Tool, { text: string; label: string }>> = {}
  if (ev) badges.feedback = ev.passed ? { text: 'OK', label: 'passed' } : failed ? { text: String(failed), label: `${failed} not passed` } : { text: '!', label: 'not yet' }
  if (errorCount) badges.errors = { text: String(errorCount), label: `${errorCount} to look at` }

  const replayRun = (f: { run: RunResult; source: string }) => {
    setPredicting(false)
    setRun(f.run)
    setRan(f.source)
    setStep(Math.max(0, f.run.snapshots.length - 1))
    openTool('viz')
  }
  const runHistory = failedRuns.length > 0 && (
    <div className="space-y-2">
      <h3 className="label">Errors from your runs</h3>
      {[...failedRuns].reverse().map((f) => {
        const e = f.run.compileErrors[0] ?? f.run.runtimeError!
        return (
          <div key={f.no} className={`${msg} border-error bg-error-soft text-error`}>
            Run {f.no}, line {e.line}: {e.msg}
            {f.run.snapshots.length > 0 && <button type="button" className="btn btn-outline btn-sm mt-2 block min-h-[44px] font-sans" onClick={() => replayRun(f)}>Replay that run</button>}
          </div>
        )
      })}
    </div>
  )

  const vizBody = predicting ? (
    <div className="space-y-2" data-testid="predict-first">
      <label className="label" htmlFor="runpred">Before you run: what will {a.mode === 'function' ? 'the sample test' : 'the program'} print?</label>
      <textarea id="runpred" value={runPrediction} onChange={(e) => setRunPrediction(e.target.value)} rows={3} className="input code" spellCheck={false} placeholder="The output you expect" />
      <button className="btn btn-primary btn-sm" disabled={!runPrediction.trim()} onClick={() => runCode(runPrediction)}>Run and compare</button>
    </div>
  ) : locked ? (
    <div className="space-y-2" data-testid="viz-locked">
      <p><b className="font-medium">Answer first.</b> <span className="text-ink-muted">{a.kind === 'memory' ? 'Predict the memory boxes first.' : 'Predict the output first.'} The visualizer unlocks after a correct prediction or two wrong tries.</span></p>
      {!readOnly && <button className="btn btn-outline btn-sm" onClick={openVisualizerEarly}>Open the visualizer now (this try becomes guided)</button>}
    </div>
  ) : a.kind === 'build' ? (
    <Notice tone="slate">Step-by-step runs are not available for Build a construction activities.</Notice>
  ) : run && run.snapshots.length && snap ? (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="font-medium">Step {Math.min(step, steps - 1) + 1} · line {snap.line}</span>
        <button type="button" className="btn btn-outline ml-auto w-11 px-0" aria-label="Zoom out" title="Zoom out" disabled={zoom <= 0.8} onClick={() => setZoom((z) => Math.round((z - 0.2) * 10) / 10)}>-</button>
        <button type="button" className="btn btn-outline w-11 px-0" aria-label="Zoom in" title="Zoom in" disabled={zoom >= 1.4} onClick={() => setZoom((z) => Math.round((z + 0.2) * 10) / 10)}>+</button>
      </div>
      <Visualizer snaps={run.snapshots} step={step} setStep={setStep} truncated={run.truncated} voiceAllowed={!hard && !verifying} activityId={a.id} narration={a.difficulty === 'medium' ? 'short' : 'detailed'} flow callMarks heap={run.snapshots.some((x) => x.heap.length > 0)}
        render={(p) => (
          <>
            <ExecutionToolbar controls={p.controls} slider={p.slider} testId="workspace-playback" />
            <SnapshotConsole snap={snap} prev={step > 0 ? run.snapshots[Math.min(step, steps - 1) - 1] : undefined} testId="visualizer-console" />
            <div style={{ zoom }}>{p.memory}</div>
            <div><h3 className="label mb-1">What’s happening</h3>{p.narration}</div>
          </>
        )} />
    </div>
  ) : run && runErrors.length ? (
    <Notice tone="rose" title="Did not compile">Fix the compile error to visualize execution. Errors explains where.</Notice>
  ) : (
    <Notice tone="slate">Open Visualize to step through the program: call stack and frames, parameters, returned values, teaching addresses, pointer arrows, arrays, structs, heap blocks and console output. The run is made by CForge’s built-in C interpreter for a teaching subset of C.</Notice>
  )

  const errorsBody = (
    <div className="space-y-2">
      {runErrors.map((d, i) => <div key={'r' + i} className={`${msg} border-error bg-error-soft text-error`}>error (line {d.line}): {d.msg}</div>)}
      {run?.runtimeError && <div className={`${msg} border-error bg-error-soft text-error`}>runtime error (line {run.runtimeError.line}): {run.runtimeError.msg}</div>}
      {diagnostics.map((d, i) => <div key={i} className={`${msg} ${d.severity === 'warning' ? 'border-warn bg-warn-soft text-warn' : 'border-error bg-error-soft text-error'}`}>{d.severity} ({where(d)}): {d.message}</div>)}
      {!errorCount && <div className="text-ink-muted">No compiler or runtime messages.</div>}
      {runHistory}
    </div>
  )

  const consoleBody = (
    <div className="space-y-2">
      {sample?.stdin !== undefined && isCode && (
        <label className="mb-3 block"><span className="label">Standard input for the next run</span>
          <textarea value={stdinText} onChange={(e) => setStdinText(e.target.value)} rows={2} className="input code mt-1" spellCheck={false} />
        </label>
      )}
      {run ? (
        <>
          {predictedFor !== null && !runErrors.length && (() => {
            const diff = firstMismatch(predictedFor, run.output)
            return <Notice tone={diff ? 'amber' : 'emerald'}>{diff ? `Your prediction differs from what your code prints at line ${diff.line}. Step through the visualizer to see why.` : 'Your prediction matches what your code prints.'}</Notice>
          })()}
          {run.warnings.map((d, i) => <div key={i} className={`${msg} border-warn bg-warn-soft text-warn`}>warning (line {d.line}): {d.msg}</div>)}
          {runErrors.length ? <div className="text-ink-muted">The program did not compile, so there is no output. See Errors.</div> : <pre className="code rounded-md border border-line bg-sunken p-2 text-[13px]">{run.output || '(no output)'}{run.runtimeError ? '\n[program stopped]' : run.ok ? `\n[exited with ${run.exitCode ?? 0}]` : ''}</pre>}
          {isCode && a.mode === 'function' && sample && <div className="text-ink-muted">Ran with the sample test’s main().</div>}
        </>
      ) : <div className="text-ink-muted">Program output appears here after a run. Open Visualize to run your work.</div>}
    </div>
  )

  const toolPanel = (tool || tutorSeen) && (
    <section ref={panelRef} hidden={!tool} className={`cf-panel min-h-0 min-w-0 scroll-mt-20 flex-col overflow-hidden ${tool ? 'flex' : 'hidden'}`} aria-label={tool ? TOOL_TITLE[tool] : 'Tool panel'}>
      <h2 className="shrink-0 border-b border-line px-3 py-2 text-sm font-semibold">{tool && TOOL_TITLE[tool]}{tool === 'feedback' && ev && <span className="font-normal text-ink-muted"> · Attempt {ev.submissionNo}</span>}</h2>
      <div className="scroll-thin min-h-0 flex-1 overflow-auto p-3 text-sm">
        {err && <Notice tone="rose" title="Could not check your work">{err}</Notice>}
        {tutorSeen && <div hidden={tool !== 'tutor'}><Tutor a={a} snap={snap} readOnly={readOnly} autoHint={slipHere} verifying={verifying} /></div>}
        {tool === 'viz' && vizBody}
        {tool === 'feedback' && (ev ? (
          <div className="space-y-3">
            <Notice tone={ev.passed ? 'emerald' : 'amber'}><b data-testid="feedback-banner" role="status">{feedbackHead(a, ev)}</b></Notice>
            <Feedback key={ev.createdAt} a={a} ev={ev} decisions={decisions} remOpened={remOpened} skillLabel={skillLabel} onTryAgain={tryAgain} onHint={askHint} errorLine={(e) => isCode ? diagFor(diagnostics, e)?.line : undefined} onJump={(line) => setJump({ line })} />
            {otherDiags.length > 0 && (
              <div className="space-y-2" data-testid="feedback-diagnostics">
                <h3 className="label">Compiler diagnostics</h3>
                {otherDiags.map((d, i) => (
                  <div key={i} className={`${msg} whitespace-pre-wrap [overflow-wrap:anywhere] ${d.severity === 'warning' ? 'border-warn bg-warn-soft text-warn' : 'border-error bg-error-soft text-error'}`}>
                    {d.severity} ({where(d)}): {d.message}
                    {isCode && d.location === 'student' && d.line && <button className="btn btn-outline btn-sm mt-2 block min-h-[44px] font-sans" onClick={() => setJump({ line: d.line! })}>Jump to line {d.line}</button>}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : <div className="text-ink-muted">{isTrace ? 'Predict the output, then select “Check my skill”.' : 'Select “Check my skill” to run every test. Results are grouped by sub-skill; there is no score.'}</div>)}
        {tool === 'errors' && errorsBody}
        {tool === 'console' && consoleBody}
      </div>
    </section>
  )

  // geometry of the resizable panels (desktop only)
  const SPLIT = 8
  const W = gridW || 1000
  // wide screens: the task is a column, folded to a strip while the visualizer is open
  const folded = tool === 'viz'
  const inlineProblem = desk && xl && !folded
  const pw = Math.min(Math.max(problemW, 220), 480)
  const RAIL = 72 + SPLIT
  const rw = Math.max(320, Math.min(rightW ?? Math.round(W * (stepping ? 0.52 : 0.38)), W - (inlineProblem ? pw + SPLIT : 0) - SPLIT - RAIL - 360))
  const cols = [xl && (folded ? `36px ${SPLIT}px` : `${pw}px ${SPLIT}px`), 'minmax(0,1fr)', tool && `${SPLIT}px ${rw}px`, `${SPLIT}px 72px`].filter(Boolean).join(' ')

  return (
    <div className={`cf-activity flex flex-col gap-3 ${desk ? 'min-h-[520px] flex-1' : ''}`}>
      {/* top bar: where I am and what this is. Deliberately no score. */}
      <div className="cf-panel flex shrink-0 flex-col gap-1.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-6" data-testid="skill-bar">
        <div className="min-w-0">
          <Link to={`/so/${a.objective}`} className="tap block text-sm text-ink-muted hover:text-ink hover:underline"><span className="min-w-0 truncate">← SO {a.objective} · {o.title}</span></Link>
          <h1 className="text-xl font-semibold leading-tight">{a.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-ink-muted lg:justify-end">
          <DiffBadge d={a.difficulty} />
          {a.challenge && <Pill tone="violet">Integrated challenge {a.challenge.category} · {a.challenge.transfer} transfer</Pill>}
          {access.context && access.context !== 'practice' && <Pill tone="amber">{access.context === 'remediation' ? (checking ? 'Reinforcement check · no help' : 'Reinforcement') : access.context === 'resume' ? 'Resumed challenge' : access.context === 'integration' ? 'Integration practice' : `Verification · try ${verificationTries(model, a.id) + 1} of ${model.thresholds.verificationMaxSubmissions}`}</Pill>}
          <span className="inline-flex items-center gap-2"><HeaderActions /></span>
        </div>
      </div>
      {readOnly && <Notice tone="amber" title={rem?.originActivityId === a.id ? 'Saved challenge (read-only)' : 'Read-only'}>{access.reason}</Notice>}
      {slipHere && <Notice tone="emerald" title="The quick check says it was a slip">You handled “{content.subSkills[lastRem!.subSkill]?.label}” on its own, so keep working here. {model.pendingAssist[a.id]?.hintMax ? 'The tutor’s Level 1 hint (where to look) is open; this try counts as guided.' : 'No hint is given on a verification try.'}</Notice>}
      {access.context === 'resume' && <Notice tone="violet" title="Welcome back to your original challenge">Your saved code is restored. Show that you can apply “{rem ? skillLabel(rem.subSkill) : ''}” in this context.</Notice>}

      {desk && !xl && <aside className="cf-panel scroll-thin max-h-[28vh] shrink-0 overflow-auto p-4" aria-label="Task">{task}</aside>}

      {desk ? (
        <div ref={gridRef} className="grid min-h-0 flex-1" style={{ gridTemplateColumns: cols }}>
          {xl && folded && (
            <>
              <aside className="cf-panel flex items-start justify-center pt-4" aria-label="Task, folded while the visualizer is open"><span className="text-xs font-semibold tracking-wide text-ink-muted [writing-mode:vertical-rl]">TASK</span></aside>
              <span aria-hidden />
            </>
          )}
          {inlineProblem && (
            <>
              <aside className="cf-panel scroll-thin min-h-0 min-w-0 overflow-auto p-4" aria-label="Task">{task}</aside>
              <Splitter label="Resize the task panel" value={pw} min={220} max={480} onChange={setProblemW} />
            </>
          )}
          {editorPanel}
          {tool && <Splitter label="Resize the tool panel" value={rw} min={320} max={Math.max(320, W - 360 - RAIL - (inlineProblem ? pw + SPLIT : 0) - SPLIT)} invert onChange={setRightW} />}
          {toolPanel}
          <span aria-hidden />
          <ToolRail row={false} open={tool} badges={badges} onSelect={selectTool} />
        </div>
      ) : (
        <div className="space-y-3">
          <aside className="cf-panel p-4" aria-label="Task">{task}</aside>
          <div className="flex min-h-[420px] flex-col [&>section]:flex-1">{editorPanel}</div>
          <ToolRail row open={tool} badges={badges} onSelect={selectTool} />
          {toolPanel && <div className={tool ? 'flex min-h-[420px] flex-col [&>section]:flex-1' : ''}>{toolPanel}</div>}
        </div>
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

function failedCount(a: ActivityDTO, ev: EvaluationDTO) {
  if (ev.trace) return ev.trace.lines.filter((l) => l.status !== 'correct').length + ev.trace.missingLines
  if (ev.cells) return ev.cells.filter((c) => !c.correct).length
  if ((a.kind === 'code' || a.kind === 'fix') && ev.tests.length) return ev.tests.filter((t) => !t.passed).length
  return ev.checks.filter((c) => !c.passed).length
}

/** The feedback banner: the verdict and real counts, never a score. */
function feedbackHead(a: ActivityDTO, ev: EvaluationDTO) {
  const total = ev.trace ? ev.trace.lines.length + ev.trace.missingLines : ev.cells ? ev.cells.length : (a.kind === 'code' || a.kind === 'fix') && ev.tests.length ? ev.tests.length : ev.checks.length
  const ok = total - failedCount(a, ev)
  const word = ev.passed ? 'Correct' : ok > 0 ? 'Almost there' : 'Not yet'
  return total ? `${word} · ${ok} of ${total} checks passed` : word
}

/** Where to look, never what the answer is. */
function whereToLook(a: ActivityDTO, ev: EvaluationDTO) {
  if (ev.trace) {
    const bad = ev.trace.lines.find((l) => l.status !== 'correct')
    return bad ? `Check line ${bad.index + 1} of your prediction.` : 'The program prints more lines than your prediction has.'
  }
  if (ev.cells?.some((c) => !c.correct)) return 'Check the items marked “not yet” below.'
  return undefined
}

/** The diagnostic a test's runtime message came from (same message), for its line. */
function diagFor<D extends { severity: string; message: string; line?: number; location: string }>(diags: D[], error: string) {
  return diags.find((d) => d.severity === 'runtime' && d.location === 'student' && (d.message === error || error.includes(d.message) || d.message.includes(error)))
}

function Feedback({ a, ev, decisions, remOpened, skillLabel, onTryAgain, onHint, errorLine, onJump }: { a: ActivityDTO; ev: EvaluationDTO; decisions: Decision[]; remOpened: boolean; skillLabel: (s: string) => string; onTryAgain: () => void; onHint: () => void; errorLine: (error: string) => number | undefined; onJump: (line: number) => void }) {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const last = model.attempts.filter((x) => x.activityId === a.id).at(-1)
  const rec = recommend(model, content)
  // the engine's plain-language note about where this mistake comes from is the diagnosis; it is not repeated below
  const note = !ev.passed && ev.diagnosis.status === 'identified' ? decisions.find((d) => (d.kind === 'continue_practice' || d.kind === 'revisit_prerequisite') && d.subSkill === ev.diagnosis.subSkill) : undefined
  const codeTests = (a.kind === 'code' || a.kind === 'fix') && ev.tests.length > 0
  // the tests list already says which tests failed, so an unidentified result on a code task gets no extra box
  const reason = ev.diagnosis.status === 'identified' ? note?.reason ?? ev.diagnosis.reason : codeTests ? undefined : whereToLook(a, ev) ?? ev.diagnosis.reason
  // only the first failed visible test starts open
  const [open, setOpen] = useState<Set<string>>(() => new Set(ev.tests.filter((t) => !t.passed && !t.hidden).slice(0, 1).map((t) => t.testId)))
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const wrap = 'whitespace-pre-wrap [overflow-wrap:anywhere]'
  const out = `code ${wrap} rounded border border-line bg-sunken p-1.5 text-[13px]`
  return (
    <div className="space-y-3" data-testid="feedback">
      <div className="flex flex-wrap items-center gap-2">
        {ev.passed ? <span className="cf-try" data-try={last?.independent ? 'independent' : 'guided'}><Mark ok />{last?.independent ? 'Skill shown independently' : 'Passed with help — counts as guided'}</span> : <span className="cf-status" data-status="needs_development">Not yet</span>}
        {ev.submissionNo > 1 && <span className="text-ink-muted">Submission {ev.submissionNo} on this activity (recorded for attempts-to-correctness).</span>}
      </div>
      {remOpened ? (
        <div className="flex flex-wrap gap-2"><button className="btn btn-primary" onClick={() => navigate('/check')} data-testid="start-quick-check">Start the quick check</button></div>
      ) : (
        ev.passed
          ? rec.activityId !== a.id && <div className="flex flex-wrap items-center gap-2"><button className="btn btn-primary" onClick={() => navigate(rec.route)}>{rec.action}</button><span className="text-ink-muted">Why: {rec.reason}</span></div>
          : <div className="flex flex-wrap items-center gap-2"><span className="font-medium">Next step:</span><button className="btn btn-primary btn-sm" onClick={onTryAgain} data-testid="try-again">Try again</button><button className="btn btn-outline btn-sm" onClick={onHint}>Ask the tutor</button></div>
      )}

      {!ev.passed && reason && (
        <Notice tone={ev.diagnosis.status === 'identified' ? 'rose' : 'slate'} title={ev.diagnosis.status === 'identified' && !note ? `Weak sub-skill: ${skillLabel(ev.diagnosis.subSkill!)}` : undefined}>
          <span data-testid="diagnosis-reason">{reason}</span>
        </Notice>
      )}
      {ev.bySubSkill.length > 0 && (
        <div>
          <div className="label mb-1">Skills this task checks</div>
          <div className="flex flex-wrap gap-1.5" data-testid="by-subskill">
            {ev.bySubSkill.map((x) => <Pill key={x.subSkill}><span className={x.failed ? 'text-error' : 'text-ok'}><Mark ok={!x.failed} /></span><span className="text-ink">{skillLabel(x.subSkill)}</span><span className="sr-only">{x.failed ? ', not yet' : ', passed'}</span></Pill>)}
          </div>
        </div>
      )}
      {codeTests && (
        <ul className="divide-y divide-line border-y border-line" aria-label="Tests">
          {ev.tests.map((t) => {
            const isOpen = open.has(t.testId)
            const line = t.error && !t.hidden ? errorLine(t.error) : undefined
            return (
              <li key={t.testId} className={`border-l-2 ${t.passed ? 'border-transparent' : 'border-error'}`}>
                <button type="button" className="flex min-h-11 w-full items-center gap-2 pl-2 text-left hover:bg-sunken" aria-expanded={isOpen} aria-controls={`test-${t.testId}`} onClick={() => toggle(t.testId)}>
                  <Icon name="chevronRight" size={14} className={`shrink-0 text-ink-muted ${isOpen ? 'rotate-90' : ''}`} />
                  <span className={t.passed ? 'text-ok' : 'text-error'}><Mark ok={t.passed} /><span className="sr-only">{t.passed ? 'Passed' : 'Not passed'}</span></span>
                  <span className="font-medium">{t.name}</span>
                  {t.isSample && <Pill tone="sky">sample</Pill>}{t.hidden && <Pill tone="slate">hidden</Pill>}
                </button>
                {isOpen && (
                  <div id={`test-${t.testId}`} className="space-y-2 pb-3 pl-8 pr-2">
                    {t.hidden && <p className="text-ink-muted">Hidden test: only the result and the skill it checks are shown.</p>}
                    {!t.passed && t.isSample && t.expectedOutput !== undefined && (
                      <>
                        <div><div className="text-xs text-ink-muted">Expected</div><pre className={out}>{t.expectedOutput}</pre></div>
                        <div><div className="text-xs text-ink-muted">Your output</div><pre className={out}>{t.actualOutput || '(nothing)'}</pre></div>
                      </>
                    )}
                    {!t.passed && !t.isSample && t.firstMismatch && <div className={`code text-[13px] ${wrap}`}>First difference at output line {t.firstMismatch.line}: expected <b>{t.firstMismatch.expected}</b>, yours <b>{t.firstMismatch.actual}</b></div>}
                    {!t.passed && !t.hidden && t.error && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className={`code text-[13px] text-error ${wrap}`}>{t.error}</span>
                        {line && <button type="button" className="btn btn-outline btn-sm font-sans" onClick={() => onJump(line)}>Jump to line {line}</button>}
                      </div>
                    )}
                    <p className="text-ink-muted">Checks: {t.skills.map(skillLabel).join(', ') || '—'}</p>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {ev.cells && <ul className="flex flex-wrap gap-2">{ev.cells.map((c) => <li key={c.name}><Pill tone={c.correct ? 'emerald' : 'rose'}>{c.name} <Mark ok={c.correct} />{c.correct ? 'correct' : 'not yet'}</Pill></li>)}</ul>}
      {decisions.filter((d) => d.kind !== 'status_change' && d !== note).map((d, i) => <Notice key={i} tone="violet" title={i === 0 ? 'Adaptive engine (provisional rules)' : undefined}>{d.reason}</Notice>)}
    </div>
  )
}
