import { useEffect, useState } from 'react'
import type { ActivityDTO, HintDTO, TutorQuestion } from '../services/api/types'
import type { Snapshot } from '../engine/c/interpreter'
import { getState, openHint, svc, useApp } from '../state/store'
import { Link, Notice } from './primitives'
import { speak } from './Visualizer'

/** Hint levels by difficulty: Easy 1–3, Medium 1–2, Hard none. */
export function maxHintLevel(a: Pick<ActivityDTO, 'difficulty'>): 0 | 2 | 3 {
  return a.difficulty === 'easy' ? 3 : a.difficulty === 'medium' ? 2 : 0
}

const LEVEL_LABEL = ['', 'where to look', 'possible cause and effect', 'guiding question']
const QUESTIONS: { id: TutorQuestion; label: string }[] = [
  { id: 'now', label: 'What is happening now?' },
  { id: 'why', label: 'Why did this change?' },
  { id: 'revisit', label: 'Which skill should I revisit?' },
  { id: 'connect', label: 'How does this connect?' },
]

export function Tutor({ a, snap, readOnly, autoHint }: { a: ActivityDTO; snap?: Snapshot; readOnly?: boolean; autoHint?: boolean }) {
  const mode = useApp((s) => s.mode)
  const opened = useApp((s) => s.model?.pendingAssist[a.id]?.hintMax ?? 0)
  const [hints, setHints] = useState<HintDTO[]>([])
  const [answer, setAnswer] = useState('')
  const [err, setErr] = useState('')
  const max = maxHintLevel(a)
  const hard = a.difficulty === 'hard'
  const open = async (level: 1 | 2 | 3) => {
    setErr('')
    try {
      const h = await openHint(a.id, level, snap?.line)
      setHints((list) => [...list.filter((x) => x.level !== level), h].sort((x, y) => x.level - y.level))
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
  }
  // After a "slip" quick check the targeted Level 1 hint opens by itself.
  useEffect(() => {
    if (autoHint && max >= 1) void open(1)
  }, [autoHint]) // eslint-disable-line react-hooks/exhaustive-deps
  const ask = async (q: TutorQuestion) => {
    setErr('')
    try {
      const r = await svc().tutor.ask({
        activityId: a.id,
        question: q,
        evaluationId: getState().evaluations[a.id]?.id,
        step: snap ? { line: snap.line, fn: snap.fn, narration: snap.narration, frames: snap.frames.length, liveHeapBlocks: snap.heap.filter((h) => h.alive).length } : undefined,
      })
      setAnswer(r.text)
      speak(r.text)
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
  }
  return (
    <div className="space-y-3 text-sm">
      <Notice tone="violet" title={mode === 'mock' ? 'AI tutor (simulated, rule-based)' : 'AI tutor'}>
        {mode === 'mock' ? 'Explanations come from rules applied to your code, the compiler messages and the execution steps — no AI model is connected. ' : ''}It never writes corrected code or shows the expected answer.
      </Notice>
      <div>
        <div className="label mb-1.5">Progressive guidance</div>
        {max === 0 ? (
          <Notice tone="amber">Independent application: hints are switched off for Hard activities so your result shows independent skill. The visualizer and compiler messages stay available.</Notice>
        ) : (
          <div className="space-y-2">
            {([1, 2, 3] as const).filter((l) => l <= max).map((l) => {
              const h = hints.find((x) => x.level === l)
              return (
                <div key={l} className={`rounded-lg border ${h ? 'border-violet-200 bg-violet-50/60 dark:border-violet-900 dark:bg-violet-950/40' : 'border-slate-200 dark:border-slate-700'}`}>
                  {h ? (
                    <div className="p-2.5">
                      <div className="mb-0.5 text-xs font-semibold text-violet-700 dark:text-violet-300">{h.title}</div>
                      <div>{h.text}</div>
                      <button className="btn-ghost btn-sm mt-1 px-1" onClick={() => speak(h.text)}>🔈 Read aloud</button>
                    </div>
                  ) : (
                    <button disabled={readOnly || (l > 1 && !hints.some((x) => x.level === l - 1) && opened < l - 1)} className="min-h-[44px] w-full p-2.5 text-left text-xs font-medium text-slate-600 disabled:opacity-40 dark:text-slate-300" onClick={() => open(l)}>
                      {opened >= l ? `Show level ${l} hint again` : `Open level ${l} hint (${LEVEL_LABEL[l]})`} — using hints makes this try guided
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
      <div>
        <div className="label mb-1.5">Ask the tutor</div>
        {hard ? (
          <p className="text-xs text-slate-500">Tutor questions are off while you work on a Hard activity. After a failed submission you will see which sub-skill to look at.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {QUESTIONS.map((q) => <button key={q.id} className="btn-outline btn-sm min-h-[44px]" onClick={() => ask(q.id)}>{q.label}</button>)}
          </div>
        )}
        {answer && !hard && <div className="mt-2 rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800" aria-live="polite">{answer}</div>}
      </div>
      {err && <Notice tone="rose">{err}</Notice>}
      <div className="text-xs text-slate-500">Concept reference: <Link className="text-brand-600 underline" to={`/so/${a.objective}`}>SO {a.objective} overview</Link></div>
    </div>
  )
}
