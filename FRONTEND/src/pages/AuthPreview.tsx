import { useEffect, useMemo, useRef, useState } from 'react'
import { runC, type FrameView, type Snapshot, type VarView } from '../engine/c/interpreter'
import { highlightC } from '../components/primitives'

// A real run of CForge's own interpreter: every value below comes from its snapshots.
const SRC = [
  'void swap(int *a, int *b) {',
  '    int t = *a;',
  '    *a = *b;',
  '    *b = t;',
  '}',
  '',
  'int main(void) {',
  '    int a = 8, b = 3;',
  '    swap(&a, &b);',
  '    return 0;',
  '}',
]
const LH = 19 // code line height in px; the highlight slides by this much per line
const ROWS = 3 // rows reserved in each frame, so the card never changes height
const mainVal = (s: Snapshot, name: string) => s.frames[0]?.vars.find((v) => v.name === name)?.display ?? '?'
// one plain-language note per step; the numbers come from the snapshot, not from the text
const NOTES: ((s: Snapshot) => string)[] = [
  (s) => `a starts as ${mainVal(s, 'a')} and b as ${mainVal(s, 'b')}.`,
  () => 'swap gets the addresses of a and b, not copies of their values.',
  () => 't holds a copy of what a points to.',
  () => 'Writing through a changes the original variable.',
  () => 'The saved value goes into b. The swap is done.',
  (s) => `swap is finished. Now a is ${mainVal(s, 'a')} and b is ${mainVal(s, 'b')}.`,
]

const fingerprint = (s: Snapshot) => s.frames.map((f) => f.vars.map((v) => v.display).join(',')).join('|')

/** A value that slides out (old) and in (new) when it changes, with a brief accent flash on its box. Transform and opacity only. */
function Value({ text }: { text: string }) {
  const [s, setS] = useState({ cur: text, old: '', n: 0 })
  if (text !== s.cur) setS({ cur: text, old: s.cur, n: s.n + 1 })
  return (
    <span key={s.n} className={`relative flex h-8 w-[4.5rem] items-center justify-center overflow-hidden rounded border border-line-strong bg-canvas code text-[13px] ${s.n ? 'auth-flash' : ''}`}>
      {s.old && <span className="auth-out absolute">{s.old}</span>}
      <span className={s.n ? 'auth-in' : ''}>{s.cur}</span>
    </span>
  )
}

function Frame({ f, main, shown }: { f: FrameView | undefined; main?: FrameView; shown: boolean }) {
  const targetName = (v: VarView) => (v.kind === 'ptr' && main ? main.vars.find((m) => m.addr === v.ptr)?.name : undefined)
  return (
    <div className={`min-w-0 rounded-md border bg-surface p-2.5 transition-[opacity,transform] duration-300 ease-out ${shown ? 'translate-x-0 opacity-100' : 'translate-x-3 opacity-0'} ${f?.fn === 'swap' ? 'border-line-strong shadow-[-3px_0_0_var(--accent)]' : 'border-line'}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="code text-[13px] font-medium">{f?.fn ?? 'swap'}()</span>
      </div>
      <div style={{ minHeight: ROWS * 36 }} className="space-y-1">
        {(f?.vars ?? []).map((v) => {
          const t = targetName(v)
          return (
            <div key={v.name} className="auth-in flex h-8 items-center gap-2">
              <span className="code w-5 shrink-0 text-[13px]">{v.name}</span>
              <Value text={t ? `→ ${t}` : v.display} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** swap(&a, &b) running step by step. Loops; pauses on hover; steps by hand; one still frame under reduced motion. */
export default function AuthPreview() {
  const snaps = useMemo(() => runC(SRC.join('\n')).snapshots.slice(1, 1 + NOTES.length), [])
  const [i, setI] = useState(0)
  const [prev, setPrev] = useState(0)
  const [hover, setHover] = useState(false)
  const [userPaused, setUserPaused] = useState(false)
  const [fading, setFading] = useState(false)
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const n = snaps.length
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const go = (to: number) => { setPrev(i); setI(((to % n) + n) % n) }
  useEffect(() => { if (reduced) { setPrev(n - 1); setI(n - 1) } }, [reduced, n]) // the still frame: the swap is done
  const playing = !reduced && !userPaused && !hover
  // pacing: ~1.6 s a step, ~2.5 s where a value changed, a 2 s hold on the last step, then a soft fade back to the start
  useEffect(() => {
    if (!playing) return
    const changed = i > 0 && fingerprint(snaps[i]) !== fingerprint(snaps[i - 1])
    const hold = i === n - 1 ? 2000 : changed ? 2500 : 1600
    let t2: ReturnType<typeof setTimeout> | undefined
    const t = setTimeout(() => {
      if (document.hidden) { setI((x) => x); return }
      if (i === n - 1) { setFading(true); t2 = setTimeout(() => { setPrev(i); setI(0); setFading(false) }, 350) }
      else { setPrev(i); setI(i + 1) }
    }, hold)
    return () => { clearTimeout(t); clearTimeout(t2) }
  }, [playing, i, n, snaps])
  const snap = snaps[i]
  const main = snap.frames[0]
  const swap = snap.frames.find((f) => f.fn === 'swap')
  const lastSwap = useRef<FrameView | undefined>(undefined)
  if (swap) lastSwap.current = swap
  const hl = Math.max(1, snap.line)
  const btn = 'btn btn-ghost btn-sm min-w-9 px-2'
  return (
    <div className="cf-panel" data-testid="auth-preview" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2 text-sm">
        <span className="font-medium">swap(&amp;a, &amp;b), live</span>
        <div className="flex items-center gap-1" role="group" aria-label="Preview controls">
          <span className="mr-2 text-ink-muted" aria-live="off">Step {i + 1} of {n}</span>
          <button type="button" className={btn} aria-label="Previous step" onClick={() => { setUserPaused(true); go(i - 1) }}>◀</button>
          {!reduced && <button type="button" className={btn} aria-label={userPaused ? 'Play' : 'Pause'} aria-pressed={userPaused} onClick={() => setUserPaused((v) => !v)}>{userPaused ? 'Play' : 'Pause'}</button>}
          <button type="button" className={btn} aria-label="Next step" onClick={() => { setUserPaused(true); go(i + 1) }}>▶</button>
        </div>
      </div>
      <div aria-hidden className={`space-y-3 p-4 transition-opacity duration-300 ${fading ? 'opacity-0' : 'opacity-100'}`}>
        <div className="code relative rounded-md border border-line bg-sunken py-2 text-[12px]" style={{ lineHeight: `${LH}px` }}>
          <span className="absolute inset-x-0 top-2 bg-accent-soft shadow-[inset_3px_0_0_var(--accent)] transition-transform duration-[250ms] ease-out" style={{ height: LH, transform: `translateY(${(hl - 1) * LH}px)` }} />
          {SRC.map((l, k) => (
            <div key={k} className="relative flex px-3" style={{ height: LH }}>
              <span className="mr-3 w-5 shrink-0 select-none text-right text-ink-faint">{k + 1}</span>
              <span className="whitespace-pre">{highlightC(l)}</span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Frame f={main} shown />
          <Frame f={swap ?? lastSwap.current} main={main} shown={!!swap} />
        </div>
        <div className="relative h-11 text-[15px]">
          {[0, 1].map((layer) => {
            const idx = i % 2 === layer ? i : prev
            return <p key={layer} className="absolute inset-0 rounded-md border border-line bg-sunken px-3 py-2 transition-opacity duration-300" style={{ opacity: i % 2 === layer ? 1 : 0 }}>{NOTES[idx](snaps[idx])}</p>
          })}
        </div>
      </div>
    </div>
  )
}
