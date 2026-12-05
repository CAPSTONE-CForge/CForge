// Users: a server-searched, filtered and paged table, and the admin activity log.
import { useEffect, useState } from 'react'
import { svc } from '../../state/store'
import { STATUS_LABEL } from '../../adaptive'
import type { AdminUserDTO, AdminUserQuery, Role } from '../../services/api/types'
import { Link, fmtTime } from '../../components/primitives'
import { EmptyState, PageHeader, Panel, STATUS_VAR } from '../../components/ui'
import { STATUS_ORDER } from '../Dashboard'
import { LoadError } from './parts'
import { useLoad } from './load'
import { Pager } from './Pager'
import { AuditLog } from './AuditLog'

const PAGE_SIZE = 20
type Filters = { role: '' | Role; verified: '' | 'yes' | 'no'; disabled: '' | 'yes' | 'no' }
const NO_FILTERS: Filters = { role: '', verified: '', disabled: '' }

/** "7 of 23 at Applying Independently or higher", with a small bar of all six statuses. */
export function StatusSummary({ counts }: { counts: AdminUserDTO['statusSummary'] }) {
  const total = STATUS_ORDER.reduce((t, s) => t + (counts[s] ?? 0), 0)
  const high = (counts.applying ?? 0) + (counts.demonstrated ?? 0)
  return (
    <span className="block min-w-[10rem]">
      <span className="flex h-1.5 w-28 overflow-hidden rounded-full bg-sunken" aria-hidden title={STATUS_ORDER.map((s) => `${STATUS_LABEL[s]}: ${counts[s] ?? 0}`).join(', ')}>
        {STATUS_ORDER.map((s) => (counts[s] ? <span key={s} style={{ width: `${(counts[s] / Math.max(1, total)) * 100}%`, background: STATUS_VAR[s] }} /> : null))}
      </span>
      <span className="mt-1 block text-sm text-ink-muted">{high} of {total} at Applying or higher{counts.needs_reinforcement ? `, ${counts.needs_reinforcement} Needs Reinforcement` : ''}</span>
    </span>
  )
}

function UserTable() {
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [f, setF] = useState<Filters>(NO_FILTERS)
  const [page, setPage] = useState(1)
  // search after a short pause in typing, from the first page
  useEffect(() => { const t = setTimeout(() => { setQ(text.trim()); setPage(1) }, 300); return () => clearTimeout(t) }, [text])
  const query: AdminUserQuery = {
    q: q || undefined,
    role: f.role || undefined,
    verified: f.verified ? f.verified === 'yes' : undefined,
    disabled: f.disabled ? f.disabled === 'yes' : undefined,
    page,
    pageSize: PAGE_SIZE,
  }
  const { data, error, busy, reload } = useLoad(() => svc().admin.users(query), JSON.stringify(query))
  const filtered = !!(q || f.role || f.verified || f.disabled)
  const pick = (patch: Partial<Filters>) => { setF((x) => ({ ...x, ...patch })); setPage(1) }
  const clear = () => { setText(''); setQ(''); setF(NO_FILTERS); setPage(1) }
  return (
    <>
      <div className="flex flex-wrap items-end gap-4 border-b border-line p-5" role="search" aria-label="Find users">
        <label className="block min-w-[14rem] flex-1"><span className="label">Search users</span>
          <input className="input mt-1" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name or email" />
        </label>
        <label className="block"><span className="label">Role</span>
          <select className="input mt-1" value={f.role} onChange={(e) => pick({ role: e.target.value as Filters['role'] })}>
            <option value="">All roles</option><option value="student">Students</option><option value="admin">Admins</option>
          </select>
        </label>
        <label className="block"><span className="label">Email</span>
          <select className="input mt-1" value={f.verified} onChange={(e) => pick({ verified: e.target.value as Filters['verified'] })}>
            <option value="">Any</option><option value="yes">Verified</option><option value="no">Not verified</option>
          </select>
        </label>
        <label className="block"><span className="label">Account</span>
          <select className="input mt-1" value={f.disabled} onChange={(e) => pick({ disabled: e.target.value as Filters['disabled'] })}>
            <option value="">Any</option><option value="no">Enabled</option><option value="yes">Disabled</option>
          </select>
        </label>
      </div>
      {error && !data ? <div className="p-5"><LoadError error={error} retry={reload} /></div>
        : !data ? <div className="h-48 animate-pulse bg-sunken motion-reduce:animate-none" role="status" aria-label="Loading users" />
        : !data.items.length ? (
          filtered
            ? <EmptyState action={<button className="btn btn-outline" onClick={clear}>Clear search and filters</button>}>No users match this search and these filters.</EmptyState>
            : <EmptyState>No users yet. Accounts appear here as soon as someone signs up.</EmptyState>
        ) : (
          <div aria-busy={busy}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm" data-testid="user-table">
                <thead><tr className="border-b border-line text-left text-ink-muted"><th className="px-5 py-2 font-medium">Name</th><th className="py-2 pr-4 font-medium">Email</th><th className="py-2 pr-4 font-medium">Role</th><th className="py-2 pr-4 font-medium">Verified</th><th className="py-2 pr-4 font-medium">Status summary</th><th className="py-2 pr-5 font-medium">Last active</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {data.items.map((u) => (
                    <tr key={u.id}>
                      <td className="whitespace-nowrap px-5 py-2.5 text-[15px]"><Link to={`/admin/users/${u.id}`} className="font-medium text-accent hover:underline">{u.displayName}</Link>{u.disabled && <span className="ml-2 text-sm text-ink-muted">Disabled</span>}</td>
                      <td className="py-2.5 pr-4">{u.email}</td>
                      <td className="py-2.5 pr-4">{u.role === 'admin' ? 'Admin' : 'Student'}</td>
                      <td className="py-2.5 pr-4">{u.emailVerified ? 'Yes' : 'No'}</td>
                      <td className="py-2.5 pr-4"><StatusSummary counts={u.statusSummary} /></td>
                      <td className="whitespace-nowrap py-2.5 pr-5 text-ink-muted">{u.lastActiveAt ? fmtTime(u.lastActiveAt) : 'Never'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} busy={busy} what="users" />
          </div>
        )}
    </>
  )
}

export default function AdminUsers() {
  const [tab, setTab] = useState<'users' | 'log'>('users')
  return (
    <div className="space-y-6">
      <PageHeader title="Users" summary="Every account in CForge. Open a user to see their progress or to change their account." />
      <div className="flex border-b border-line" role="tablist" aria-label="Users">
        {(['users', 'log'] as const).map((t) => (
          <button key={t} role="tab" id={`tab-${t}`} aria-controls={`panel-${t}`} aria-selected={tab === t} onClick={() => setTab(t)} className={`-mb-px min-h-[44px] border-b-2 px-4 text-[15px] font-medium transition-colors ${tab === t ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:text-ink'}`}>{t === 'users' ? 'Users' : 'Activity log'}</button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        <Panel>{tab === 'users' ? <UserTable /> : <AuditLog />}</Panel>
      </div>
    </div>
  )
}
