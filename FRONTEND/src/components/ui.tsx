// New design-system components (tokens in src/styles/tokens.css). Pages migrate to these one at a time.
import type { ReactNode } from 'react'
import type { CompetencyStatus, Difficulty } from '../services/api/types'
import { STATUS_LABEL } from '../adaptive'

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
      {title && <b>{title}</b>}
      {children}
    </div>
  )
}
