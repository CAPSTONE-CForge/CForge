import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import * as Toggle from '@radix-ui/react-toggle'
import * as Popover from '@radix-ui/react-popover'
import type { Snapshot, VarView } from '../engine/c/interpreter'
import { hex } from '../engine/c/interpreter'
import { getState, noteAssist, saveSettings, useApp } from '../state/store'
import { Icon, type IconName } from './icons'
import { Tip } from './primitives'

/** Reads text aloud when voice-over is on. With `activityId`, the narration is recorded: it makes the try guided. */
export function speak(text: string, activityId?: string) {
  const s = getState().settings.voice
  if (!s.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.rate = s.rate
    window.speechSynthesis.speak(u)
    if (activityId) noteAssist(activityId, 'narration')
  } catch { /* speech not available */ }
}
export function stopSpeech() {
  try { window.speechSynthesis?.cancel() } catch { /* ignore */ }
}

/** Plain-words state for a pointer cell, so validity is never carried by colour alone. */
const PTR_WORD: Partial<Record<NonNullable<VarView['ptrState']>, string>> = { null: 'NULL', uninit: 'uninitialized', dangling: 'invalid: dangling', freed: 'invalid: freed', invalid: 'invalid address' }

function Value({ v }: { v: VarView }) {
  const bad = v.ptrState === 'dangling' || v.ptrState === 'freed' || v.ptrState === 'invalid' || (v.kind === 'ptr' && v.uninit)
  const attrs = v.kind === 'ptr' && v.ptr !== undefined && v.ptr !== 0 ? { 'data-ptr': v.ptr, 'data-pstate': v.ptrState } : {}
  const text = v.kind === 'ptr' ? (v.display === 'NULL' ? 'NULL' : v.uninit ? '?' : v.display) : v.display
  return (
    <div className="min-w-0">
      <div
        data-addr={v.addr}
        {...attrs}
        className={`code relative inline-block min-w-[4.5rem] rounded border px-2 py-1 text-[13px] ${v.uninit ? 'border-dashed border-line-strong text-ink-faint' : bad ? 'border-error bg-error-soft text-error' : 'border-line-strong bg-sunken text-ink'} ${v.changed ? 'changed' : ''}`}
      >
        {text}{v.changed && <span className="sr-only"> (changed)</span>}
      </div>
      <div className={`code mt-0.5 text-xs ${bad ? 'text-error' : 'text-ink-faint'}`}>
        {hex(v.addr)}
        {v.ptrLabel && v.ptrState === 'ok' ? ` → ${v.ptrLabel}` : v.ptrState && PTR_WORD[v.ptrState] ? ` · ${PTR_WORD[v.ptrState]}` : ''}
      </div>
    </div>
  )
}

function Cell({ v }: { v: VarView }) {
  if (v.kind === 'arr' || v.kind === 'struct') {
    return (
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="code text-[13px] font-medium">{v.name}</span>
          <span className="code text-xs text-ink-faint">{v.type}</span>
          {v.str !== undefined && <span className="code text-[13px] text-ok">"{v.str}"</span>}
        </div>
        <div className={`mt-1 flex gap-1 ${v.kind === 'arr' ? 'flex-row flex-wrap' : 'flex-col'}`}>
          {v.children!.map((c, i) =>
            c.kind === 'arr' || c.kind === 'struct' ? (
              <div key={i} className="rounded border border-line p-1"><Cell v={c} /></div>
            ) : (
              <div key={i} className="flex flex-col items-center">
                <div
                  data-addr={c.addr}
                  {...(c.kind === 'ptr' && c.ptr !== undefined && c.ptrState === 'ok' ? { 'data-ptr': c.ptr, 'data-pstate': c.ptrState } : {})}
                  className={`code min-w-[2.6rem] rounded border px-1.5 py-1 text-center text-[13px] ${c.uninit ? 'border-dashed border-line-strong text-ink-faint' : 'border-line-strong bg-sunken'} ${c.changed ? 'changed' : ''}`}
                >
                  {c.kind === 'ptr' ? (c.display === 'NULL' ? 'NULL' : c.uninit ? '?' : '•') : c.display}
                </div>
                <span className="code text-xs text-ink-faint">{c.name}</span>
              </div>
            ),
          )}
        </div>
        <div className="code text-xs text-ink-faint">{hex(v.addr)}</div>
      </div>
    )
  }
  return (
    <div className="flex items-start gap-3">
      <div className="w-28 shrink-0 text-right leading-tight">
        <div className="code truncate text-[13px] font-medium" title={v.name}>
          {v.isParam && <span className="mr-1 rounded border border-line px-1 text-xs font-normal text-ink-muted">param</span>}
          {v.name}
        </div>
        <div className="code truncate text-xs text-ink-faint" title={v.type}>{v.type}</div>
      </div>
      <Value v={v} />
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
        const tgt = el.querySelector<HTMLElement>(`[data-addr="${src.dataset.ptr}"]`)
        if (!tgt || tgt === src) return
        const a = src.getBoundingClientRect()
        const b = tgt.getBoundingClientRect()
        const x1 = a.right - base.left, y1 = a.top + a.height / 2 - base.top
        let x2 = b.left - base.left
        const y2 = b.top + b.height / 2 - base.top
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
        <marker id="cf-ah" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" style={{ fill: 'var(--accent)' }} /></marker>
        <marker id="cf-ahr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" style={{ fill: 'var(--error)' }} /></marker>
      </defs>
      {paths.map((p, i) => (
        <path key={i} d={p.d} fill="none" strokeWidth={2} strokeDasharray={p.bad ? '5 4' : undefined} markerEnd={`url(#${p.bad ? 'cf-ahr' : 'cf-ah'})`} style={{ stroke: p.bad ? 'var(--error)' : 'var(--accent)' }} />
      ))}
    </svg>
  )
}

export function MemoryView({ snap, heap = true }: { snap: Snapshot; heap?: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  return (
    <div ref={root} className="relative grid grid-cols-[repeat(auto-fit,minmax(min(100%,230px),1fr))] gap-5">
      <div>
        <h3 className="mb-2 text-sm font-medium text-ink-muted">Call stack</h3>
        <div className="space-y-2">
          {snap.globals.length > 0 && (
            <div className="rounded-md border border-line p-2.5">
              <div className="mb-1.5 text-sm font-medium text-ink-muted">Globals and static</div>
              <div className="space-y-2">{snap.globals.map((v) => <Cell key={v.addr} v={v} />)}</div>
            </div>
          )}
          {snap.frames.map((f, i) => {
            const active = i === snap.frames.length - 1
            return (
              <div key={f.id} className={`rounded-md border bg-surface p-2.5 ${active ? 'border-line-strong shadow-[-3px_0_0_var(--accent)]' : 'border-line'}`} data-testid={active ? 'active-frame' : undefined}>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <span className="code text-[13px] font-medium">{f.fn}()</span>
                  <span className="text-xs text-ink-faint">{active ? 'running' : 'waiting'}{f.retVal !== undefined ? ` · returns ${f.retVal}` : ''}</span>
                </div>
                {f.vars.length === 0 ? <div className="text-sm italic text-ink-faint">no variables yet</div> : <div className="space-y-2">{f.vars.map((v) => <Cell key={v.addr + v.name} v={v} />)}</div>}
              </div>
            )
          })}
        </div>
      </div>
      {heap && (
      <div>
        <h3 className="mb-2 text-sm font-medium text-ink-muted">Heap (malloc)</h3>
        {snap.heap.length === 0 ? (
          <div className="rounded-md border border-dashed border-line-strong p-3 text-sm text-ink-faint">No heap blocks</div>
        ) : (
          <div className="space-y-2">
            {snap.heap.map((h) => (
              <div key={h.addr} className={`rounded-md border p-2.5 ${h.alive ? 'border-line-strong bg-surface' : 'border-dashed border-line-strong text-ink-muted'}`}>
                <div className="mb-1.5 flex justify-between gap-2 text-[13px]"><span className="code font-medium">block {h.label}</span><span className="text-xs text-ink-faint">{h.size} B{h.alive ? '' : ' · freed'}</span></div>
                <div className="flex flex-wrap gap-1">
                  {h.cells.map((c, i) => (
                    <div key={i} className="flex flex-col items-center">
                      <div data-addr={c.addr} className={`code min-w-[2.4rem] rounded border px-1 py-0.5 text-center text-[13px] ${c.uninit ? 'border-dashed border-line-strong text-ink-faint' : 'border-line-strong bg-sunken'} ${c.changed ? 'changed' : ''}`}>{c.kind === 'ptr' ? '•' : c.display}</div>
                      <span className="code text-xs text-ink-faint">{c.name}</span>
                    </div>
                  ))}
                </div>
                <div className="code mt-0.5 text-xs text-ink-faint">{hex(h.addr)}{h.elemType ? ` · ${h.elemType}[]` : ''}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
      <Arrows root={root} dep={snap} />
    </div>
  )
}

function IconButton({ label, icon, onClick, disabled }: { label: string; icon: IconName; onClick: () => void; disabled?: boolean }) {
  return (
    <Tip label={label} side="bottom">
      <button className="btn btn-outline btn-sm w-8 px-0" aria-label={label} onClick={onClick} disabled={disabled}><Icon name={icon} size={16} /></button>
    </Tip>
  )
}

/** flow: let the page carry the scroll (no inner scroll area for the call stack). heap: show the heap column (default on). */
/** `activityId`: narration on an activity is recorded as assistance (laboratories pass none). */
export function Visualizer({ snaps, step, setStep, truncated, voiceAllowed = true, flow = false, heap = true, compact = false, render, activityId }: { snaps: Snapshot[]; step: number; setStep: (n: number) => void; truncated?: boolean; voiceAllowed?: boolean; flow?: boolean; heap?: boolean; compact?: boolean; render?: (p: { controls: ReactNode; slider: ReactNode; narration: ReactNode; memory: ReactNode }) => ReactNode; activityId?: string }) {
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [narrOpen, setNarrOpen] = useState(false)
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
  useEffect(() => { if (snap && voice) speak(snap.narration.join('. '), activityId) }, [snap, voice, activityId])
  useEffect(() => () => stopSpeech(), [])
  if (!snap) return <div className="text-sm text-ink-muted">Run your code to see the execution.</div>
  const isError = snap.kind === 'error'
  const playBtn = (
    <Tip label={playing ? 'Pause' : 'Play'} side="bottom">
      <button className="btn btn-outline btn-sm w-8 px-0" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (playing) setPlaying(false); else { if (step >= snaps.length - 1) setStep(0); setPlaying(true) } }}><Icon name={playing ? 'pause' : 'play'} size={16} /></button>
    </Tip>
  )
  const speedSel = (
    <select className="input !w-auto !py-0 text-sm" value={speed} onChange={(e) => setSpeed(+e.target.value)} aria-label="Playback speed">
      {[0.5, 1, 1.5, 2].map((s) => <option key={s} value={s}>{s}×</option>)}
    </select>
  )
  const voiceBtn = (
    <Tip label={voiceAllowed ? `${voice ? 'Voiceover on' : 'Voiceover off'}${activityId ? ' (narration makes this try guided)' : ''}` : 'No voiceover on Hard activities'} side="bottom">
      <Toggle.Root
        pressed={voice}
        disabled={!voiceAllowed}
        onPressedChange={(p) => { if (!p) stopSpeech(); void saveSettings({ voice: { ...voiceSetting, enabled: p } }) }}
        aria-label="Voiceover"
        className="btn btn-outline btn-sm gap-1.5 data-[state=on]:border-accent data-[state=on]:bg-accent-soft data-[state=on]:text-accent"
      >
        <Icon name={voice ? 'volume' : 'mute'} size={16} />
        <span>{voiceAllowed ? (voice ? 'Voice on' : 'Voice off') : 'No voice (Hard)'}</span>
      </Toggle.Root>
    </Tip>
  )
  const rateSel = voice && (
    <select className="input !w-auto !py-0 text-sm" value={rate} onChange={(e) => void saveSettings({ voice: { ...voiceSetting, rate: +e.target.value } })} aria-label="Voice rate">
      {[0.8, 1, 1.2, 1.5].map((r) => <option key={r} value={r}>voice {r}×</option>)}
    </select>
  )
  const stepCount = <span className="ml-auto whitespace-nowrap text-sm text-ink-muted" data-testid="step-count">Step {step + 1} of {snaps.length}</span>
  const controlsEl = compact ? (
    // narrow screens: the main buttons and the step count; speed and voice live in a "More" menu
    <div className="flex min-w-0 items-center gap-1">
      <IconButton label="Previous step" icon="prev" onClick={() => setStep(Math.max(0, step - 1))} />
      {playBtn}
      <IconButton label="Next step" icon="next" onClick={() => setStep(Math.min(snaps.length - 1, step + 1))} />
      <IconButton label="Replay" icon="replay" onClick={() => { setStep(0); setPlaying(true) }} />
      {stepCount}
      <Popover.Root>
        <Popover.Trigger asChild><button className="btn btn-outline btn-sm">More</button></Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={6} className="z-[60] w-64 space-y-3 rounded-md border border-line-strong bg-surface p-3 text-sm text-ink shadow-[var(--shadow-overlay)]">
            <div className="flex items-center justify-between gap-3"><span>Speed</span>{speedSel}</div>
            <div className="flex items-center justify-between gap-3"><span>Voiceover</span>{voiceBtn}</div>
            {rateSel && <div className="flex items-center justify-between gap-3"><span>Voice rate</span>{rateSel}</div>}
            <div className="flex items-center justify-between gap-3"><span>Jump</span><span className="flex gap-1.5"><IconButton label="First step" icon="first" onClick={() => setStep(0)} /><IconButton label="Last step" icon="last" onClick={() => setStep(snaps.length - 1)} /></span></div>
            <Popover.Arrow style={{ fill: 'var(--surface)' }} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  ) : (
    <div className="flex flex-wrap items-center gap-1.5">
      <IconButton label="First step" icon="first" onClick={() => setStep(0)} />
      <IconButton label="Previous step" icon="prev" onClick={() => setStep(Math.max(0, step - 1))} />
      {playBtn}
      <IconButton label="Next step" icon="next" onClick={() => setStep(Math.min(snaps.length - 1, step + 1))} />
      <IconButton label="Last step" icon="last" onClick={() => setStep(snaps.length - 1)} />
      <IconButton label="Replay" icon="replay" onClick={() => { setStep(0); setPlaying(true) }} />
      {speedSel}
      {voiceBtn}
      {rateSel}
      {stepCount}
    </div>
  )
  const sliderEl = (
    <input type="range" min={0} max={snaps.length - 1} value={step} onChange={(e) => setStep(+e.target.value)} aria-label="Execution step" className="w-full accent-[var(--accent)]" />
  )
  const narrText = `Line ${snap.line} · in ${snap.fn}(): ${snap.narration.length ? snap.narration.join(' ') : `Executed line ${snap.line}.`}`
  const narrEl = compact ? (
    <button type="button" aria-expanded={narrOpen} onClick={() => setNarrOpen(!narrOpen)} aria-live="polite" title="Tap to show or hide the whole line" className={`cf-notice box-border block w-full min-w-0 text-left [&>b]:inline ${narrOpen ? '' : 'overflow-hidden text-ellipsis whitespace-nowrap'}`} data-tone={isError ? 'error' : 'info'} style={{ padding: '4px 10px' }}>
      <b className="cf-notice-title">Line {snap.line}:</b> {narrText.slice(narrText.indexOf(': ') + 2)}
    </button>
  ) : (
    <div className="cf-notice" data-tone={isError ? 'error' : 'info'} aria-live="polite">
      <b className="cf-notice-title">Line {snap.line} · in {snap.fn}() · simulated narration</b>
      {snap.narration.length ? snap.narration.map((n, i) => <div key={i}>{n}</div>) : <div className="text-ink-muted">Executed line {snap.line}.</div>}
    </div>
  )
  const memoryEl = (
    <>
      {truncated && <div className="text-sm text-warn">Only the first {snaps.length} steps are recorded for display.</div>}
      <div className={flow ? '' : 'scroll-thin min-h-0 flex-1 overflow-auto pr-1'}><MemoryView snap={snap} heap={heap} /></div>
      <div>
        <div className="mb-1 text-sm font-medium text-ink-muted">Console output</div>
        <pre className={`code scroll-thin rounded-md border border-line bg-sunken p-2 text-[13px] ${flow ? 'whitespace-pre-wrap' : 'max-h-28 overflow-auto'}`}>{snap.out || <span className="text-ink-faint">(nothing printed yet)</span>}</pre>
      </div>
    </>
  )
  if (render) return <>{render({ controls: controlsEl, slider: sliderEl, narration: narrEl, memory: memoryEl })}</>
  return (
    <div className={`flex flex-col gap-3 ${flow ? '' : 'h-full min-h-0'}`}>
      {controlsEl}
      {sliderEl}
      {narrEl}
      {memoryEl}
    </div>
  )
}

export function Transcript({ snaps, step, setStep }: { snaps: Snapshot[]; step: number; setStep: (n: number) => void }) {
  return (
    <ol className="scroll-thin max-h-[60vh] space-y-0.5 overflow-auto text-sm">
      {snaps.map((s, i) => (
        <li key={i}>
          <button onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined} className={`w-full rounded px-2 py-1.5 text-left ${i === step ? 'bg-accent-soft text-ink' : 'hover:bg-sunken'}`}>
            <span className="code mr-2 text-xs text-ink-faint">L{s.line}</span>
            {s.narration.join(' ') || `Executed line ${s.line}`}
          </button>
        </li>
      ))}
    </ol>
  )
}
