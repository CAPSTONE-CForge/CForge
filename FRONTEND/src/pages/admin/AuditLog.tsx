// The admin activity log: who did what to whom, and when. Read-only; the server writes it.
import { useState } from 'react'
import { svc } from '../../state/store'
import type { AuditEntryDTO } from '../../services/api/types'
import { Link, fmtTime } from '../../components/primitives'
import { EmptyState } from '../../components/ui'
import { LoadError } from './parts'
import { useLoad } from './load'
import { Pager } from './Pager'

const ROLE: Record<string, string> = { student: 'Student', admin: 'Admin' }

/** One entry as a sentence; the target links to the user unless the account is gone. */
function What({ e }: { e: AuditEntryDTO }) {
  const who = e.action === 'account_deleted' ? <b className="font-medium">{e.target.label}</b> : <Link to={`/admin/users/${e.target.id}`} className="font-medium text-accent hover:underline">{e.target.label}</Link>
  switch (e.action) {
    case 'role_changed': return <>changed the role of {who} from {ROLE[String(e.before?.role)] ?? e.before?.role} to {ROLE[String(e.after?.role)] ?? e.after?.role}</>
    case 'account_disabled': return <>disabled the account of {who}</>
    case 'account_enabled': return <>enabled the account of {who}</>
    case 'verification_resent': return <>sent {who} a new verification email</>
    case 'password_reset_sent': return <>sent {who} a password reset link</>
    case 'account_deleted': return <>deleted the account of {who}</>
    default: return <>{String(e.action).replace(/_/g, ' ')}: {who}</>
  }
}

export function AuditLog({ targetId, pageSize = 20 }: { targetId?: string; pageSize?: number }) {
  const [page, setPage] = useState(1)
  const { data, error, busy, reload } = useLoad(() => svc().admin.audit({ targetId, page, pageSize }), `${targetId ?? ''}|${page}`)
  if (error && !data) return <div className="p-4"><LoadError error={error} retry={reload} /></div>
  if (!data) return <div className="h-24 animate-pulse bg-sunken motion-reduce:animate-none" role="status" aria-label="Loading" />
  if (!data.items.length) return <EmptyState>No admin actions yet. Each action on a user appears here, with who took it and when.</EmptyState>
  return (
    <div data-testid="audit-log" aria-busy={busy}>
      <ul className="divide-y divide-line">
        {data.items.map((e) => (
          <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 py-3 text-[15px]">
            <span><b className="font-medium">{e.actor.displayName}</b> <What e={e} /></span>
            <span className="whitespace-nowrap text-sm text-ink-muted">{fmtTime(e.ts)}</span>
          </li>
        ))}
      </ul>
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} busy={busy} what="entries" />
    </div>
  )
}
