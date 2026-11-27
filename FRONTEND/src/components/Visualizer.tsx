import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Snapshot, VarView } from '../engine/c/interpreter'
import { hex } from '../engine/c/interpreter'
import { getState, saveSettings, useApp } from '../state/store'

export function speak(text: string) {
  const s = getState().settings.voice
  if (!s.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.rate = s.rate
    window.speechSynthesis.speak(u)
  } catch { /* speech not available */ }
}
export function stopSpeech() {
  try { window.speechSynthesis?.cancel() } catch { /* ignore */ }
}

function Cell({ v, depth = 0 }: { v: VarView; depth?: number }) {
  const changed = v.changed ? 'changed' : ''
  if (v.kind === 'arr' || v.kind === 'struct') {
    return (
      <div className="min-w-0">
        <div className="flex items-baseline gap-2 text-[11px]">
          <span className="code font-semibold">{v.name}</span>
          <span className="text-slate-400">{v.type}</span>
          {v.str !== undefined && <span className="code text-emerald-700 dark:text-emerald-400">"{v.str}"</span>}
        </div>
        <div className={`mt-1 flex ${v.kind === 'arr' ? 'flex-row flex-wrap' : 'flex-col'} gap-1`}>
          {v.children!.map((c, i) =>
            c.kind === 'arr' || c.kind === 'struct' ? (
              <div key={i} className="rounded border border-slate-200 p-1 dark:border-slate-700"><Cell v={c} depth={depth + 1} /></div>
            ) : (
              <div key={i} className="flex flex-col items-center">
                <div data-addr={c.addr} {...(c.kind === 'ptr' && c.ptr !== undefined && c.ptrState === 'ok' ? { 'data-ptr': c.ptr, 'data-pstate': c.ptrState } : {})} className={`code min-w-[2.6rem] rounded border px-1.5 py-1 text-center text-[12px] ${c.uninit ? 'border-dashed border-slate-300 text-slate-400 dark:border-slate-600' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-950'} ${c.changed ? 'changed' : ''}`}>
                  {c.kind === 'ptr' ? (c.display === 'NULL' ? 'NULL' : c.uninit ? '?' : '•') : c.display}
                </div>
                <span className="code text-[9px] text-slate-400">{c.name}</span>
              </div>
            ),
          )}
        </div>
        <div className="code text-[9px] text-slate-400">{hex(v.addr)}</div>
      </div>
    )
  }
  const ptrAttrs = v.kind === 'ptr' && v.ptr !== undefined && v.ptr !== 0 ? { 'data-ptr': v.ptr, 'data-pstate': v.ptrState } : {}
  const bad = v.ptrState === 'dangling' || v.ptrState === 'freed' || v.ptrState === 'invalid' || (v.kind === 'ptr' && v.uninit)
  return (
    <div className="flex items-center gap-2">
      <div className="w-24 shrink-0 text-right leading-tight">
        <div className="code truncate text-[12px] font-semibold" title={v.name}>{v.isParam && <span className="mr-1 rounded bg-violet-100 px-1 text-[9px] font-bold text-violet-700 dark:bg-violet-900 dark:text-violet-200">param</span>}{v.name}</div>
        <div className="truncate text-[10px] text-slate-400" title={v.type}>{v.type}</div>
      </div>
      <div className="flex flex-col">
        <div data-addr={v.addr} {...ptrAttrs} className={`code relative min-w-[4.5rem] rounded-md border px-2 py-1 text-[12.5px] ${v.uninit ? 'border-dashed border-slate-300 text-slate-400 dark:border-slate-600' : bad ? 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-950'} ${changed}`}>
          {v.kind === 'ptr' ? (v.display === 'NULL' ? <span className="text-slate-500">NULL ⏚</span> : v.uninit ? <span className="text-rose-500">? garbage</span> : <span>{v.display}</span>) : v.display}
        </div>
        <div className="code text-[9px] text-slate-400">{hex(v.addr)}{v.ptrLabel && v.ptrState === 'ok' ? ` → ${v.ptrLabel}` : v.ptrState === 'dangling' ? ' → dead frame' : v.ptrState === 'freed' ? ' → freed block' : ''}</div>
      </div>
    </div>
  )
}

function Arrows({ root, dep }: { root: React.RefObject<HTMLDivElement | null>; dep: unknown }) {
  const [paths, setPaths] = useState<{ d: string; bad: boolean }[]>([])
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const calc = () => {
      const base = el.getBoundingClientRect()
      const out: { d: string; bad: boolean }[] = []
      el.querySelectorAll<HTMLElement>('[data-ptr]').forEach((src) => {
        const ptr = src.dataset.ptr!
        const tgt = el.querySelector<HTMLElement>(`[data-addr="${ptr}"]`)
        if (!tgt || tgt === src) return
        const a = src.getBoundingClientRect()
        const b = tgt.getBoundingClientRect()
        const x1 = a.right - base.left, y1 = a.top + a.height / 2 - base.top
        let x2 = b.left - base.left, y2 = b.top + b.height / 2 - base.top
        let d: string
        if (x2 > x1 + 12) d = `M${x1},${y1} C${x1 + 40},${y1} ${x2 - 40},${y2} ${x2},${y2}`
        else {
          x2 = b.right - base.left
          const bend = Math.max(x1, x2) + 36
          d = `M${x1},${y1} C${bend},${y1} ${bend},${y2} ${x2 + 2},${y2}`
        }
        out.push({ d, bad: src.dataset.pstate !== 'ok' })
      })
      setPaths(out)
      setSize({ w: el.scrollWidth, h: el.scrollHeight })
    }
    calc()
    const ro = new ResizeObserver(calc)
    ro.observe(el)
    return () => ro.disconnect()
  }, [root, dep])
  return (
    <svg className="pointer-events-none absolute left-0 top-0" width={size.w} height={size.h} aria-hidden>
      <defs>
        <marker id="cf-ah" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" className="fill-brand-600 dark:fill-brand-400" /></marker>
        <marker id="cf-ahr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#e11d48" /></marker>
      </defs>
      {paths.map((p, i) => (
        <path key={i} d={p.d} fill="none" strokeWidth={2} className={p.bad ? '' : 'stroke-brand-600 dark:stroke-brand-400'} stroke={p.bad ? '#e11d48' : undefined} strokeDasharray={p.bad ? '5 4' : undefined} markerEnd={`url(#${p.bad ? 'cf-ahr' : 'cf-ah'})`} />
      ))}
    </svg>
  )
}

export function MemoryView({ snap }: { snap: Snapshot }) {
  const root = useRef<HTMLDivElement>(null)
  return (
    <div ref={root} className="relative grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div>
        <div className="label mb-2">Stack (call frames)</div>
        <div className="space-y-2">
          {snap.globals.length > 0 && (
            <div className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
              <div className="mb-1 text-[11px] font-semibold text-slate-500">Globals / static</div>
              <div className="space-y-1.5">{snap.globals.map((v) => <Cell key={v.addr} v={v} />)}</div>
            </div>
          )}
          {snap.frames.map((f, i) => {
            const active = i === snap.frames.length - 1
            return (
              <div key={f.id} className={`rounded-lg border p-2 ${active ? 'border-brand-400 bg-brand-50/60 shadow-sm dark:border-brand-500 dark:bg-brand-950/40' : 'border-slate-200 opacity-80 dark:border-slate-700'}`}>
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="code font-bold">{f.fn}()</span>
                  <span className="text-slate-400">{active ? 'running' : 'waiting'}{f.retVal !== undefined ? ` · returns ${f.retVal}` : ''}</span>
                </div>
                {f.vars.length === 0 ? <div className="text-[11px] italic text-slate-400">no variables yet</div> : <div className="space-y-1.5">{f.vars.map((v) => <Cell key={v.addr + v.name} v={v} />)}</div>}
              </div>
            )
          })}
        </div>
      </div>
      <div>
        <div className="label mb-2">Heap (malloc)</div>
        {snap.heap.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 p-3 text-[11px] text-slate-400 dark:border-slate-700">No heap blocks</div>
        ) : (
          <div className="space-y-2">
            {snap.heap.map((h) => (
              <div key={h.addr} className={`rounded-lg border p-2 ${h.alive ? 'border-violet-300 dark:border-violet-700' : 'border-dashed border-rose-300 opacity-60 dark:border-rose-800'}`}>
                <div className="mb-1 flex justify-between text-[11px]"><span className="code font-semibold">block {h.label}</span><span className="text-slate-400">{h.size} B {h.alive ? '' : '· freed'}</span></div>
                <div className="flex flex-wrap gap-1">
                  {h.cells.map((c, i) => (
                    <div key={i} className="flex flex-col items-center">
                      <div data-addr={c.addr} className={`code min-w-[2.4rem] rounded border px-1 py-0.5 text-center text-[11px] ${c.uninit ? 'border-dashed border-slate-300 text-slate-400' : 'border-violet-300 bg-white dark:border-violet-700 dark:bg-slate-950'} ${c.changed ? 'changed' : ''}`}>{c.kind === 'ptr' ? '•' : c.display}</div>
                      <span className="code text-[9px] text-slate-400">{c.name}</span>
                    </div>
                  ))}
                </div>
                <div className="code mt-0.5 text-[9px] text-slate-400">{hex(h.addr)}{h.elemType ? ` · ${h.elemType}[]` : ''}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      <Arrows root={root} dep={snap} />
    </div>
  )
}

export function Visualizer({ snaps, step, setStep, truncated, voiceAllowed = true }: { snaps: Snapshot[]; step: number; setStep: (n: number) => void; truncated?: boolean; voiceAllowed?: boolean }) {
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const voiceSetting = useApp((s) => s.settings.voice)
  const voice = voiceAllowed && voiceSetting.enabled
  const rate = voiceSetting.rate
  const snap = snaps[Math.min(step, snaps.length - 1)]
  useEffect(() => {
    if (!playing) return
    if (step >= snaps.length - 1) { setPlaying(false); return }
    const t = setTimeout(() => setStep(step + 1), (voice ? 2600 : 1100) / speed)
    return () => clearTimeout(t)
  }, [playing, step, snaps.length, speed, voice, setStep])
  useEffect(() => { if (snap && voice) speak(snap.narration.join('. ')) }, [snap, voice])
  useEffect(() => () => stopSpeech(), [])
  if (!snap) return <div className="text-sm text-slate-500">Run your code to see the execution.</div>
  const btn = 'btn-outline btn-sm px-2'
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <button className={btn} onClick={() => setStep(0)} aria-label="First step" title="First">⏮</button>
        <button className={btn} onClick={() => setStep(Math.max(0, step - 1))} aria-label="Previous step" title="Previous">◀</button>
        {playing ? <button className={btn} onClick={() => setPlaying(false)} aria-label="Pause">⏸ Pause</button> : <button className={btn} onClick={() => { if (step >= snaps.length - 1) setStep(0); setPlaying(true) }} aria-label="Play">▶ Play</button>}
        <button className={btn} onClick={() => setStep(Math.min(snaps.length - 1, step + 1))} aria-label="Next step" title="Next">▶</button>
        <button className={btn} onClick={() => setStep(snaps.length - 1)} aria-label="Last step" title="Last">⏭</button>
        <button className={btn} onClick={() => { setStep(0); setPlaying(true) }} aria-label="Replay" title="Replay">↺</button>
        <select className="input w-auto py-1 text-xs" value={speed} onChange={(e) => setSpeed(+e.target.value)} aria-label="Playback speed">
          {[0.5, 1, 1.5, 2].map((s) => <option key={s} value={s}>{s}×</option>)}
        </select>
        <button className={`${btn} ${voice ? 'border-brand-500 text-brand-700 dark:text-brand-300' : ''}`} onClick={() => { if (voice) stopSpeech(); void saveSettings({ voice: { ...voiceSetting, enabled: !voiceSetting.enabled } }) }} disabled={!voiceAllowed} aria-pressed={voice} aria-label="Voiceover" title={voiceAllowed ? 'Voiceover (browser text-to-speech)' : 'Voiceover is off for Hard activities'}>{voice ? '🔊 Voice on' : voiceAllowed ? '🔈 Voice off' : '🔇 No voice (Hard)'}</button>
        {voice && <select className="input w-auto py-1 text-xs" value={rate} onChange={(e) => void saveSettings({ voice: { ...voiceSetting, rate: +e.target.value } })} aria-label="Voice rate">{[0.8, 1, 1.2, 1.5].map((r) => <option key={r} value={r}>voice {r}×</option>)}</select>}
        <span className="ml-auto text-xs text-slate-500">Step {step + 1} / {snaps.length}</span>
      </div>
      <input type="range" min={0} max={snaps.length - 1} value={step} onChange={(e) => setStep(+e.target.value)} aria-label="Execution step" className="w-full accent-brand-600" />
      <div className={`rounded-lg border px-3 py-2 text-sm ${snap.kind === 'error' ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100' : 'border-brand-200 bg-brand-50 text-brand-900 dark:border-brand-900 dark:bg-brand-950/50 dark:text-brand-100'}`} aria-live="polite">
        <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide opacity-70">Line {snap.line} · in {snap.fn}() · simulated AI narration</div>
        {snap.narration.length ? snap.narration.map((n, i) => <div key={i}>{n}</div>) : <div className="opacity-70">Executed line {snap.line}.</div>}
      </div>
      {truncated && <div className="text-[11px] text-amber-600">Only the first {snaps.length} steps are recorded for display.</div>}
      <div className="scroll-thin min-h-0 flex-1 overflow-auto pr-1"><MemoryView snap={snap} /></div>
      <div>
        <div className="label mb-1">Console output</div>
        <pre className="code scroll-thin max-h-28 overflow-auto rounded-lg bg-slate-900 p-2 text-[12px] text-slate-100">{snap.out || <span className="text-slate-500">(nothing printed yet)</span>}</pre>
      </div>
    </div>
  )
}

export function Transcript({ snaps, step, setStep }: { snaps: Snapshot[]; step: number; setStep: (n: number) => void }) {
  return (
    <ol className="scroll-thin max-h-[60vh] space-y-1 overflow-auto text-[12.5px]">
      {snaps.map((s, i) => (
        <li key={i}>
          <button onClick={() => setStep(i)} className={`w-full rounded px-2 py-1 text-left ${i === step ? 'bg-brand-50 dark:bg-brand-950' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
            <span className="code mr-2 text-[10px] text-slate-400">L{s.line}</span>
            {s.narration.join(' ') || `Executed line ${s.line}`}
          </button>
        </li>
      ))}
    </ol>
  )
}
