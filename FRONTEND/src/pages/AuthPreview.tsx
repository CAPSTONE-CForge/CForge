import { useEffect, useMemo, useState } from 'react'
import { runC, type Snapshot } from '../engine/c/interpreter'
import { CodeBlock } from '../components/primitives'
import { MemoryView } from '../components/Visualizer'

// A real run of CForge's own interpreter: the snapshots below are what the visualizer shows in an activity.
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
].join('\n')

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

/** swap(&a, &b) running step by step. Loops; pauses on hover or focus; shows one still frame under reduced motion. */
export default function AuthPreview() {
  const snaps = useMemo(() => runC(SRC).snapshots.slice(1, 1 + NOTES.length), [])
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  useEffect(() => {
    if (reduced) { setI(snaps.length - 1); return } // the still frame: the swap is done
    if (paused) return
    const id = setInterval(() => { if (!document.hidden) setI((n) => (n + 1) % snaps.length) }, 1800)
    return () => clearInterval(id)
  }, [reduced, paused, snaps.length])
  const snap = snaps[Math.min(i, snaps.length - 1)]
  if (!snap) return null
  return (
    <div className="cf-panel" aria-hidden data-testid="auth-preview" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-5 py-3 text-sm">
        <span className="font-medium">swap(&amp;a, &amp;b), live</span>
        <span className="text-ink-muted">Step {i + 1} of {snaps.length}</span>
      </div>
      <div className="space-y-4 p-5">
        <CodeBlock code={SRC} lines hl={snap.line} />
        <MemoryView snap={snap} heap={false} />
        <p className="min-h-[3rem] rounded-md border border-line bg-sunken px-3 py-2 text-[15px]" key={i}>{NOTES[i](snap)}</p>
      </div>
    </div>
  )
}
