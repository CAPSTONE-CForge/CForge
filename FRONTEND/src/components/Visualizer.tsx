import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import * as Toggle from '@radix-ui/react-toggle'
import * as Popover from '@radix-ui/react-popover'
import type { Snapshot, VarView } from '../engine/c/interpreter'
import { shortStepSpeech, stepSpeech, type StepExplanation } from '../engine/c/explain'
import { hex } from '../engine/c/interpreter'
import { saveSettings, useApp } from '../state/store'
import { Icon, type IconName } from './icons'
import { Tip } from './primitives'
import { pauseSpeech, resumeSpeech, speak, stopSpeech, speechProgress } from './speech'
import { notePlayback, noteRun, noteStep } from '../state/visitStats'

/** Stop a stalled narration; only a completed narration can advance the step. */
const SPEECH_STALL_LIMIT_MS = 60_000
const SPEECH_CHECK_INTERVAL_MS = 1000
/** Without voice-over, a step stays long enough to read its explanation (about 25 characters a second). */
const readingMs = (text: string) => Math.max(1100, 1200 + text.length * 40)

const FACETS: [keyof StepExplanation, string][] = [['what', 'What it does'], ['why', 'Why it is used'], ['how', 'How it works'], ['effect', 'Effect on the program']]

/** Plain-words state for a pointer cell, so validity is never carried by colour alone. */
const PTR_WORD: Partial<Record<NonNullable<VarView['ptrState']>, string>> = { null: 'NULL', uninit: 'uninitialized', dangling: 'invalid: dangling', freed: 'invalid: freed', invalid: 'invalid address' }

/** Marks a pointer that holds an address, so <Arrows> draws it to the box at that address. `data-pointee` picks the
 *  right box when several share the address (a struct and its first member, an array and its first element). */
function ptrAttrs(v: VarView) {
  if (v.kind !== 'ptr' || v.ptr === undefined || v.ptr === 0 || v.uninit) return {}
  return { 'data-ptr': v.ptr, 'data-pstate': v.ptrState ?? 'ok', 'data-pointee': v.type.replace(/\s*\*\s*$/, '').trim() }
}

/** The step on screen, and each address's value in the step before it (for the "was …" tag of a changed value). */
const StepCtx = createContext<{ step: number; prev?: Map<number, string> }>({ step: 0 })

function valuesOf(snap: Snapshot) {
  const m = new Map<number, string>()
  const add = (vs: VarView[]) => { for (const v of vs) { if (v.children) add(v.children); else m.set(v.addr, v.display) } }
  for (const f of snap.frames) add(f.vars)
  add(snap.globals)
  for (const h of snap.heap) add(h.cells)
  return m
}

/** One memory box. When its value changes, the old value is struck through and slides out while the new one rises in,
 *  and the box pulses. Pointer cells show their recorded address values too. */
function Box({ v, text, className, attrs = {} }: { v: VarView; text: string; className: string; attrs?: Record<string, unknown> }) {
  const { step, prev } = useContext(StepCtx)
  const old = v.changed && text === v.display ? prev?.get(v.addr) : undefined
  const was = old !== undefined && old !== v.display && old !== '?' ? old : undefined
  return (
    // remounted on a change, so the pulse runs again even when the same box changes on consecutive steps
    <div key={v.changed ? `c${step}` : 'same'} data-addr={v.addr} data-type={v.type} {...attrs} {...ptrAttrs(v)} className={`${className} relative overflow-hidden align-top ${v.changed ? 'changed cf-pulse' : ''}`}>
      {was !== undefined && <span className={`cf-old-out ${className.includes('text-center') ? 'justify-center' : ''}`} aria-hidden>{was}</span>}
      <span key={text} className={v.changed ? `cf-val-in ${was !== undefined ? 'cf-val-late' : ''}` : undefined}>{text}</span>
      {v.changed && <span className="sr-only"> (changed)</span>}
    </div>
  )
}

function invalidPointer(v: VarView) {
  return v.ptrState === 'dangling' || v.ptrState === 'freed' || v.ptrState === 'invalid' || (v.kind === 'ptr' && v.uninit)
}

/** Pointer state and target are recorded by the interpreter, not inferred from the visible diagram. */
function PointerState({ v }: { v: VarView }) {
  if (!v.ptrState) return null
  const detail = v.ptrState === 'ok'
    ? v.ptrLabel ? 'Points to ' + v.ptrLabel : v.kind === 'fnptr' ? 'Function pointer' : 'Address recorded'
    : PTR_WORD[v.ptrState]
  return <span data-testid="pointer-state" data-pointer-state={v.ptrState} className={`block max-w-full break-words text-xs ${invalidPointer(v) ? 'text-error' : 'text-ink-muted'}`}>{detail}</span>
}

function Value({ v }: { v: VarView }) {
  const bad = invalidPointer(v)
  const text = v.display
  return (
    <div className="min-w-0">
      <Box v={v} text={text} className={`code relative inline-block min-w-[4.5rem] rounded border px-2 py-1 text-[13px] ${v.uninit ? 'border-dashed border-line-strong text-ink-faint' : bad ? 'border-error bg-error-soft text-error' : 'border-line-strong bg-sunken text-ink'}`} />
      <div data-extent className={`code mt-0.5 w-fit text-xs ${bad ? 'text-error' : 'text-ink-faint'}`}>
        {hex(v.addr)}
      </div>
      <div data-extent className="max-w-full"><PointerState v={v} /></div>
    </div>
  )
}

/** One indexed array/heap cell or struct field. Its own address is distinct from a pointer value stored inside it. */
function IndexedCell({ v, row }: { v: VarView; row?: boolean }) {
  return (
    <div className="flex min-w-0 max-w-full flex-col items-center" data-testid="indexed-memory-cell">
      <Box v={v} text={v.display} attrs={row ? { 'data-row': '' } : {}}
        className={`code block min-w-[2.6rem] max-w-full break-all rounded border px-1.5 py-1 text-center text-[13px] ${v.uninit ? 'border-dashed border-line-strong text-ink-faint' : invalidPointer(v) ? 'border-error bg-error-soft text-error' : 'border-line-strong bg-sunken'}`} />
      <span className="code max-w-full break-words text-center text-xs text-ink-muted">{v.name}</span>
      <span data-extent data-testid="memory-cell-address" className="code text-xs text-ink-faint" title="Simulated cell address">{hex(v.addr)}</span>
      <div data-extent className="max-w-[8rem] text-center"><PointerState v={v} /></div>
    </div>
  )
}

function Cell({ v, delay = 0 }: { v: VarView; delay?: number }) {
  const enter: CSSProperties | undefined = delay ? { animationDelay: `${delay}ms` } : undefined
  if (v.kind === 'arr' || v.kind === 'struct') {
    return (
      <div className="cf-var-in min-w-0" style={enter}>
        <div data-extent className="flex w-fit items-baseline gap-2">
          <span className="code text-[13px] font-medium">{v.name}</span>
          <span className="code text-xs text-ink-faint">{v.type}</span>
          {v.str !== undefined && <span className="code text-[13px] text-ok">"{v.str}"</span>}
        </div>
        {/* the whole array or struct is a target too (for pointers to it); arrows reach array elements from above, so leave room */}
        <div data-addr={v.addr} data-type={v.type} data-agg className={`flex w-fit gap-1 ${v.kind === 'arr' ? 'mt-5 flex-row flex-wrap' : 'mt-1 flex-col'}`}>
          {v.children!.map((c, i) =>
            c.kind === 'arr' || c.kind === 'struct' ? (
              <div key={i} className="rounded border border-line p-1"><Cell v={c} /></div>
            ) : (
              <IndexedCell key={i} v={c} row={v.kind === 'arr'} />
            ),
          )}
        </div>
        <div data-extent className="code w-fit text-xs text-ink-faint">{hex(v.addr)}</div>
        {v.kind === 'arr' && v.children!.length >= 32 && <div className="text-xs text-ink-muted">Trace displays up to the first 32 array elements.</div>}
      </div>
    )
  }
  return (
    <div className="cf-var-in flex items-start gap-3" style={enter}>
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

type Pt = [number, number]
/** `key`: which pointer and which target, so an arrow that stays put is not redrawn, and a re-aimed pointer draws a new one. */
type Arrow = { key: string; d: string; bad: boolean; to: string; from: Pt; ring: { x: number; y: number; w: number; h: number } }

/** A dot can travel along a new arrow where the browser supports CSS motion paths. */
const canTravel = typeof CSS !== 'undefined' && !!CSS.supports?.('offset-path', "path('M0,0 L1,1')")

/** A polyline with rounded corners (radius r, smaller where a segment is short). */
function roundedPath(pts: Pt[], r = 6) {
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1]
    const k = Math.min(r, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2)
    const a: Pt = [x - Math.sign(x - px) * k, y - Math.sign(y - py) * k]
    const b: Pt = [x + Math.sign(nx - x) * k, y + Math.sign(ny - y) * k]
    d += ` L${a[0]},${a[1]} Q${x},${y} ${b[0]},${b[1]}`
  }
  const [ex, ey] = pts[pts.length - 1]
  return `${d} L${ex},${ey}`
}

/** Lanes are this far apart, so arrows that share a stretch never lie on top of each other. */
const LANE = 9

/**
 * One arrow per pointer, from the pointer's box to the box at the address it holds:
 * out to the right, along its own vertical lane (right of every value and address in the way), then into the target —
 * from the side for a variable or a whole struct, from above for an array element or heap cell (so it never crosses the neighbours).
 * The target box is outlined. Invalid pointers (dangling, freed) are dashed and red.
 */
function Arrows({ root, dep }: { root: React.RefObject<HTMLDivElement | null>; dep: unknown }) {
  const [arrows, setArrows] = useState<Arrow[]>([])
  /** Arrows of the previous step that are gone now (a pointer moved or was freed): they fade out. */
  const [gone, setGone] = useState<Arrow[]>([])
  const last = useRef<Arrow[]>([])
  const [size, setSize] = useState({ w: 0, h: 0 })
  const id = useId().replace(/:/g, '')
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    /** `newStep`: the step changed (not just the layout), so arrows that disappeared fade out. */
    const calc = (newStep = false) => {
      const base = el.getBoundingClientRect()
      const width = el.clientWidth
      // DOMRects are in screen pixels; the SVG uses local CSS pixels (including in the zoomed workspace).
      const scale = el.offsetWidth > 0 && base.width > 0 ? base.width / el.offsetWidth : 1
      const box = (n: Element) => {
        const r = n.getBoundingClientRect()
        return { l: (r.left - base.left) / scale, t: (r.top - base.top) / scale, r: (r.right - base.left) / scale, b: (r.bottom - base.top) / scale, cx: (r.left + r.width / 2 - base.left) / scale, cy: (r.top + r.height / 2 - base.top) / scale }
      }
      /** The right edge of everything drawn in a card (values, cells, address lines). */
      const contentRight = (card: Element | null) => card ? Math.max(0, ...[...card.querySelectorAll('[data-addr]:not([data-agg]),[data-extent]')].map((n) => box(n).r)) : 0
      const out: Arrow[] = []
      /** How many arrows already come down onto each row: each later one runs a little higher, so they nest instead of merging. */
      const onRow = new Map<Element, number>()
      el.querySelectorAll<HTMLElement>('[data-ptr]').forEach((src) => {
        const found = [...el.querySelectorAll<HTMLElement>(`[data-addr="${src.dataset.ptr}"]`)].filter((n) => n !== src)
        if (!found.length) return // e.g. the frame it pointed into has returned: the address line says "dangling"
        const tgt = found.find((n) => n.dataset.type === src.dataset.pointee) ?? found.find((n) => !('agg' in n.dataset)) ?? found[0]
        const S = box(src), T = box(tgt)
        const lane = 14 + out.length * LANE
        const sCard = src.closest('[data-card]'), tCard = tgt.closest('[data-card]')
        let laneX = Math.max(S.r, contentRight(sCard)) + lane
        // a target in a card above or below (another frame): stay clear of its contents too
        if (tCard && tCard !== sCard) {
          const sc = box(sCard ?? src), tc = box(tCard)
          if (tc.l < sc.r && tc.r > sc.l) laneX = Math.max(laneX, contentRight(tCard) + lane)
        }
        laneX = Math.min(laneX, width - 4 - out.length * 3)
        const start: Pt = [S.r, S.cy]
        // an element in a row (array, heap cells) is reached from above; anything else (a variable, a whole struct) from the side
        const fromAbove = 'row' in tgt.dataset
        let pts: Pt[]
        if (fromAbove) {
          const row = tgt.parentElement?.parentElement ?? tgt
          const k = onRow.get(row) ?? 0
          onRow.set(row, k + 1)
          const busY = T.t - 10 - Math.min(k, 2) * 5
          pts = [start, [laneX, S.cy], [laneX, busY], [T.cx, busY], [T.cx, T.t - 1]]
        } else if (T.l > laneX + 8) {
          pts = [start, [laneX, S.cy], [laneX, T.cy], [T.l - 1, T.cy]] // target further right (e.g. the heap column)
        } else {
          pts = [start, [laneX, S.cy], [laneX, T.cy], [T.r + 1, T.cy]] // into its right side
        }
        const bad = src.dataset.pstate !== 'ok'
        out.push({ key: `${src.dataset.addr}>${tgt.dataset.addr}${bad ? '!' : ''}`, d: roundedPath(pts), bad, to: `${tgt.dataset.addr}`, from: start, ring: { x: T.l - 3, y: T.t - 3, w: T.r - T.l + 6, h: T.b - T.t + 6 } })
      })
      if (newStep) setGone(last.current.filter((a) => !out.some((b) => b.key === a.key)))
      last.current = out
      setArrows(out)
      setSize({ w: el.scrollWidth, h: el.scrollHeight })
    }
    calc(true)
    // redraw whenever anything moves: the panel or any memory box resizes, fonts finish loading, the window changes,
    // or an entrance animation (a new frame or variable sliding in) has put a box in its final place
    let raf = 0
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => calc()) }
    const ro = new ResizeObserver(later)
    ro.observe(el)
    el.querySelectorAll('[data-card]').forEach((n) => ro.observe(n))
    let alive = true
    void document.fonts?.ready.then(() => { if (alive) calc() })
    window.addEventListener('resize', later)
    el.addEventListener('animationend', later)
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('resize', later); el.removeEventListener('animationend', later) }
  }, [root, dep])
  const color = (bad: boolean) => (bad ? 'var(--error)' : 'var(--accent)')
  return (
    <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={size.w} height={size.h} aria-hidden data-testid="pointer-arrows">
      <defs>
        {[false, true].map((bad) => (
          <marker key={String(bad)} id={`${id}-${bad ? 'bad' : 'ok'}`} markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
            <path d="M0,0 L9,4.5 L0,9 z" style={{ fill: color(bad) }} />
          </marker>
        ))}
      </defs>
      {gone.map((a) => (
        <g key={`gone:${a.key}`} className="cf-arrow-out" data-gone>
          <path d={a.d} fill="none" strokeWidth={2} strokeDasharray={a.bad ? '5 4' : undefined} style={{ stroke: color(a.bad) }} />
        </g>
      ))}
      {/* keyed by pointer and target: a new arrow draws itself once, from the pointer to its target */}
      {arrows.map((a) => (
        <g key={a.key} data-arrow={a.bad ? 'invalid' : 'ok'} data-to={a.to}>
          <rect className="cf-ring-in" x={a.ring.x} y={a.ring.y} width={a.ring.w} height={a.ring.h} rx={6} fill="none" strokeWidth={1.5} strokeDasharray={a.bad ? '4 3' : undefined} style={{ stroke: color(a.bad) }} />
          {a.bad ? (
            <path className="cf-arrow-head" d={a.d} fill="none" strokeWidth={2} strokeLinejoin="round" strokeDasharray="5 4" markerEnd={`url(#${id}-bad)`} style={{ stroke: color(true) }} />
          ) : (
            <>
              <path className="cf-arrow-draw" d={a.d} pathLength={1} fill="none" strokeWidth={2} strokeLinejoin="round" style={{ stroke: color(false) }} />
              {/* the head appears when the line arrives (an invisible copy of the line carries it) */}
              <path className="cf-arrow-head" d={a.d} fill="none" strokeWidth={2} markerEnd={`url(#${id}-ok)`} style={{ stroke: color(false), strokeOpacity: 0 }} />
              {canTravel && <circle className="cf-arrow-dot" r={4.5} style={{ fill: color(false), offsetPath: `path('${a.d}')` }} />}
            </>
          )}
          <circle cx={a.from[0]} cy={a.from[1]} r={3.5} style={{ fill: color(a.bad) }} />
        </g>
      ))}
    </svg>
  )
}

/** Left and Right arrows step through a run, except while typing or using a control that needs them. */
export function useStepKeys(active: boolean, steps: number, setStep: (next: (n: number) => number) => void) {
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (!d || e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest?.('input, textarea, select, [contenteditable="true"], [role=separator]')) return
      e.preventDefault()
      setStep((n) => Math.min(steps - 1, Math.max(0, n + d)))
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [active, steps, setStep])
}

/** A control-flow cue derived only from recorded frames, never from guesses about argument expressions.
 *  Parameter cells below show the actual bound values and simulated addresses. */
function FunctionTransition({ snap, prev }: { snap: Snapshot; prev?: Snapshot }) {
  const active = snap.frames.at(-1)
  const caller = snap.frames.at(-2)
  const removed = prev?.frames.filter((f) => !snap.frames.some((g) => g.id === f.id)) ?? []
  let event: string
  let detail: ReactNode
  if (snap.kind === 'error') {
    event = 'Execution stopped'
    detail = <>See the error at line {snap.line}.</>
  } else if (snap.kind === 'end') {
    event = 'Program finished'
    detail = <>All active function frames have been released. The console shows the output recorded so far.</>
  } else if (snap.kind === 'enter' && active) {
    event = caller ? 'Function call' : 'Program entry'
    const params = active.vars.filter((v) => v.isParam)
    detail = <><span className="code font-medium">{caller ? caller.fn + '() → ' : ''}{active.fn}()</span>
      {caller && <span> · new frame; {params.length ? 'parameters receive copies of the argument values' : 'no parameters'}</span>}</>
  } else if (snap.kind === 'return' && active) {
    event = 'Return'
    detail = <><span className="code font-medium">{active.fn}(){caller ? ' → ' + caller.fn + '()' : ''}</span>
      {active.retVal !== undefined ? <> · value <span className="code font-semibold text-accent" data-testid="function-return-value">{active.retVal}</span></> : <> · no explicit return value recorded</>}</>
  } else if (removed.length && active) {
    event = 'Control resumes'
    detail = <><span className="code">{removed.map((f) => f.fn + '()').join(', ')}</span> left the stack; <span className="code font-medium">{active.fn}()</span> is now running.</>
  } else if (active) {
    event = 'Executing'
    detail = <><span className="code font-medium">{active.fn}()</span> · line {snap.line}</>
  } else {
    event = 'No active frame'
    detail = <>Line {snap.line}</>
  }
  return (
    <div key={snap.step} data-testid="function-transition" className="cf-fade-in mb-3 min-w-0 rounded-md border border-line bg-sunken p-2.5 text-[13px]">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-1">
        <span className="font-semibold text-accent" data-testid="function-event">{event}</span>
        <span className="text-xs text-ink-muted">Stack depth: {snap.frames.length}</span>
      </div>
      <div className="break-words">{detail}</div>
    </div>
  )
}

/** `prev`: the step before this one, so the view can animate what changed (values, frames that returned, freed blocks). */
export function MemoryView({ snap, prev, heap = true, callMarks }: { snap: Snapshot; prev?: Snapshot; heap?: boolean; /** say which frame is new and what a waiting frame is calling */ callMarks?: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const prevVals = prev ? valuesOf(prev) : undefined
  // frames that returned on the way to this step fold away (shown once, then removed)
  const [folded, setFolded] = useState(-1)
  const returned = prev && folded !== snap.step ? prev.frames.filter((f) => !snap.frames.some((g) => g.id === f.id)) : []
  const wasAlive = new Set(prev?.heap.filter((h) => h.alive).map((h) => h.addr))
  return (
    <StepCtx.Provider value={{ step: snap.step, prev: prevVals }}>
    {callMarks && <FunctionTransition snap={snap} prev={prev} />}
    <div ref={root} className="relative grid grid-cols-[repeat(auto-fit,minmax(min(100%,230px),1fr))] gap-5">
      <div>
        <h3 className="mb-2 text-sm font-medium text-ink-muted">Call stack <span className="font-normal text-ink-faint">· simulated addresses</span></h3>
        <div className="space-y-2">
          {snap.globals.length > 0 && (
            <div data-card className="rounded-md border border-line p-2.5">
              <div className="mb-1.5 text-sm font-medium text-ink-muted">Globals and static</div>
              <div className="space-y-2">{snap.globals.map((v) => <Cell key={v.addr} v={v} />)}</div>
            </div>
          )}
          {snap.frames.map((f, i) => {
            const active = i === snap.frames.length - 1
            const parent = snap.frames[i - 1]
            const fresh = !!prev && !prev.frames.some((g) => g.id === f.id)
            return (
              <div key={f.id} className="min-w-0">
              {callMarks && parent && (
                <div data-testid="frame-call-link" data-caller={parent.id} data-callee={f.id} className={`mb-2 flex min-w-0 items-center gap-2 px-2 text-xs text-ink-muted ${fresh ? 'cf-fade-in' : ''}`}>
                  <svg viewBox="0 0 24 32" width="24" height="32" aria-hidden="true" className="shrink-0 text-accent">
                    <path d="M4 1 V17 Q4 23 10 23 H21 M15 17 L21 23 L15 29" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="code min-w-0 break-words">{parent.fn}() calls {f.fn}()</span>
                </div>
              )}
              <div data-card data-frame-id={f.id} className={`cf-frame-in rounded-md border bg-surface p-2.5 ${active ? 'border-line-strong shadow-[-3px_0_0_var(--accent)]' : 'border-line'}`} data-testid={active ? 'active-frame' : undefined}>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <span className="code text-[13px] font-medium">{f.fn}()</span>
                  <span className="text-xs text-ink-faint">{callMarks && prev && !prev.frames.some((g) => g.id === f.id) && <>new frame pushed · </>}{active ? 'running' : callMarks ? `calling ${snap.frames[i + 1].fn}()` : 'waiting'}{f.retVal !== undefined && <> · <span key={f.retVal} className="cf-pop font-medium text-accent">returns {f.retVal}</span></>}</span>
                </div>
                {f.vars.length === 0 ? <div className="text-sm italic text-ink-faint">no variables yet</div> : <div className="space-y-2">
                  {callMarks && f.vars.some((v) => v.isParam) && <div className="text-xs font-medium text-ink-muted">Bound parameters and local variables</div>}
                  {f.vars.map((v, k) => <Cell key={v.addr + v.name} v={v} delay={v.isParam ? Math.min(120 + k * 100, 400) : 0} />)}
                </div>}
              </div>
              </div>
            )
          })}
          {returned.map((f) => (
            <div key={`gone${f.id}`} className="cf-frame-out rounded-md border border-dashed border-line-strong p-2.5 text-[13px] text-ink-muted" onAnimationEnd={() => setFolded(snap.step)} aria-hidden>
              ↩ <span className="code font-medium">{f.fn}()</span> returned{f.retVal !== undefined ? <> <span className="code font-medium text-accent">{f.retVal}</span></> : ''}; its frame is removed
            </div>
          ))}
        </div>
      </div>
      {heap && (
      <div>
        <h3 className="mb-2 text-sm font-medium text-ink-muted">Heap (dynamic memory)</h3>
        <div data-testid="heap-summary" className="mb-2 flex flex-wrap gap-x-3 gap-y-1 rounded-md border border-line bg-sunken p-2 text-xs text-ink-muted">
          <span>Live blocks: <b>{snap.heap.filter((h) => h.alive).length}</b></span>
          <span>Live bytes: <b>{snap.heap.reduce((n, h) => n + (h.alive ? h.size : 0), 0)}</b></span>
          <span>Freed blocks shown: <b>{snap.heap.filter((h) => !h.alive).length}</b></span>
        </div>
        {snap.heap.length === 0 ? (
          <div className="rounded-md border border-dashed border-line-strong p-3 text-sm text-ink-faint">No heap blocks</div>
        ) : (
          <div className="space-y-2">
            {snap.heap.map((h) => (
              <div key={h.addr} data-card data-heap-state={h.alive ? 'allocated' : 'freed'} className={`cf-heap-in rounded-md border p-2.5 ${h.alive ? 'border-line-strong bg-surface' : `border-dashed border-line-strong text-ink-muted ${wasAlive.has(h.addr) ? 'cf-freed' : ''}`}`}>
                <div className="mb-5 flex flex-wrap justify-between gap-2 text-[13px]"><span className="code font-medium">block {h.label}</span><span className={`text-xs font-medium ${h.alive ? 'text-ok' : 'text-error'}`}>{h.size} B · {h.alive ? 'allocated' : 'freed'}</span></div>
                <div className="flex flex-wrap gap-1">
                  {h.cells.map((c, i) => c.kind === 'struct' || c.kind === 'arr' ? (
                    // a struct (or array) element shows its members, so a pointer member (e.g. next) gets its own arrow
                    <div key={i} className="rounded border border-line p-1"><Cell v={c} /></div>
                  ) : (
                    <IndexedCell key={i} v={c} row />
                  ))}
                </div>
                <div data-extent className="code mt-0.5 w-fit text-xs text-ink-faint">{hex(h.addr)}{h.elemType ? ` · ${h.elemType}[]` : ''}</div>
                {h.cells.length >= 24 && <div className="text-xs text-ink-muted">Trace displays up to the first 24 heap cells.</div>}
              </div>
            ))}
          </div>
        )}
      </div>
      )}
      <Arrows root={root} dep={snap} />
    </div>
    </StepCtx.Provider>
  )
}

/** Console output; what this step printed flashes as it appears. */
function ConsoleText({ out, before, step }: { out: string; before: string; step: number }) {
  if (!out.startsWith(before) || out === before) return <>{out}</>
  return <>{before}<span key={step} className="cf-out-new">{out.slice(before.length)}</span></>
}

/** Shared output panel: only the selected snapshot's output is visible, even when seeking backward. */
export function SnapshotConsole({ snap, prev, testId, headingLevel = 3 }: { snap?: Snapshot; prev?: Snapshot; testId: string; headingLevel?: 3 | 4 }) {
  const Heading = headingLevel === 4 ? 'h4' : 'h3'
  return (
    <div data-testid="execution-console-panel" className="min-w-0 rounded-md border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-1 border-b border-line px-3 py-2">
        <Heading className="text-[13px] font-semibold">Console output</Heading>
        <span className="text-xs text-ink-muted">Current step only</span>
      </div>
      <pre data-testid={testId} className="code scroll-thin max-h-32 min-h-12 overflow-auto whitespace-pre-wrap break-words rounded-b-md bg-sunken p-3 text-[13px]">{snap?.out ? <ConsoleText out={snap.out} before={prev?.out ?? ''} step={snap.step} /> : <span className="text-ink-muted">(nothing printed yet)</span>}</pre>
    </div>
  )
}

/** Same toolbar and reading order in overviews, laboratories and activity workspaces. */
export function ExecutionToolbar({ controls, slider, testId }: { controls: ReactNode; slider: ReactNode; testId: string }) {
  return (
    <div data-testid={testId} role="group" aria-label="Execution playback controls" className="min-w-0 space-y-2 rounded-md border border-line bg-surface p-2.5">
      {controls}
      {slider}
      <p className="text-xs text-ink-muted">Use the left and right arrow keys or drag the slider to inspect a step.</p>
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
/** `activityId`: narration on an activity is recorded as assistance (laboratories pass none). `statsKey`: where this visit's
 *  steps viewed and playback are counted (defaults to the activity; laboratories pass their own, D29). `narration`: the
 *  voice-over reads the detailed explanation (Easy, laboratories) or the short one (Medium, D8); the written explanation
 *  on screen is always the detailed one. */
export function Visualizer({ snaps, step, setStep, truncated, voiceAllowed = true, flow = false, heap = true, compact = false, render, activityId, statsKey, narration = 'detailed', callMarks, voiceAndSpeed = true, silentStepMs }: { snaps: Snapshot[]; step: number; setStep: (n: number) => void; truncated?: boolean; voiceAllowed?: boolean; flow?: boolean; heap?: boolean; compact?: boolean; render?: (p: { controls: ReactNode; slider: ReactNode; narration: ReactNode; memory: ReactNode }) => ReactNode; activityId?: string; statsKey?: string; narration?: 'detailed' | 'short'; callMarks?: boolean; /** false: no Voice button, speed or voice rate, and nothing is spoken (playback at the default speed) */ voiceAndSpeed?: boolean; /** Optional fixed silent playback interval; defaults to the explanation reading time. */ silentStepMs?: number }) {
  const stats = statsKey ?? activityId
  const [playing, setPlaying] = useState(false)
  const [playbackEpoch, setPlaybackEpoch] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [narrOpen, setNarrOpen] = useState(false)
  /** Workspace: the why and how of each step are shown on request (the voice-over always reads all four parts). */
  const [whyHow, setWhyHow] = useState(false)
  const voiceSetting = useApp((s) => s.settings.voice)
  const voice = voiceAllowed && voiceAndSpeed && voiceSetting.enabled
  const rate = voiceSetting.rate
  const last = snaps.length - 1
  const cur = Math.min(step, last)
  const snap = snaps[cur]
  const writtenText = snap ? stepSpeech(snaps, cur) : ''
  const narrationText = snap && narration === 'short' ? shortStepSpeech(snaps, cur) : writtenText

  // ---- playback. The voice-over speaks only while playing: a new run (Run & Visualize) starts paused, and nothing is read
  // until Play. The code line, the memory view and the explanation stay on a step until its explanation has been read
  // to the end (or, without voice, for its reading time). Pause holds the voice and the step together; Play continues both.
  /** The step whose explanation was read to the end on this visit of it. */
  const [spokenStep, setSpokenStep] = useState(-1)
  /** The speech engine failed: playback stopped on this step instead of moving on (cleared by Play). */
  const [voiceFailed, setVoiceFailed] = useState(false)
  const voiceNote = useApp((s) => s.voiceNote)
  // FR-VIS-08 / FR-VO-08: steps viewed and playback on this visit, sent when the student leaves the activity
  useEffect(() => { if (stats) noteRun(stats, snaps) }, [stats, snaps])
  useEffect(() => { if (stats && snaps.length) noteStep(stats, cur) }, [stats, snaps, cur])
  // a new run starts paused; moving to another step forgets that the previous one was explained (set during render)
  const [seen, setSeen] = useState({ snaps, step: cur })
  if (seen.snaps !== snaps || seen.step !== cur) {
    setSeen({ snaps, step: cur })
    if (seen.snaps !== snaps) setPlaying(false)
    setSpokenStep(-1)
  }
  /** The step whose explanation is being read (started, not finished): Pause holds it, Play continues it. */
  type NarrationAttempt = {
  step: number
  paused: boolean
}

const reading = useRef<NarrationAttempt | null>(null)

// Invalidate old narration when the step, run,
// voice setting or replay generation changes.
useLayoutEffect(() => {
  return () => {
    reading.current = null
    stopSpeech()
  }
}, [snaps, cur, voice, playbackEpoch])

// Control narration for the current execution step.
useEffect(() => {
  if (!playing) {
    if (reading.current && !reading.current.paused) {
      reading.current.paused = true
      pauseSpeech()
    }
    return
  }

  if (!voice || !snap || spokenStep === cur) return

  const active = reading.current

  if (active && active.step === cur) {
    // Already speaking: do not restart narration.
    if (!active.paused) return

    active.paused = false

    if (resumeSpeech()) return

    reading.current = null
  }

  const attempt: NarrationAttempt = {
    step: cur,
    paused: false
  }

  reading.current = attempt

  speak(
    narrationText,
    activityId,

    // Only the active narration can finish this step.
    () => {
      if (reading.current !== attempt) return

      reading.current = null
      setSpokenStep(attempt.step)

      if (stats) {
        notePlayback(stats, 'narratedStep')
      }
    },

    // Ignore errors from canceled or outdated narration.
    () => {
      if (reading.current !== attempt) return

      reading.current = null
      stopSpeech()
      setPlaying(false)
      setVoiceFailed(true)

      if (stats) {
        notePlayback(stats, 'speechError')
      }
    }
  )

}, [
  playing,
  voice,
  cur,
  spokenStep,
  snap,
  narrationText,
  activityId,
  stats,
  playbackEpoch
])

  /** Without voice: what is left of the current step's reading time when Pause was pressed. */
  const clock = useRef<{ snaps: Snapshot[]; step: number; epoch: number; delay: number; left: number } | null>(null)
  // moving on: after the explanation (and a short pause), or after the reading time without voice
  useEffect(() => {
    if (!playing || cur < 0) return
    const atEnd = cur >= last
    const moveOn = () => (atEnd ? setPlaying(false) : setStep(cur + 1))
    if (voice) {
  clock.current = null
  // Advance only after confirmed narration completion.
  if (spokenStep === cur) {
    const t = setTimeout(moveOn, 400 / speed)
    return () => clearTimeout(t)
  }

  let lastProgress = speechProgress()
  let lastProgressAt = performance.now()

  // Monitor narration progress instead of estimated duration.
  const watchdog = setInterval(() => {
    if (!reading.current) return

    const progress = speechProgress()
    const now = performance.now()

    if (progress !== lastProgress) {
      lastProgress = progress
      lastProgressAt = now
      return
    }

    if (now - lastProgressAt < SPEECH_STALL_LIMIT_MS) {
      return
    }

    // Narration appears stalled. Never skip the step.
    clearInterval(watchdog)
    reading.current = null
    stopSpeech()
    setPlaying(false)
    setVoiceFailed(true)

    if (stats) {
      notePlayback(stats, 'speechError')
    }
  }, SPEECH_CHECK_INTERVAL_MS)

  return () => clearInterval(watchdog)
}
    // Overview samples use a short, fixed silent interval; other modes retain the reading time.
    const delay = (silentStepMs ?? readingMs(writtenText)) / speed
    const saved = clock.current
    const left = saved && saved.snaps === snaps && saved.step === cur &&
      saved.epoch === playbackEpoch && saved.delay === delay ? saved.left : delay
    const started = performance.now()
    let finished = false
    const t = setTimeout(() => {
      finished = true
      clock.current = null
      moveOn()
    }, left)
    return () => {
      clearTimeout(t)
      if (!finished) clock.current = { snaps, step: cur, epoch: playbackEpoch, delay, left: Math.max(0, left - (performance.now() - started)) }
    }
  }, [
  playing, cur, last, speed, voice, spokenStep,
  narrationText, writtenText, rate, setStep,
  stats, playbackEpoch, silentStepMs, snaps
])
  /** Play from the start: forget what was read, then read step 1. */
  const replay = () => {
  reading.current = null
  stopSpeech()

  clock.current = null

  setSpokenStep(-1)
  setVoiceFailed(false)

  setPlaybackEpoch((previous) => previous + 1)

  setStep(0)
  setPlaying(true)

  if (stats) {
    notePlayback(stats, 'replay')
  }
}
  const play = () => { setVoiceFailed(false); setPlaying(true); if (stats) notePlayback(stats, 'play') }
  const pause = () => { setPlaying(false); if (stats) notePlayback(stats, 'pause') }
  if (!snap) return <div className="text-sm text-ink-muted">Run your code to see the execution.</div>
  const isError = snap.kind === 'error'
  const playBtn = (
    <Tip label={playing ? 'Pause' : 'Play'} side="bottom">
      <button className="btn btn-outline btn-sm w-8 px-0" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (playing) pause(); else if (cur >= last && (spokenStep === cur || !voice)) replay(); else play() }}><Icon name={playing ? 'pause' : 'play'} size={16} /></button>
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
      <IconButton label="Replay" icon="replay" onClick={replay} />
      {stepCount}
      <Popover.Root>
        <Popover.Trigger asChild><button className="btn btn-outline btn-sm">More</button></Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={6} className="z-[60] w-64 space-y-3 rounded-md border border-line-strong bg-surface p-3 text-sm text-ink shadow-[var(--shadow-overlay)]">
            {voiceAndSpeed && <div className="flex items-center justify-between gap-3"><span>Speed</span>{speedSel}</div>}
            {voiceAndSpeed && <div className="flex items-center justify-between gap-3"><span>Voiceover</span>{voiceBtn}</div>}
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
      <IconButton label="Replay" icon="replay" onClick={replay} />
      {voiceAndSpeed && speedSel}
      {voiceAndSpeed && voiceBtn}
      {rateSel}
      {stepCount}
    </div>
  )
  const sliderEl = (
    <input type="range" min={0} max={snaps.length - 1} value={step} onChange={(e) => setStep(+e.target.value)} aria-label="Execution step" aria-valuetext={`Step ${cur + 1} of ${snaps.length}, line ${snap.line}`} className="w-full accent-[var(--accent)]" />
  )
  const narrText = `Line ${snap.line} · in ${snap.fn}(): ${snap.explain?.what ?? (snap.narration.length ? snap.narration.join(' ') : `Executed line ${snap.line}.`)}`
  /** The four parts of the step explanation, as labelled rows (scrolls inside when long, so the memory view stays in sight). */
  // in the Workspace the explanation shares one column with the memory view: what and effect, with why and how on request
  const short = !flow && !whyHow
  const facets = snap.explain && (
    <>
      <dl key={snap.step} className={`cf-fade-in mt-1.5 space-y-1 pr-1 text-[13px] leading-snug ${callMarks ? '' : `scroll-thin overflow-y-auto ${flow ? 'max-h-40' : 'max-h-32'}`}`} data-testid="step-explanation">
        {FACETS.map(([k, label]) => snap.explain![k] && !(short && (k === 'why' || k === 'how')) ? (
          <div key={k} data-facet={k}>
            <dt className="inline font-semibold">{label}: </dt>
            <dd className="inline">{snap.explain![k]}</dd>
          </div>
        ) : null)}
      </dl>
      {!flow && !compact && <button type="button" className="mt-1 text-[13px] font-medium text-accent hover:underline" aria-expanded={whyHow} onClick={() => setWhyHow(!whyHow)}>{whyHow ? 'Hide why and how' : 'Show why and how'}</button>}
    </>
  )
  const narrEl = compact ? (
    <button type="button" aria-expanded={narrOpen} onClick={() => setNarrOpen(!narrOpen)} aria-live="polite" title="Tap to show or hide the whole explanation" className={`cf-notice box-border block w-full min-w-0 text-left [&>b]:inline ${narrOpen ? '' : 'overflow-hidden text-ellipsis whitespace-nowrap'}`} data-tone={isError ? 'error' : 'info'} style={{ padding: '4px 10px' }}>
      <b className="cf-notice-title">Line {snap.line}:</b> {narrOpen && facets ? facets : narrText.slice(narrText.indexOf(': ') + 2)}
    </button>
  ) : (
    <div className="cf-notice" data-tone={isError ? 'error' : 'info'} aria-live="polite">
      <b className="cf-notice-title">Line {snap.line} · in {snap.fn}() · step explanation</b>
      {/* the full explanation replaces the one-line summary */}
      {facets || (snap.narration.length ? snap.narration.map((n, i) => <div key={i}>{n}</div>) : <div className="text-ink-muted">Executed line {snap.line}.</div>)}
    </div>
  )
  const memoryEl = (
    <>
      {truncated && <div className="text-sm text-warn">Only the first {snaps.length} steps are recorded for display.</div>}
      {voice && voiceNote && <p role="status" data-testid="voice-note" className="text-sm text-ink-muted">{voiceNote}</p>}
      {voice && voiceFailed && <div role="status" data-testid="voice-failed" className="text-sm text-warn">The voice-over stopped because the browser could not read this step aloud. The explanation is on screen; press Play to try again.</div>}
      <div className={flow || callMarks ? '' : 'scroll-thin min-h-[15rem] flex-1 overflow-auto pr-1'}><MemoryView snap={snap} prev={step > 0 ? snaps[Math.min(step, snaps.length - 1) - 1] : undefined} heap={heap} callMarks={callMarks} /></div>
      {!callMarks && <div>
        <div className="mb-1 text-sm font-medium text-ink-muted">Console output</div>
        <pre className={`code scroll-thin rounded-md border border-line bg-sunken p-2 text-[13px] ${flow ? 'whitespace-pre-wrap' : 'max-h-28 overflow-auto'}`}>{snap.out ? <ConsoleText out={snap.out} before={step > 0 ? snaps[Math.min(step, snaps.length - 1) - 1]?.out ?? '' : ''} step={snap.step} /> : <span className="text-ink-faint">(nothing printed yet)</span>}</pre>
      </div>}
    </>
  )
  if (render) return <>{render({ controls: controlsEl, slider: sliderEl, narration: narrEl, memory: memoryEl })}</>
  return (
    <div className={`flex flex-col gap-3 ${flow ? '' : 'min-h-full'}`}>
      {controlsEl}
      {sliderEl}
      {narrEl}
      {memoryEl}
    </div>
  )
}
