import { Icon } from './icons'
import { useEffect, useState } from 'react'
import type { ActivityDTO, HintDTO, TutorQuestion, TutorSource } from '../services/api/types'
import { isServiceError } from '../services/errors'
import { hintCap } from '../adaptive'
import type { Snapshot } from '../engine/c/interpreter'
import { askTutor, getState, noteAssist, openHint, useApp } from '../state/store'
import { Link, Notice } from './primitives'
import { speak } from './Visualizer'

/** Hint levels by difficulty (Table 15): Easy 1–3, Medium 1–2, Hard practice 1. */
export function maxHintLevel(a: Pick<ActivityDTO, 'difficulty'>): 1 | 2 | 3 {
  return a.difficulty === 'easy' ? 3 : a.difficulty === 'medium' ? 2 : 1
}

const LEVEL_LABEL = ['', 'where to look', 'possible cause and effect', 'guiding question']
const QUESTIONS: { id: TutorQuestion; label: string }[] = [
  { id: 'now', label: 'What is happening now?' },
  { id: 'why', label: 'Why did this change?' },
  { id: 'revisit', label: 'Which skill should I revisit?' },
  { id: 'connect', label: 'How does this connect?' },
]

/** Text written by the server's language model is labelled; it can be wrong. */
/** Where the text comes from, shown with every hint and answer. */
function AiLabel({ source }: { source?: TutorSource }) {
  if (source === 'ai') return <p className="mt-1 text-xs text-ink-muted">AI-generated. It can be wrong: check it against your code and the memory visualizer.</p>
  // a missing source means rules (API_CONTRACT: Tutor)
  return <p className="mt-1 text-xs text-ink-muted">Rule-based: written from your code, the compiler messages and the execution steps.</p>
}

/** `verifying`: an Independent Competency Verification try: no hints, questions, narration or references (Table 15). */
export function Tutor({ a, snap, readOnly, autoHint, verifying }: { a: ActivityDTO; snap?: Snapshot; readOnly?: boolean; autoHint?: boolean; verifying?: boolean }) {
  const opened = useApp((s) => s.model?.pendingAssist[a.id]?.hintMax ?? 0)
  const cap = useApp((s) => (s.model && s.content ? hintCap(s.model, s.content, a.id) : maxHintLevel(a)))
  const limit = useApp((s) => s.model?.objectives[a.objective]?.assistanceLimit)
  const [hints, setHints] = useState<HintDTO[]>([])
  const [answer, setAnswer] = useState<{ text: string; source?: TutorSource } | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0) // seconds until the tutor may be asked again (429)
  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])
  const fail = (e: unknown) => {
    if (isServiceError(e) && e.status === 429) { setWait(Number(e.details?.retryAfterSec ?? 60)); return }
    setErr(isServiceError(e) && e.details?.timeout ? 'The tutor did not answer in time. Try again.' : e instanceof Error ? e.message : String(e))
  }
  const max = verifying ? 0 : cap
  const hard = a.difficulty === 'hard' || !!verifying
  const open = async (level: 1 | 2 | 3) => {
    if (busy) return
    setErr(''); setBusy(true)
    try {
      const h = await openHint(a.id, level, snap?.line)
      setHints((list) => [...list.filter((x) => x.level !== level), h].sort((x, y) => x.level - y.level))
    } catch (e) { fail(e) } finally { setBusy(false) }
  }
  // After a "slip" quick check the targeted Level 1 hint opens by itself.
  useEffect(() => {
    if (autoHint && max >= 1) void open(1)
  }, [autoHint]) // eslint-disable-line react-hooks/exhaustive-deps
  const ask = async (q: TutorQuestion) => {
    if (busy) return
    setErr(''); setBusy(true)
    try {
      const r = await askTutor({
        activityId: a.id,
        question: q,
        evaluationId: getState().evaluations[a.id]?.id,
        step: snap ? { line: snap.line, fn: snap.fn, narration: snap.narration, frames: snap.frames.length, liveHeapBlocks: snap.heap.filter((h) => h.alive).length } : undefined,
      })
      setAnswer({ text: r.text, source: r.source })
      speak(r.text, a.id)
    } catch (e) { fail(e) } finally { setBusy(false) }
  }
  const blocked = busy || wait > 0
  return (
    <div className="space-y-3 text-sm">
      <Notice tone="sky" title="Tutor">
        Each answer says where it comes from: “AI-generated” text comes from a language model and can be wrong; rule-based help is written from your code, the compiler messages and the execution steps. The tutor never writes corrected code or shows the expected answer. Hints, questions, read-aloud and the concept reference all make this try guided.
      </Notice>
      <div>
        <div className="label mb-1.5">Progressive guidance</div>
        {max > 0 && max < maxHintLevel(a) && limit && <p className="mb-2 text-sm text-ink-muted">Hints go up to level {max} for this activity, because {limit.reason}. Guidance fades as you show the skill.</p>}
        {max === 0 ? (
          <Notice tone="amber">{'No help on this try (a verification or check try): hints, tutor questions, narration and concept references are off, so the result shows independent skill.'} The visualizer and compiler messages stay available.</Notice>
        ) : (
          <div className="space-y-2">
            {([1, 2, 3] as const).filter((l) => l <= max).map((l) => {
              const h = hints.find((x) => x.level === l)
              return (
                <div key={l} className={`rounded-lg border ${h ? 'border-line-strong bg-surface' : 'border-line'}`}>
                  {h ? (
                    <div className="p-2.5">
                      <div className="mb-0.5 text-sm font-semibold">{h.title}</div>
                      <div>{h.text}</div>
                      <AiLabel source={h.source} />
                      <button className="btn-ghost btn-sm mt-1 px-1" onClick={() => speak(h.text, a.id)}><Icon name="volume" size={14} /> Read aloud</button>
                    </div>
                  ) : (
                    <button disabled={readOnly || blocked || (l > 1 && !hints.some((x) => x.level === l - 1) && opened < l - 1)} className="min-h-[44px] w-full p-2.5 text-left text-sm font-medium text-ink-muted disabled:opacity-40" onClick={() => open(l)}>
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
          <p className="text-sm text-ink-muted">Tutor questions are off while you work on {verifying ? 'a verification or check try' : 'a Hard activity'}. After a failed submission you will see which sub-skill to look at.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {QUESTIONS.map((q) => <button key={q.id} className="btn-outline btn-sm min-h-[44px]" disabled={blocked} onClick={() => ask(q.id)}>{q.label}</button>)}
          </div>
        )}
        {answer && !hard && <div className="mt-2 rounded-md border border-line bg-sunken p-2.5" aria-live="polite">{answer.text}<AiLabel source={answer.source} /></div>}
      </div>
      <div role="status" aria-live="polite" className="text-sm text-ink-muted">
        {busy ? 'The tutor is thinking…' : wait > 0 ? `The tutor is busy. You can ask again in ${wait} s.` : ''}
      </div>
      {err && <Notice tone="rose">{err}</Notice>}
      {!hard && <div className="text-sm text-ink-muted">Concept reference: <Link className="text-accent underline" to={`/so/${a.objective}`} onClick={() => noteAssist(a.id, 'reference')}>SO {a.objective} overview</Link></div>}
    </div>
  )
}
