import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { CompetencyStatus as Status, Difficulty } from '../services/api/types'

import { STATUS_LABEL } from '../adaptive'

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
export function Link({ to, children, className, title, 'data-testid': testId }: { to: string; children: ReactNode; className?: string; title?: string; 'data-testid'?: string }) {
  return <a href={'#' + to} className={className} title={title} data-testid={testId}>{children}</a>
}

const STATUS_STYLE: Record<Status, string> = {
  not_assessed: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
  needs_development: 'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:ring-rose-900',
  developing: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-900',
  applying: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-900',
  demonstrated: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900',
  needs_reinforcement: 'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-950 dark:text-orange-300 dark:ring-orange-900',
}
export const STATUS_DOT: Record<Status, string> = {
  not_assessed: 'bg-slate-300 dark:bg-slate-600',
  needs_development: 'bg-rose-500',
  developing: 'bg-amber-400',
  applying: 'bg-sky-500',
  demonstrated: 'bg-emerald-500',
  needs_reinforcement: 'bg-orange-500',
}
export function StatusBadge({ st, small }: { st: Status; small?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 ${small ? 'text-[10px]' : 'text-xs'} font-medium ring-1 ring-inset ${STATUS_STYLE[st]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[st]}`} />
      {STATUS_LABEL[st]}
    </span>
  )
}
const DIFF_STYLE: Record<Difficulty, string> = {
  easy: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
  hard: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
}
export function DiffBadge({ d }: { d: Difficulty }) {
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${DIFF_STYLE[d]}`}>{d}</span>
}
export function Pill({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'violet' | 'sky' | 'amber' | 'rose' | 'emerald' }) {
  const m = {
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    violet: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200',
    sky: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
    rose: 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200',
    emerald: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
  }[tone]
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${m}`}>{children}</span>
}
export function Progress({ value, className = '', tone = 'bg-brand-600', label }: { value: number; className?: string; tone?: string; label?: string }) {
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${className}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${tone} transition-all`} style={{ width: `${Math.max(0, Math.min(100, value * 100))}%` }} />
    </div>
  )
}
export function Card({ title, children, className = '', right, sub }: { title?: ReactNode; children: ReactNode; className?: string; right?: ReactNode; sub?: ReactNode }) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold">{title}</h2>
            {sub && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{sub}</p>}
          </div>
          {right}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  )
}
export function Tabs<T extends string>({ tabs, value, onChange, className = '' }: { tabs: { id: T; label: ReactNode }[]; value: T; onChange: (t: T) => void; className?: string }) {
  return (
    <div className={`flex gap-1 border-b border-slate-200 dark:border-slate-800 ${className}`} role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)} className={`-mb-px border-b-2 px-3 py-2 text-xs font-semibold transition ${value === t.id ? 'border-brand-600 text-brand-700 dark:text-brand-300' : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}>
          {t.label}
        </button>
      ))}
    </div>
  )
}
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose?: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    const focusables = () => [...(box.current?.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])].filter((x) => !x.hasAttribute('disabled'))
    // keep Tab inside the dialog and restore focus on close
    focusables()[0]?.focus() // the safe choice (close/cancel) — Enter must not confirm a destructive action
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose?.()
      if (e.key !== 'Tab') return
      const list = focusables()
      if (!list.length) return
      const i = list.indexOf(document.activeElement as HTMLElement)
      if (e.shiftKey && i <= 0) { e.preventDefault(); list.at(-1)!.focus() }
      else if (!e.shiftKey && i === list.length - 1) { e.preventDefault(); list[0].focus() }
    }
    window.addEventListener('keydown', f)
    return () => { window.removeEventListener('keydown', f); before?.focus?.() }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 pt-[8vh]" onClick={onClose}>
      <div ref={box} role="dialog" aria-modal aria-labelledby="cf-modal-title" className={`card w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} shadow-xl`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          <h3 id="cf-modal-title" className="font-semibold">{title}</h3>
          {onClose && <button className="btn-ghost btn-sm" onClick={onClose} aria-label="Close">✕</button>}
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}
export function Notice({ tone = 'sky', children, title }: { tone?: 'sky' | 'amber' | 'rose' | 'emerald' | 'violet' | 'slate'; children: ReactNode; title?: ReactNode }) {
  const m = {
    sky: 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-100',
    amber: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100',
    rose: 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-100',
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-100',
    violet: 'border-violet-200 bg-violet-50 text-violet-900 dark:border-violet-900 dark:bg-violet-950/60 dark:text-violet-100',
    slate: 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200',
  }[tone]
  return (
    <div className={`rounded-lg border px-3.5 py-2.5 text-sm ${m}`}>
      {title && <div className="mb-0.5 font-semibold">{title}</div>}
      {children}
    </div>
  )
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
export function CodeBlock({ code, lines, hl, className = '' }: { code: string; lines?: boolean; hl?: number; className?: string }) {
  const ls = code.replace(/\n$/, '').split('\n')
  return (
    <pre className={`code scroll-thin overflow-auto rounded-lg bg-slate-50 p-3 text-[12.5px] leading-relaxed dark:bg-slate-950 ${className}`}>
      {ls.map((l, i) => (
        <div key={i} className={`flex ${hl === i + 1 ? 'cf-line-hl -mx-3 px-3' : ''}`}>
          {lines && <span className="mr-3 w-6 shrink-0 select-none text-right text-slate-400">{i + 1}</span>}
          <span className="whitespace-pre">{highlightC(l)}</span>
        </div>
      ))}
    </pre>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">{children}</div>
}
export function fmtTime(ts: number | string) {
  const d = new Date(ts)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}
