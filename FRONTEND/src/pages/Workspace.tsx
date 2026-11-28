import { useEffect, useMemo, useState } from 'react'
import type { ActivityDTO, EvaluationDTO, Submission } from '../services/api/types'
import type { RunResult } from '../engine/c/interpreter'
import { runC } from '../engine/c/interpreter'
import { assembleProgram, firstMismatch } from '../engine/grading/harness'
import { STATUS_LABEL, activityAccess, recommend, type Decision } from '../adaptive'
import { getState, markVisualizerUsed, saveDraft, submit, svc, useApp } from '../state/store'
import { askConfirm } from '../components/confirm'
import Editor from '../components/Editor'
import { CodeBlock, DiffBadge, Link, Notice, Pill, StatusBadge, Tabs, navigate } from '../components/primitives'
import { Transcript, Visualizer } from '../components/Visualizer'
import { Tutor, maxHintLevel } from '../components/Tutor'
import { MemoryBoxes, TokenBuilder } from '../components/DiagItems'

const KIND_LABEL: Record<ActivityDTO['kind'], string> = { code: 'Write code', fix: 'Debug & repair', trace: 'Trace & predict', build: 'Build a construction', memory: 'Predict memory' }
const ASSIST: Record<ActivityDTO['difficulty'], string> = {
  easy: 'Full: interactive demos, step-by-step visualization, voiceover, concept references, hints 1–3, immediate explanatory feedback.',
  medium: 'Reduced: visualizer, compiler diagnostics, hints 1–2, independent debugging.',
  hard: 'Independent: visualizer and compiler messages only — no hints, no voiceover, hidden tests.',
}

export default function Workspace({ aid }: { aid: string }) {
  const [a, setA] = useState<ActivityDTO>()
  const [loadErr, setLoadErr] = useState('')
  useEffect(() => {
    svc().content.activity(aid).then(setA, (e) => setLoadErr(e instanceof Error ? e.message : String(e)))
  }, [aid])
  if (loadErr) return <Notice tone="rose" title="Activity not available">{loadErr}</Notice>
  if (!a) return <div className="text-sm text-slate-500" role="status">Loading activity…</div>
  return <WorkspaceInner a={a} />
}

function WorkspaceInner({ a }: { a: ActivityDTO }) {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const dark = useApp((s) => s.settings.theme === 'dark')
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
  const [showProblem, setShowProblem] = useState(true)
  const o = catalog.objectives.find((x) => x.id === a.objective)!
  const rec = model.objectives[a.objective]
  const hintMax = maxHintLevel(a)
  const opened = model.pendingAssist[a.id]?.hintMax ?? 0
  const passedHere = model.passedActivities.has(a.id)
  const revealed = model.revealed.has(a.id)
  // trace and memory activities are predict-first: the visualizer would show the answer
  const isPredict = isTrace || a.kind === 'memory'
  const predictProgram = a.kind === 'memory' ? a.memory?.program ?? a.program ?? '' : a.program ?? ''
  const vizOpen = !isPredict || passedHere || revealed || !!ev?.passed
  const independentNow = opened === 0 && !model.pendingAssist[a.id]?.visualizer && !revealed
  const hard = a.difficulty === 'hard'
  const readOnly = access.readOnly
  const snap = run?.snapshots[Math.min(step, (run?.snapshots.length ?? 1) - 1)]
  const sample = a.tests.find((t) => t.isSample && !t.hidden)

  if (!access.allowed) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Notice tone="amber" title="Not available right now">{access.reason}</Notice>
        <div className="flex gap-2">
          <button className="btn-primary" onClick={() => navigate(recommend(model, content).route)}>{recommend(model, content).action}</button>
          <Link to={`/so/${a.objective}`} className="btn-outline">SO {a.objective} overview</Link>
        </div>
      </div>
    )
  }

  const doRun = () => {
    setErr('')
    setDrawer('console')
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
      const out = await submit(a.id, submission)
      setEv(out.evaluation)
      setDecisions(out.decisions)
      setRemOpened(out.remediationOpened)
      setDrawer('results')
      if (isCode) setRun(runC(assembleProgram(a.mode, code, sample?.main), { stdin: sample?.stdin }))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const reset = async () => {
    if (!(await askConfirm('Reset the editor to the starter code? Your current code will be replaced.'))) return
    setCode(a.starter)
    saveDraft(a.id, a.starter)
    setRun(undefined)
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

  return (
    <div className="flex min-h-[calc(100vh-5.5rem)] flex-col gap-3">
      {/* top skill bar — deliberately no score */}
      <div className="card flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2" data-testid="skill-bar">
        <Link to={`/so/${a.objective}`} className="text-xs text-slate-600 hover:underline dark:text-slate-400">← SO {a.objective} · {o.title}</Link>
        <h1 className="text-base font-semibold">{a.title}</h1>
        <DiffBadge d={a.difficulty} />
        <Pill tone="slate">{KIND_LABEL[a.kind]}</Pill>
        {access.context && access.context !== 'practice' && <Pill tone={access.context === 'remediation' ? 'amber' : 'violet'}>{access.context === 'remediation' ? 'Reinforcement' : access.context === 'resume' ? 'Resumed challenge' : access.context === 'integration' ? 'Integration practice' : 'Verification'}</Pill>}
        <StatusBadge st={rec.status} small />
        <span className="text-xs text-slate-600 dark:text-slate-400">Assistance: {a.difficulty === 'easy' ? 'full' : a.difficulty === 'medium' ? 'reduced' : 'none'}</span>
        <span className="text-xs text-slate-600 dark:text-slate-400" data-testid="hints-remaining">Hints left: {hintMax === 0 ? 'none (Hard)' : Math.max(0, hintMax - opened)}</span>
        <Pill tone={independentNow ? 'emerald' : 'violet'}>{independentNow ? 'This try counts as independent' : 'This try counts as guided'}</Pill>
        <button className="btn-ghost btn-sm ml-auto" onClick={() => setShowProblem(!showProblem)} aria-expanded={showProblem}>{showProblem ? 'Hide' : 'Show'} problem</button>
        <div className="flex w-full flex-wrap items-center gap-1 text-[11px]">
          <span className="text-slate-500">Sub-skills used:</span>
          {a.skillsUsed.length ? a.skillsUsed.map((s) => <Pill key={s} tone="sky">{skillLabel(s)}</Pill>) : <span className="text-slate-500">tagged per test below</span>}
        </div>
      </div>
      {readOnly && <Notice tone="amber" title={rem?.originActivityId === a.id ? "Saved challenge (read-only)" : "Read-only"}>{access.reason}</Notice>}
      {slipHere && <Notice tone="emerald" title="The quick check says it was a slip">You handled “{content.subSkills[lastRem!.subSkill]?.label}” on its own, so keep working here. {a.difficulty === 'hard' ? 'Hard activities give no hints.' : 'The tutor’s Level 1 hint (where to look) is open; this try counts as guided.'}</Notice>}
      {access.context === 'resume' && <Notice tone="violet" title="Welcome back to your original challenge">Your saved code is restored. Show that you can apply “{rem ? skillLabel(rem.subSkill) : ''}” in this context.</Notice>}

      <div className={`grid min-h-0 flex-1 grid-cols-1 gap-3 ${showProblem ? 'lg:grid-cols-[minmax(240px,0.75fr)_minmax(0,1.35fr)_minmax(0,1.45fr)]' : 'lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)]'}`}>
        {/* problem panel (collapsible) */}
        <aside className={`card scroll-thin min-h-0 overflow-auto p-4 text-sm ${showProblem ? '' : 'hidden'}`} aria-label="Problem">
          <details open>
            <summary className="label cursor-pointer">Scenario & task</summary>
            <p className="mt-1">{a.scenario}</p>
            <p className="mt-2 font-medium">{a.task}</p>
          </details>
          <div className="label mt-4">Requirements & constraints</div>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[13px]">
            {a.requirements.map((r, i) => <li key={i}>{r}</li>)}
            {a.constraints.map((r, i) => <li key={'k' + i}>{r}</li>)}
            {a.checks.map((c) => <li key={c.id}>{c.description}</li>)}
          </ul>
          {a.sample && (
            <>
              <div className="label mt-4">Sample {a.mode === 'function' ? 'test' : 'output'}</div>
              {a.sample.call && <CodeBlock code={a.sample.call} className="mt-1 text-[11.5px]" />}
              {a.sample.input && <div className="mt-1 text-[11px] text-slate-500">input: <span className="code">{a.sample.input}</span></div>}
              <div className="mt-1 text-[11px] text-slate-500">prints:</div>
              <pre className="code rounded bg-slate-900 p-2 text-xs text-slate-100">{a.sample.output}</pre>
            </>
          )}
          {isCode && <div className="mt-1 text-[11px] text-slate-500">{a.tests.length} test case{a.tests.length === 1 ? '' : 's'}{a.tests.some((t) => t.hidden) ? `, ${a.tests.filter((t) => t.hidden).length} hidden` : ''}.</div>}
          <div className="label mt-4">Target competencies</div>
          <ul className="mt-1 space-y-1 text-[13px]">{a.competencies.map((c) => <li key={c}>• {c}</li>)}</ul>
          <div className="label mt-4">Prerequisite skills</div>
          <div className="mt-1 flex flex-wrap gap-1">{o.prereqs.length ? o.prereqs.map((p) => <Link key={p} to={`/so/${p}`}><Pill tone="sky">SO {p} · {STATUS_LABEL[model.objectives[p].status]}</Pill></Link>) : <span className="text-xs text-slate-500">None — starting skill</span>}</div>
          <div className="label mt-4">Assistance at this level</div>
          <p className="mt-1 text-[12.5px] text-slate-600 dark:text-slate-300">{ASSIST[a.difficulty]}</p>
          <div className="label mt-4">Evaluation criteria</div>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-[12.5px]">{a.evaluationCriteria.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </aside>

        {/* editor + drawer */}
        <section className="card flex min-h-[460px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-2 dark:border-slate-800">
            <span className="code text-xs text-slate-500">{isTrace ? 'program.c (read-only — predict its output)' : a.kind === 'build' ? 'build the construction' : a.kind === 'memory' ? 'program.c (read-only — predict memory)' : a.mode === 'program' ? 'program.c' : 'solution.c — tests supply main()'}</span>
            <div className="ml-auto flex gap-1.5">
              {isCode && !readOnly && <button className="btn-ghost btn-sm min-h-[40px]" onClick={reset}>Reset</button>}
              {(isCode || (isPredict && vizOpen)) && <button className="btn-outline btn-sm min-h-[40px]" onClick={doRun}>▶ Run &amp; Visualize</button>}
              {(isCode || isTrace) && <button className="btn-primary btn-sm min-h-[40px]" onClick={doSubmit} disabled={busy || readOnly || (isTrace && !prediction.trim())} data-testid="check-skill">{busy ? 'Checking…' : isTrace ? 'Check my prediction' : 'Check My Skill'}</button>}
            </div>
          </div>
          <div className="min-h-[260px] flex-1">
            {a.kind === 'build' ? (
              <div className="scroll-thin h-full overflow-auto p-4">{a.starter && <CodeBlock code={a.starter} lines className="mb-3" />}<p className="mb-3 text-sm">{a.build?.prompt}</p><TokenBuilder tokens={a.build?.tokens ?? []} disabled={busy || readOnly} label="Check My Skill" onSubmit={(tokens) => void send({ kind: 'build', tokens })} /></div>
            ) : a.kind === 'memory' ? (
              <div className="scroll-thin h-full overflow-auto p-4"><p className="mb-3 text-sm">{a.memory?.prompt}</p><MemoryBoxes code={a.memory?.program} cells={a.memory?.cells ?? []} disabled={busy || readOnly} label="Check My Skill" onSubmit={(cells) => void send({ kind: 'memory', cells })} /></div>
            ) : (
              <Editor value={isTrace ? a.program ?? '' : code} onChange={isTrace || readOnly ? undefined : (v) => { setCode(v); saveDraft(a.id, v) }} readOnly={isTrace || readOnly} dark={dark} hlLine={snap?.line} errLine={diagnostics.find((d) => d.location === 'student' && d.severity !== 'warning')?.line} />
            )}
          </div>
          {isTrace && (
            <div className="border-t border-slate-100 p-3 dark:border-slate-800">
              <label className="label" htmlFor="pred">Your predicted output (one line per printed line)</label>
              <textarea id="pred" value={prediction} onChange={(e) => setPrediction(e.target.value)} rows={4} className="input code mt-1" spellCheck={false} placeholder="Type what the program prints…" disabled={readOnly} />
              {ev?.trace && (
                <ol className="mt-2 space-y-0.5 text-xs" aria-label="Your prediction, line by line" data-testid="trace-marks">
                  {ev.trace.lines.map((l) => <li key={l.index} className={l.status === 'correct' ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>{l.status === 'correct' ? '✓' : '✗'} line {l.index + 1}: {l.status === 'correct' ? 'correct' : l.status === 'extra' ? 'the program prints fewer lines' : 'not what the program prints'}</li>)}
                  {ev.trace.missingLines > 0 && <li className="text-rose-700 dark:text-rose-400">✗ {ev.trace.missingLines} more line(s) are printed</li>}
                </ol>
              )}
              {!vizOpen && <p className="mt-1 text-[11px] text-slate-500">The visualizer unlocks after a correct prediction or after two wrong tries, so the prediction is your own. The expected output is never shown.</p>}
            </div>
          )}
          {/* bottom drawer */}
          <div className="h-56 shrink-0 border-t border-slate-100 dark:border-slate-800">
            <Tabs className="px-2" value={drawer} onChange={setDrawer} tabs={[{ id: 'results', label: 'Skill feedback' }, { id: 'diagnostics', label: `Compiler diagnostics${diagnostics.length ? ` (${diagnostics.length})` : ''}` }, { id: 'console', label: 'Console' }]} />
            <div className="scroll-thin h-[calc(100%-2.25rem)] overflow-auto p-3 text-[12.5px]">
              {err && <Notice tone="rose">{err}</Notice>}
              {drawer === 'results' && (ev ? <Feedback a={a} ev={ev} decisions={decisions} remOpened={remOpened} skillLabel={skillLabel} /> : <div className="text-slate-500">{isTrace ? 'Predict the output, then press “Check my prediction”.' : 'Press “Check My Skill” to run every test. Results are grouped by sub-skill — there is no score.'}</div>)}
              {drawer === 'diagnostics' && (
                <div className="space-y-2">
                  {(run?.compileErrors ?? []).map((d, i) => <div key={'r' + i} className="code rounded bg-rose-50 p-2 text-rose-900 dark:bg-rose-950 dark:text-rose-100">error (line {d.line}): {d.msg}</div>)}
                  {diagnostics.map((d, i) => <div key={i} className={`code rounded p-2 ${d.severity === 'warning' ? 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-100' : 'bg-rose-50 text-rose-900 dark:bg-rose-950 dark:text-rose-100'}`}>{d.severity} ({where(d)}): {d.message}</div>)}
                  {!diagnostics.length && !run?.compileErrors.length && <div className="text-slate-500">No compiler or runtime messages.</div>}
                </div>
              )}
              {drawer === 'console' && sample?.stdin !== undefined && isCode && (
                <label className="mb-2 block"><span className="label">Standard input for Run</span>
                  <textarea value={stdinText} onChange={(e) => setStdinText(e.target.value)} rows={2} className="input code mt-1" spellCheck={false} />
                </label>
              )}
              {drawer === 'console' && predicting && (
                <div className="space-y-2" data-testid="predict-first">
                  <label className="label" htmlFor="runpred">Before you run: what will {a.mode === 'function' ? 'the sample test' : 'the program'} print?</label>
                  <textarea id="runpred" value={runPrediction} onChange={(e) => setRunPrediction(e.target.value)} rows={3} className="input code" spellCheck={false} placeholder="Type the output you expect…" />
                  <button className="btn-primary btn-sm min-h-[40px]" disabled={!runPrediction.trim()} onClick={() => runCode(runPrediction)}>Run and compare</button>
                </div>
              )}
              {drawer === 'console' && !predicting && (run ? (
                <div className="space-y-2">
                  {predictedFor !== null && !run.compileErrors.length && (() => {
                    const diff = firstMismatch(predictedFor, run.output)
                    return <Notice tone={diff ? 'amber' : 'emerald'}>{diff ? `Your prediction differs from what your code prints at line ${diff.line}. Step through the visualizer to see why.` : 'Your prediction matches what your code prints.'}</Notice>
                  })()}
                  {run.compileErrors.map((d, i) => <div key={i} className="code rounded bg-rose-50 p-2 text-rose-900 dark:bg-rose-950 dark:text-rose-100">error (line {d.line}): {d.msg}</div>)}
                  {run.runtimeError && <div className="code rounded bg-rose-50 p-2 text-rose-900 dark:bg-rose-950 dark:text-rose-100">runtime error (line {run.runtimeError.line}): {run.runtimeError.msg}</div>}
                  {run.warnings.map((d, i) => <div key={i} className="code rounded bg-amber-50 p-2 text-amber-900 dark:bg-amber-950 dark:text-amber-100">warning (line {d.line}): {d.msg}</div>)}
                  {!run.compileErrors.length && <pre className="code rounded bg-slate-900 p-2 text-slate-100">{run.output || '(no output)'}{run.runtimeError ? '\n[program stopped]' : run.ok ? `\n[exited with ${run.exitCode ?? 0}]` : ''}</pre>}
                  {isCode && a.mode === 'function' && sample && <div className="text-[11px] text-slate-500">Ran with the sample test’s main().</div>}
                </div>
              ) : <div className="text-slate-500">Press Run &amp; Visualize to execute in CForge’s C interpreter.</div>)}
            </div>
          </div>
        </section>

        {/* visualizer (main focus) */}
        <section className="card flex min-h-[460px] flex-col overflow-hidden">
          <Tabs className="px-2" value={rightTab} onChange={setRightTab} tabs={[{ id: 'viz', label: 'Memory visualizer' }, { id: 'tutor', label: 'AI tutor' }, { id: 'transcript', label: 'Transcript' }]} />
          <div className="min-h-0 flex-1 overflow-hidden p-3">
            {rightTab === 'viz' && (
              isPredict && !vizOpen ? (
                <div className="space-y-3">
                  <Notice tone="slate">{a.kind === 'memory' ? 'Predict the memory boxes first' : 'Predict the output first'}. The step-by-step visualizer unlocks after a correct prediction or after two wrong tries.</Notice>
                  {!readOnly && <button className="btn-outline btn-sm" onClick={openVisualizerEarly}>Open the visualizer now (this try becomes guided)</button>}
                </div>
              ) : run && run.snapshots.length ? <Visualizer snaps={run.snapshots} step={step} setStep={setStep} truncated={run.truncated} voiceAllowed={!hard} />
                : run && run.compileErrors.length ? <Notice tone="rose" title="Did not compile">Fix the compile error to visualize execution. The diagnostics tab explains where.</Notice>
                : <Notice tone="slate">Press <b>Run &amp; Visualize</b> to step through your program: call stack and frames, parameters vs. arguments, returned values, simulated addresses, pointer arrows, arrays, structs, heap blocks and console output. Execution is real, by CForge’s built-in C interpreter for a teaching subset of C.</Notice>
            )}
            {rightTab === 'tutor' && <div className="scroll-thin h-full overflow-auto pr-1"><Tutor a={a} snap={snap} readOnly={readOnly} autoHint={slipHere} /></div>}
            {rightTab === 'transcript' && (run ? <Transcript snaps={run.snapshots} step={step} setStep={(n) => { setStep(n); setRightTab('viz') }} /> : <div className="text-sm text-slate-500">Run the program to generate a transcript.</div>)}
          </div>
        </section>
      </div>
    </div>
  )
}

function Feedback({ a, ev, decisions, remOpened, skillLabel }: { a: ActivityDTO; ev: EvaluationDTO; decisions: Decision[]; remOpened: boolean; skillLabel: (s: string) => string }) {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const last = model.attempts.filter((x) => x.activityId === a.id).at(-1)
  const rec = recommend(model, content)
  return (
    <div className="space-y-3" data-testid="feedback">
      <div className="flex flex-wrap items-center gap-2">
        {ev.passed ? <Pill tone="emerald">{last?.independent ? '✅ Skill shown independently' : '✅ Passed with guidance — counts as guided'}</Pill> : <Pill tone="rose">❌ Not yet</Pill>}
        {ev.submissionNo > 1 && <span className="text-xs text-slate-500">Submission {ev.submissionNo} on this activity (recorded for attempts-to-correctness).</span>}
      </div>
      {!ev.passed && (
        <Notice tone={ev.diagnosis.status === 'identified' ? 'amber' : 'slate'} title={ev.diagnosis.status === 'identified' ? `Weak sub-skill: ${skillLabel(ev.diagnosis.subSkill!)}` : 'No specific sub-skill identified'}>
          <span data-testid="diagnosis-reason">{ev.diagnosis.reason}</span>
        </Notice>
      )}
      {ev.bySubSkill.length > 0 && (
        <div>
          <div className="label mb-1">By sub-skill</div>
          <div className="flex flex-wrap gap-1.5" data-testid="by-subskill">
            {ev.bySubSkill.map((x) => <Pill key={x.subSkill} tone={x.failed ? 'rose' : 'emerald'}>{skillLabel(x.subSkill)} {x.failed ? '✗' : '✓'}</Pill>)}
          </div>
        </div>
      )}
      {(a.kind === 'code' || a.kind === 'fix') && ev.tests.length > 0 && (
        <ul className="space-y-1.5">
          {ev.tests.map((t) => (
            <li key={t.testId} className={`rounded-lg border p-2 ${t.passed ? 'border-emerald-200 dark:border-emerald-900' : 'border-rose-200 dark:border-rose-900'}`}>
              <div className="flex flex-wrap items-center gap-2 font-medium">{t.passed ? '✓' : '✗'} {t.name}{t.isSample && <Pill tone="sky">sample</Pill>}{t.hidden && <Pill tone="slate">hidden</Pill>}<span className="text-[11px] font-normal text-slate-500">checks: {t.skills.map(skillLabel).join(', ') || '—'}</span></div>
              {!t.passed && t.isSample && t.expectedOutput !== undefined && (
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <div><div className="text-[10px] text-slate-500">sample output</div><pre className="code rounded bg-slate-900 p-1.5 text-[11px] text-slate-100">{t.expectedOutput}</pre></div>
                  <div><div className="text-[10px] text-slate-500">your output</div><pre className="code rounded bg-slate-900 p-1.5 text-[11px] text-slate-100">{t.actualOutput || '(nothing)'}{t.error ? `\n[${t.error}]` : ''}</pre></div>
                </div>
              )}
              {!t.passed && !t.isSample && t.firstMismatch && <div className="code mt-1 text-[11px]">First difference at output line {t.firstMismatch.line}: expected <b>{t.firstMismatch.expected}</b>, yours <b>{t.firstMismatch.actual}</b></div>}
              {!t.passed && !t.isSample && !t.hidden && t.error && <div className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">{t.error}</div>}
              {!t.passed && t.hidden && <div className="mt-1 text-[11px] text-slate-500">Hidden test — only the result and the sub-skill it checks are shown.</div>}
            </li>
          ))}
        </ul>
      )}
      {ev.checks.length > 0 && <ul className="space-y-1">{ev.checks.map((c) => <li key={c.id}>{c.passed ? '✓' : '✗'} {c.description}</li>)}</ul>}
      {ev.cells && <ul className="flex flex-wrap gap-2">{ev.cells.map((c) => <li key={c.name}><Pill tone={c.correct ? 'emerald' : 'rose'}>{c.name} {c.correct ? '✓' : '✗'}</Pill></li>)}</ul>}
      {decisions.filter((d) => d.kind !== 'status_change').map((d, i) => <Notice key={i} tone="violet" title={i === 0 ? 'Adaptive engine (provisional rules)' : undefined}>{d.reason}</Notice>)}
      {remOpened ? (
        <div className="flex flex-wrap gap-2"><button className="btn-primary" onClick={() => navigate('/check')} data-testid="start-quick-check">Start the quick check</button></div>
      ) : (
        rec.activityId !== a.id && <div className="flex flex-wrap items-center gap-2"><button className={ev.passed ? 'btn-primary' : 'btn-outline'} onClick={() => navigate(rec.route)}>{rec.action} →</button><span className="text-xs text-slate-500">Why: {rec.reason}</span></div>
      )}
    </div>
  )
}
