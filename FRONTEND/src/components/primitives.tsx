import { Icon } from './icons'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as RTabs from '@radix-ui/react-tabs'
import * as Tooltip from '@radix-ui/react-tooltip'
import type { CompetencyStatus as Status, Difficulty } from '../services/api/types'
import { Callout, DifficultyMeter, StatusPill } from './ui'

export function navigate(to: string) {
  window.location.hash = to
}
export function useRoute() {
  const [h, setH] = useState(() => window.location.hash.slice(1) || '/')
  useEffect(() => {
    const f = () => { setH(window.location.hash.slice(1) || '/'); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return h
}
export function Link({ to, children, className, title, onClick, 'data-testid': testId }: { to: string; children: ReactNode; className?: string; title?: string; onClick?: () => void; 'data-testid'?: string }) {
  return <a href={'#' + to} className={className} title={title} onClick={onClick} data-testid={testId}>{children}</a>
}

/** Solid colour per status, for bars and dots that always sit next to a text label. */
export const STATUS_DOT: Record<Status, string> = {
  not_assessed: 'bg-line-strong',
  needs_development: 'bg-error',
  developing: 'bg-warn',
  applying: 'bg-applying',
  demonstrated: 'bg-ok',
  needs_reinforcement: 'bg-reinforce',
}
export function StatusBadge({ st }: { st: Status; small?: boolean }) {
  return <StatusPill status={st} />
}
export function DiffBadge({ d }: { d: Difficulty }) {
  return <DifficultyMeter level={d} />
}

const CHIP_TONE = {
  slate: 'bg-sunken text-ink-muted border-line',
  violet: 'bg-accent-soft text-accent border-transparent',
  sky: 'bg-accent-soft text-accent border-transparent',
  amber: 'bg-warn-soft text-warn border-transparent',
  rose: 'bg-error-soft text-error border-transparent',
  emerald: 'bg-ok-soft text-ok border-transparent',
}
/** A small label. Use sparingly: static metadata is plain text, a chip is for a state or a named skill. */
export function Pill({ children, tone = 'slate' }: { children: ReactNode; tone?: keyof typeof CHIP_TONE }) {
  return <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs font-medium ${CHIP_TONE[tone]}`}>{children}</span>
}
export function Progress({ value, className = '', tone = 'bg-accent', label }: { value: number; className?: string; tone?: string; label?: string }) {
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-sunken ${className}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${tone} transition-[width]`} style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} />
    </div>
  )
}
export function Card({ title, children, className = '', right, sub }: { title?: ReactNode; children: ReactNode; className?: string; right?: ReactNode; sub?: ReactNode }) {
  return (
    <section className={`card min-w-0 ${className}`}>
      {title && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-base font-semibold leading-tight">{title}</h2>
            {sub && <p className="mt-0.5 text-sm text-ink-muted">{sub}</p>}
          </div>
          {right}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}

/** Tabs (Radix). Pages render their own panels from `value`, so triggers carry no aria-controls. */
export function Tabs<T extends string>({ tabs, value, onChange, className = '' }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (t: T) => void; className?: string }) {
  return (
    <RTabs.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <RTabs.List className={`flex gap-1 border-b border-line ${className}`}>
        {tabs.map((t) => (
          <RTabs.Trigger key={t.id} value={t.id} aria-controls={undefined} className="-mb-px min-h-[40px] border-b-2 border-transparent px-3 text-sm font-medium text-ink-muted transition-colors hover:text-ink data-[state=active]:border-accent data-[state=active]:text-ink">
            {t.label}
          </RTabs.Trigger>
        ))}
      </RTabs.List>
    </RTabs.Root>
  )
}

/** Dialog (Radix). Without `onClose` it has no close button and cannot be dismissed with Esc or a click outside. */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose?: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={(o) => { if (!o) onClose?.() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgba(15,20,32,0.5)]" />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-[8vh]">
          <Dialog.Content
            aria-describedby={undefined}
            onEscapeKeyDown={(e) => { if (!onClose) e.preventDefault() }}
            onPointerDownOutside={(e) => { if (!onClose) e.preventDefault() }}
            onInteractOutside={(e) => { if (!onClose) e.preventDefault() }}
            className={`card pointer-events-auto w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} shadow-[var(--shadow-overlay)]`}
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <Dialog.Title className="text-lg font-semibold leading-tight">{title}</Dialog.Title>
              {onClose && <Dialog.Close className="btn btn-ghost btn-sm" aria-label="Close dialog"><Icon name="close" size={16} /></Dialog.Close>}
            </div>
            <div className="p-5">{children}</div>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** Tooltip (Radix) for icon-only controls: a name, plus a shortcut hint if there is one. */
/** `off` hides the tooltip but keeps the wrapper, so the trigger is not rebuilt (and keeps keyboard focus). */
export function Tip({ label, kbd, children, side = 'top', off }: { label: string; kbd?: string; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right'; off?: boolean }) {
  return (
    <Tooltip.Provider delayDuration={300} skipDelayDuration={100}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        {!off && <Tooltip.Portal>
          <Tooltip.Content side={side} sideOffset={6} className="z-[60] rounded-md border border-line-strong bg-surface px-2 py-1 text-sm text-ink shadow-[var(--shadow-overlay)]">
            {label}{kbd && <kbd className="ml-2 rounded border border-line bg-sunken px-1 font-mono text-xs text-ink-muted">{kbd}</kbd>}
          </Tooltip.Content>
        </Tooltip.Portal>}
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}

const CALLOUT_TONE = { sky: 'info', amber: 'warn', rose: 'error', emerald: 'ok', violet: 'info', slate: 'plain' } as const
export function Notice({ tone = 'sky', children, title }: { tone?: keyof typeof CALLOUT_TONE; children: ReactNode; title?: ReactNode }) {
  return <Callout tone={CALLOUT_TONE[tone]} title={title}>{children}</Callout>
}

const KWS = /\b(int|char|double|float|long|void|const|struct|typedef|static|unsigned|bool|if|else|while|for|do|return|break|continue|switch|case|default|sizeof|NULL)\b/
export function highlightC(code: string): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\/\/.*$|\/\*[\s\S]*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*\b)|(#\w+[^\n]*)/gm
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(code))) {
    if (m.index > last) out.push(code.slice(last, m.index))
    const [t] = m
    if (m[1] || m[5]) out.push(<span key={k++} className="tok-com">{t}</span>)
    else if (m[2]) out.push(<span key={k++} className="tok-str">{t}</span>)
    else if (m[3]) out.push(<span key={k++} className="tok-num">{t}</span>)
    else if (KWS.test(t) && t.match(KWS)![0] === t) out.push(<span key={k++} className={/^(int|char|double|float|long|void|struct|bool|unsigned|const)$/.test(t) ? 'tok-ty' : 'tok-kw'}>{t}</span>)
    else out.push(t)
    last = re.lastIndex
  }
  if (last < code.length) out.push(code.slice(last))
  return out
}
export function CodeBlock({ code, lines, hl, err, className = '' }: { code: string; lines?: boolean; hl?: number; err?: number; className?: string }) {
  const ls = code.replace(/\n$/, '').split('\n')
  // the execution marker glides from line to line as the highlighted line changes
  const pre = useRef<HTMLPreElement>(null)
  const [mark, setMark] = useState<{ top: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const line = hl ? pre.current?.querySelectorAll<HTMLElement>('[data-line]')[hl - 1] : undefined
    setMark(line ? { top: line.offsetTop, height: line.offsetHeight } : null)
  }, [hl, code])
  return (
    <pre ref={pre} className={`code scroll-thin relative overflow-auto rounded-md border border-line bg-sunken p-3 text-[13px] leading-relaxed ${className}`}>
      {ls.map((l, i) => (
        <div key={i} data-line className={`flex ${err === i + 1 ? 'cf-line-err -mx-3 px-3' : hl === i + 1 ? 'cf-line-hl -mx-3 px-3' : ''}`}>
          {lines && <span className="mr-3 w-6 shrink-0 select-none text-right text-ink-faint">{i + 1}</span>}
          <span className="whitespace-pre">{highlightC(l)}</span>
        </div>
      ))}
      {hl ? <div className="cf-exec-marker" aria-hidden style={{ top: 0, transform: `translateY(${mark?.top ?? 0}px)`, height: mark?.height ?? 0, opacity: mark ? 1 : 0 }} /> : null}
    </pre>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-line-strong p-6 text-center text-sm text-ink-muted">{children}</div>
}
export function fmtTime(ts: number | string) {
  const d = new Date(ts)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}
