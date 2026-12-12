// New design-system components (tokens in src/styles/tokens.css). Pages migrate to these one at a time.
import type { ReactNode } from 'react'
import * as Popover from '@radix-ui/react-popover'
import type { CompetencyStatus, Difficulty, ObjectiveId } from '../services/api/types'
import { STATUS_LABEL, lockReason, missingPrereqs, statusOf } from '../adaptive'
import { useApp } from '../state/store'
import { Icon } from './icons'
import { Link } from './primitives'

export function StatusPill({ status }: { status: CompetencyStatus }) {
  return <span className="cf-status" data-status={status}>{STATUS_LABEL[status]}</span>
}

export function DifficultyMeter({ level }: { level: Difficulty }) {
  const n = { easy: 1, medium: 2, hard: 3 }[level]
  return (
    <span className="cf-diff">
      <span aria-hidden className="inline-flex gap-1">{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}</span>
      <span className="capitalize">{level}</span>
    </span>
  )
}

export function TryPill({ kind }: { kind: 'independent' | 'guided' }) {
  return <span className="cf-try" data-try={kind}>{kind === 'independent' ? 'Independent' : 'Guided'}</span>
}

export function Callout({ tone = 'info', title, children }: { tone?: 'info' | 'warn' | 'error' | 'ok' | 'plain'; title?: ReactNode; children: ReactNode }) {
  return (
    <div className="cf-notice" data-tone={tone}>
      {title && <b className="cf-notice-title">{title}</b>}
      {children}
    </div>
  )
}

/** Status colour as a CSS variable, for edges and bars that always sit next to the status words. */
export const STATUS_VAR: Record<CompetencyStatus, string> = {
  not_assessed: 'var(--line-strong)',
  needs_development: 'var(--error)',
  developing: 'var(--warn)',
  applying: 'var(--applying)',
  demonstrated: 'var(--ok)',
  needs_reinforcement: 'var(--reinforce)',
}

/** Page title block: optional small context line above, one-sentence summary below, actions on the right. */
/** The page title (2rem, as Learning Analytics), one short summary line, and an optional info popover (`about`) for the longer explanation. */
export function PageHeader({ eyebrow, title, summary, about, aboutLabel = 'About this page', actions }: { eyebrow?: ReactNode; title: ReactNode; summary?: ReactNode; about?: ReactNode; aboutLabel?: string; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-3xl">
        {eyebrow && <div className="mb-1 text-sm text-ink-muted">{eyebrow}</div>}
        <div className="flex items-center gap-1">
          <h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.01em]">{title}</h1>
          {about && (
            <Popover.Root>
              <Popover.Trigger asChild><button className="btn btn-ghost min-h-11 w-11 shrink-0 px-0" aria-label={aboutLabel}><Icon name="info" size={18} /></button></Popover.Trigger>
              <Popover.Portal>
                <Popover.Content sideOffset={4} collisionPadding={16} aria-label={aboutLabel} className="z-[60] w-96 max-w-[calc(100vw-2rem)] space-y-3 rounded-md border border-line-strong bg-surface p-4 text-sm shadow-[var(--shadow-overlay)]">{about}</Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          )}
        </div>
        {summary && <p className="mt-1.5 text-[15px] text-ink-muted">{summary}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

/** A quiet section: title above, content on a surface. Fewer borders than a card with a header bar. */
export function Panel({ title, aside, children, className = '', testId }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; testId?: string }) {
  return (
    <section className={`flex min-w-0 flex-col ${className}`} data-testid={testId}>
      {(title || aside) && (
        <div className="mb-2.5 flex items-baseline justify-between gap-3 px-1">
          {title && <h2 className="text-lg font-semibold leading-tight">{title}</h2>}
          {aside}
        </div>
      )}
      <div className="cf-panel flex-1">{children}</div>
    </section>
  )
}

/** A plain titled section for pages read top to bottom: no box; rows inside use ruled lists (divide-y, border-y). Panel stays for tables and forms. */
export function Section({ title, aside, testId, children }: { title: ReactNode; aside?: ReactNode; testId?: string; children: ReactNode }) {
  return (
    <section className="min-w-0" data-testid={testId}>
      <div className="mb-2 flex items-baseline justify-between gap-4"><h2 className="text-lg font-semibold leading-tight">{title}</h2>{aside}</div>
      {children}
    </section>
  )
}

/** Empty state: one sentence of what will appear, and at most one action. */
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 p-5 text-[15px] text-ink-muted">
      <p>{children}</p>
      {action}
    </div>
  )
}

/** Ring for a real ratio (e.g. 3 of 15 activities). The words are always beside it, never a percentage. */
export function ProgressRing({ value, total, label, size = 36 }: { value: number; total: number; label: string; size?: number }) {
  const r = size / 2 - 3
  const c = 2 * Math.PI * r
  const f = total ? Math.min(1, value / total) : 0
  return (
    <span className="inline-flex items-center gap-2" role="img" aria-label={`${value} of ${total} ${label}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={4} style={{ stroke: 'var(--sunken)' }} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={4} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - f)} style={{ stroke: 'var(--accent)', transition: 'stroke-dashoffset 300ms ease' }} />
      </svg>
      <span className="text-sm text-ink-muted" aria-hidden><b className="font-semibold text-ink">{value}</b> of {total} {label}</span>
    </span>
  )
}

/** One-line lock note; the Why? popover holds the engine's full sentence and the missing skills with their status. */
export function LockNote({ so }: { so: ObjectiveId }) {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const missing = missingPrereqs(model, content, so)
  const short = missing.length ? `Locked, needs ${missing.length} earlier skill${missing.length === 1 ? '' : 's'} first` : 'Locked while progress is paused'
  return (
    <div className="flex items-center gap-1.5 text-sm text-ink-muted">
      <Icon name="lock" size={14} className="shrink-0" />
      <span>{short}</span>
      <Popover.Root>
        <Popover.Trigger asChild><button className="btn btn-ghost btn-sm px-2 text-accent" aria-label={`Why is SO ${so} locked?`}>Why?</button></Popover.Trigger>
        <Popover.Portal>
          <Popover.Content sideOffset={6} className="z-[60] w-80 rounded-md border border-line-strong bg-surface p-3 text-sm shadow-[var(--shadow-overlay)]">
            <p className="mb-2">{lockReason(model, content, so)}</p>
            {missing.length > 0 && (
              <ul className="space-y-1.5">
                {missing.map((p) => (
                  <li key={p} className="flex items-center justify-between gap-2">
                    <span>SO {p} {content.objectives[p]?.title}</span>
                    <StatusPill status={statusOf(model, p)} />
                  </li>
                ))}
              </ul>
            )}
            <Popover.Arrow style={{ fill: 'var(--surface)' }} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}

/** One activity in a list: title, type, state in words, and a recommended marker. Locked rows explain why. */
export function ActivityRow({ title, to, lockedReason, kind, state, recommended, submissions }: {
  title: string; to?: string; lockedReason?: string; kind: string
  state: 'independent' | 'guided' | 'tried' | 'new'; recommended?: boolean; submissions: number
}) {
  const stateText = { independent: 'Passed · independent', guided: 'Passed · with guidance', tried: 'Tried, not passed yet', new: 'Not started' }[state]
  return (
    <li className="flex min-h-[52px] flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5">
      <div className="min-w-0 flex-1">
        {to ? <Link to={to} className="font-medium hover:underline">{title}</Link> : <span className="flex items-center gap-1.5 font-medium text-ink-muted"><Icon name="lock" size={14} className="shrink-0" />{title}</span>}
        <div className="text-sm text-ink-muted">{lockedReason ?? <span className={state === 'independent' || state === 'guided' ? 'text-ok' : ''}>{stateText}</span>}{!lockedReason && submissions > 0 && ` · ${submissions} submission${submissions === 1 ? '' : 's'}`}</div>
      </div>
      <span className="text-sm text-ink-muted">{kind}</span>
      {recommended && <span className="cf-try" data-try="independent">Recommended</span>}
    </li>
  )
}

const REMEDIATION_STEPS = ['Weakness found', 'Quick check', 'Reinforce', 'Resume']
const REMEDIATION_STEP_OF = { confirm: 1, reinforce: 2, integration: 2, resume: 3, slip: 1 } as const

/** Where the student is in remediation: weakness found, quick check, reinforce, resume. */
export function RemediationSteps({ stage }: { stage: string }) {
  const at = REMEDIATION_STEP_OF[stage as keyof typeof REMEDIATION_STEP_OF] ?? 1
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" aria-label="Reinforcement steps">
      {REMEDIATION_STEPS.map((s, i) => (
        <li key={s} className={i === at ? 'font-semibold text-ink' : i < at ? 'text-ink-muted' : 'text-ink-faint'} aria-current={i === at ? 'step' : undefined}>
          {i < at && <Icon name="check" size={14} className="mr-1 inline-block align-[-2px]" />}{s}{i < REMEDIATION_STEPS.length - 1 && <span aria-hidden className="ml-2 text-ink-faint">→</span>}
        </li>
      ))}
    </ol>
  )
}
