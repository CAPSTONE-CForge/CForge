import { useEffect, useRef } from 'react'
import type { Snapshot } from '../engine/c/interpreter'
import { Icon } from './icons'
import { Tip } from './primitives'

/** The run as a step track: done steps filled, the current one larger with its line, an error step in red. */
export function Timeline({ snaps, step, setStep }: { snaps: Snapshot[]; step: number; setStep: (n: number) => void }) {
  const track = useRef<HTMLOListElement>(null)
  const cur = Math.min(step, snaps.length - 1)
  // only the track scrolls: scrollIntoView would move the panel and the page too
  useEffect(() => {
    const box = track.current
    const item = box?.children[cur] as HTMLElement | undefined
    if (box && item) box.scrollLeft = item.offsetLeft + item.offsetWidth / 2 - box.clientWidth / 2
  }, [cur, snaps])
  return (
    <ol ref={track} className="scroll-thin relative flex overflow-x-auto pb-1" aria-label="Timeline">
      {snaps.map((s, i) => {
        const error = s.kind === 'error'
        const current = i === cur
        const name = `Step ${i + 1}, line ${s.line}${error ? ', error' : ''}`
        const tone = error ? 'border-error bg-error text-surface' : current ? 'border-warn bg-warn text-surface' : i < cur ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong bg-surface text-ink-muted'
        const ring = !current ? '' : error ? 'ring-4 ring-error-soft' : 'ring-4 ring-warn-soft'
        return (
          <li key={i} className={`relative flex shrink-0 flex-col items-center ${current ? 'w-28' : 'w-11'}`}>
            {/* the line joins the marker centres: filled up to the current step */}
            {i > 0 && <span aria-hidden className={`absolute left-0 right-1/2 top-[21px] h-0.5 ${i <= cur ? 'bg-accent' : 'bg-line-strong'}`} />}
            {i < snaps.length - 1 && <span aria-hidden className={`absolute left-1/2 right-0 top-[21px] h-0.5 ${i < cur ? 'bg-accent' : 'bg-line-strong'}`} />}
            <Tip label={s.explain?.what ?? s.narration[0] ?? `Executed line ${s.line}.`}>
              <button type="button" className="relative flex h-11 w-11 items-center justify-center rounded-full" aria-label={name} aria-current={current ? 'step' : undefined} onClick={() => setStep(i)}>
                <span aria-hidden className={`flex items-center justify-center rounded-full border-2 text-xs font-semibold transition-all duration-150 motion-reduce:transition-none ${current ? 'h-9 w-9' : 'h-7 w-7'} ${tone} ${ring}`}>
                  {error ? <Icon name="alert" size={current ? 18 : 14} /> : i + 1}
                </span>
              </button>
            </Tip>
            {current && <span className="mt-1 whitespace-nowrap text-xs font-medium text-ink">Step {i + 1} · line {s.line}</span>}
          </li>
        )
      })}
    </ol>
  )
}
