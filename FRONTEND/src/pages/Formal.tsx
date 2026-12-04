// Formal Assessment Mode (SRS FR-FAM-01 to FR-FAM-15). The student sees the assigned form only: no visualizer,
// playgrounds, tutor, voice-over, hints, concept references, recommendations or remediation, and after a submission
// only the compiler and runtime messages. The server enforces all of it; this page only does not offer it.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import Editor from '../components/Editor'
import { askConfirm } from '../components/confirm'
import { CodeBlock, Notice, fmtTime, navigate } from '../components/primitives'
import { PageHeader, Panel } from '../components/ui'
import { finishFormal, refreshFormal, startFormal, submitFormal, svc, useApp } from '../state/store'
import { isServiceError } from '../services/errors'
import { browserStore, uuid } from '../services/storage'
import { runC, type RunResult } from '../engine/c/interpreter'
import { assembleProgram } from '../engine/grading/harness'
import type { FormalSubmitResult, FormalTaskDTO, FormalTasksDTO, Submission } from '../services/api/types'

const PHASE = { pre: 'Pre-test', post: 'Post-test' } as const
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
/** The session ended meanwhile (time window over, or voided): reload it, which closes the assessment view. */
const ended = (e: unknown) => { if (isServiceError(e) && (e.code as string).startsWith('FORMAL_SESSION_')) void refreshFormal() }

/** Shown in the learning environment: an authorized session the student can start (or one not open yet). */
export function FormalStart() {
  const f = useApp((s) => s.formal)
  const [busy, setBusy] = useState(false)
  if (!f) return <Notice tone="sky" title="No formal assessment">There is no formal assessment open for you.</Notice>
  const start = async () => {
    if (!(await askConfirm('Start the formal assessment now? The learning environment closes until you finish it.'))) return
    setBusy(true)
    try { await startFormal() } catch (e) { toast.error('The assessment could not start', { description: errorText(e) }) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-5" data-testid="formal-start">
      <PageHeader eyebrow="Formal assessment" title={PHASE[f.phase]} summary={`Open until ${fmtTime(f.expiresAt)}.`} />
      {f.status === 'not_yet_open' && <Notice tone="amber" title="Not open yet">This assessment opens at {fmtTime(f.validFrom)}.</Notice>}
      {f.status === 'expired' && <Notice tone="rose" title="Closed">The time for this assessment has ended. Talk with your instructor.</Notice>}
      {f.status === 'authorized' && (
        <Panel title="Before you start">
          <div className="space-y-3 p-4 text-sm">
            <p>During the assessment you work on your own. These are switched off until you finish:</p>
            <ul className="list-disc space-y-1 pl-5" data-testid="formal-restrictions">{f.restrictions.map((r) => <li key={r}>{r}</li>)}</ul>
            <p>Your answers are recorded as you submit them. You can submit a task again; every submission is kept.</p>
            <button className="btn btn-primary" disabled={busy} onClick={() => void start()}>Start the assessment</button>
          </div>
        </Panel>
      )}
    </div>
  )
}

/** The assessment itself: shown instead of the whole learning environment while the session is in progress. */
export function FormalSession() {
  const f = useApp((s) => s.formal)!
  const [data, setData] = useState<FormalTasksDTO | null>(null)
  const [err, setErr] = useState('')
  const [index, setIndex] = useState(0)
  const [done, setDone] = useState<Record<string, number>>({})
  useEffect(() => {
    svc().formal.tasks().then(setData).catch((e) => setErr(errorText(e)))
  }, [f.id])
  const finish = async () => {
    const open = data ? data.tasks.filter((t) => !done[t.id]).length : 0
    if (!(await askConfirm(open ? `${open} task${open === 1 ? ' has' : 's have'} no submission. Finish the assessment anyway?` : 'Finish the assessment? You cannot change your answers afterwards.'))) return
    try {
      await finishFormal()
      for (const t of data?.tasks ?? []) keep.remove(keyOf(f.id, t.id))
      toast.success('Assessment finished', { description: 'Your answers were recorded. The learning environment is open again.' })
      navigate('/')
    } catch (e) { toast.error('The assessment could not be finished', { description: errorText(e) }); ended(e) }
  }
  return (
    <div className="mx-auto max-w-[1200px] space-y-5 p-4 sm:p-6" data-testid="formal-session">
      <PageHeader
        eyebrow={`Formal assessment · ${PHASE[f.phase]}`}
        title={data?.form.title ?? 'Formal assessment'}
        summary={`Work on your own. Open until ${fmtTime(f.expiresAt)}.`}
        actions={<button className="btn btn-outline" onClick={() => void finish()}>Finish the assessment</button>}
      />
      {err && <Notice tone="rose" title="The assessment could not load">{err}</Notice>}
      {data && (
        <>
          <nav aria-label="Tasks" className="flex flex-wrap gap-2">
            {data.tasks.map((t, i) => (
              <button key={t.id} className={`btn btn-sm ${i === index ? 'btn-primary' : 'btn-outline'}`} aria-current={i === index ? 'step' : undefined} onClick={() => setIndex(i)}>
                Task {i + 1}{done[t.id] ? ' (submitted)' : ''}
              </button>
            ))}
          </nav>
          <FormalTask key={data.tasks[index].id} sessionId={f.id} task={data.tasks[index]} n={index + 1} onSubmitted={(no) => setDone((d) => ({ ...d, [data.tasks[index].id]: no }))} />
        </>
      )}
    </div>
  )
}

/** Code typed in a task is kept on this device until the session ends, so a reload or a dropped connection loses nothing. */
const keep = browserStore()
const keyOf = (sessionId: string, taskId: string) => `cforge:formal:${sessionId}:${taskId}`

function FormalTask({ sessionId, task, n, onSubmitted }: { sessionId: string; task: FormalTaskDTO; n: number; onSubmitted: (no: number) => void }) {
  const isTrace = task.kind === 'trace'
  const [text, setText] = useState(() => keep.get(keyOf(sessionId, task.id)) ?? (isTrace ? '' : task.starter))
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<FormalSubmitResult | null>(null)
  const [run, setRun] = useState<RunResult | null>(null)
  // FR-FAM-06: Run stays available (program output and the standard messages only; no visualizer). A function task
  // runs with its visible sample call, the same one the task shows.
  const sampleMain = task.tests.find((t) => t.isSample && !t.hidden)?.main
  const doRun = () => setRun(runC(assembleProgram(task.mode, text, sampleMain)))
  const change = (v: string) => { setText(v); keep.set(keyOf(sessionId, task.id), v) }
  const submit = async () => {
    const submission: Submission = isTrace ? { kind: 'trace', lines: text.replace(/\r/g, '').split('\n') } : { kind: 'code', code: text }
    setBusy(true)
    try {
      const r = await submitFormal(task.id, submission, uuid())
      setResult(r)
      onSubmitted(r.submissionNo)
    } catch (e) { toast.error('The submission was not recorded', { description: errorText(e) }); ended(e) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title={`Task ${n}: ${task.title}`}>
        <div className="space-y-3 p-4 text-sm">
          <p>{task.task}</p>
          {task.requirements.length > 0 && <ul className="list-disc space-y-1 pl-5">{task.requirements.map((r) => <li key={r}>{r}</li>)}</ul>}
          {task.constraints.length > 0 && <ul className="list-disc space-y-1 pl-5 text-ink-muted">{task.constraints.map((r) => <li key={r}>{r}</li>)}</ul>}
          {isTrace && task.program && <CodeBlock code={task.program} lines />}
          {task.sample && !isTrace && <p className="text-ink-muted">Example: {task.sample.call ? <code>{task.sample.call}</code> : null} prints <code>{task.sample.output}</code></p>}
        </div>
      </Panel>
      <Panel title={isTrace ? 'What does the program print? One line per output line.' : 'Your code'}>
        <div className="space-y-3 p-3">
          {isTrace
            ? <textarea className="h-56 w-full rounded-md border border-line bg-surface p-2 font-mono text-sm" aria-label="Predicted output" value={text} onChange={(e) => change(e.target.value)} />
            : <div className="h-72 overflow-hidden rounded-md border border-line"><Editor value={text} onChange={change} /></div>}
          <div className="flex gap-2">
            {!isTrace && <button className="btn btn-outline" disabled={busy} onClick={doRun}>Run</button>}
            <button className="btn btn-primary" disabled={busy} onClick={() => void submit()}>Submit</button>
          </div>
          {run && !isTrace && (
            <div className="space-y-1 text-sm" data-testid="formal-run">
              {[...run.compileErrors, ...(run.runtimeError ? [run.runtimeError] : [])].map((d, i) => <p key={i} className="font-mono text-xs text-error">line {d.line}: {d.msg}</p>)}
              {run.compileErrors.length === 0 && <pre className="max-h-40 overflow-auto rounded-md bg-sunken p-2 font-mono text-xs">{run.output || '(no output)'}</pre>}
            </div>
          )}
          {result && (
            <div role="status" className="space-y-2 text-sm" data-testid="formal-result">
              <p>Submission {result.submissionNo} recorded.</p>
              {result.compiled === false && <p className="text-error">The program did not compile.</p>}
              {result.diagnostics && result.diagnostics.length > 0 && (
                <ul className="space-y-1 font-mono text-xs" data-testid="formal-diagnostics">
                  {result.diagnostics.map((d, i) => <li key={i}>{d.line ? `line ${d.line}: ` : ''}{d.severity}: {d.message}</li>)}
                </ul>
              )}
              {result.tests && <p>{result.tests.filter((t) => t.passed).length} of {result.tests.length} tests passed.</p>}
            </div>
          )}
        </div>
      </Panel>
    </div>
  )
}
