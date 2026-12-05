import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { askConfirm } from '../components/confirm'
import { Callout, PageHeader } from '../components/ui'
import type { AdminOverviewDTO, AdminPageDTO, AdminRecordDTO, AdminRecordKind, AdminStudentDTO, AdminStudentDetailDTO } from '../services/api/types'
import { svc } from '../state/store'

const PAGE_SIZE = 25
const RECORD_KINDS: { id: AdminRecordKind; label: string }[] = [
  { id: 'progress', label: 'Progress' },
  { id: 'formal', label: 'Formal assessment' },
  { id: 'ai', label: 'AI interactions' },
]

function message(error: unknown) {
  return error instanceof Error ? error.message : 'The request could not be completed.'
}

function date(value?: string) {
  return value ? new Date(value).toLocaleString() : '—'
}

function csvCell(value: string | number | boolean) {
  const text = String(value)
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safe.replaceAll('"', '""')}"`
}

export default function AdminPage() {
  const admin = svc().admin
  const [overview, setOverview] = useState<AdminOverviewDTO | null>(null)
  const [accounts, setAccounts] = useState<AdminPageDTO<AdminStudentDTO> | null>(null)
  const [search, setSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState('')
  const [detail, setDetail] = useState<AdminStudentDetailDTO | null>(null)
  const [recordKind, setRecordKind] = useState<AdminRecordKind>('progress')
  const [recordPage, setRecordPage] = useState(1)
  const [records, setRecords] = useState<AdminPageDTO<AdminRecordDTO> | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([
      admin.overview(),
      admin.students(appliedSearch, page, PAGE_SIZE),
    ]).then(([nextOverview, nextAccounts]) => {
      if (!active) return
      setOverview(nextOverview)
      setAccounts(nextAccounts)
      setError('')
    }).catch((cause: unknown) => {
      if (active) setError(message(cause))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [admin, appliedSearch, page, reloadKey])

  useEffect(() => {
    if (!selectedId) return
    let active = true
    Promise.allSettled([
      admin.student(selectedId),
      admin.records(selectedId, recordKind, recordPage, PAGE_SIZE),
    ]).then(([detailResult, recordsResult]) => {
      if (!active) return
      if (detailResult.status === 'fulfilled') setDetail(detailResult.value)
      else setDetail(null)
      if (recordsResult.status === 'fulfilled') setRecords(recordsResult.value)
      else setRecords(null)
      const failure = detailResult.status === 'rejected' ? detailResult.reason : recordsResult.status === 'rejected' ? recordsResult.reason : null
      setError(failure ? message(failure) : '')
    }).finally(() => {
      if (active) setDetailLoading(false)
    })
    return () => { active = false }
  }, [admin, selectedId, recordKind, recordPage, reloadKey])

  const refresh = (reloadDetail = true) => {
    setLoading(true)
    if (reloadDetail && selectedId) setDetailLoading(true)
    setReloadKey((key) => key + 1)
  }
  const submitSearch = (event: FormEvent) => {
    event.preventDefault()
    const nextSearch = search.trim()
    if (appliedSearch === nextSearch && page === 1) {
      refresh()
      return
    }
    setLoading(true)
    setPage(1)
    setAppliedSearch(nextSearch)
  }
  const changePage = (nextPage: number) => {
    if (nextPage === page) return
    setLoading(true)
    setPage(nextPage)
  }
  const selectAccount = (id: string) => {
    if (id !== selectedId || recordKind !== 'progress' || recordPage !== 1) setDetailLoading(true)
    setSelectedId(id)
    setRecordKind('progress')
    setRecordPage(1)
  }
  const selectRecordKind = (kind: AdminRecordKind) => {
    if (kind === recordKind && recordPage === 1) return
    setDetailLoading(true)
    setRecordKind(kind)
    setRecordPage(1)
  }
  const changeRecordPage = (nextPage: number) => {
    if (nextPage === recordPage) return
    setDetailLoading(true)
    setRecordPage(nextPage)
  }
  const exportVisible = () => {
    if (!accounts?.items.length) return
    const headings = ['Name', 'Email', 'Created', 'Verified', 'Disabled', 'Progress events', 'Last activity']
    const lines = accounts.items.map((row) => [
      row.displayName, row.email, row.createdAt, row.emailVerified, row.disabled, row.progressEvents, row.lastActivity ?? '',
    ].map(csvCell).join(','))
    const blob = new Blob([[headings.map(csvCell).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'cforge-accounts.csv'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const runAction = async (action: 'disable' | 'restore' | 'reset' | 'delete') => {
    if (!detail) return
    const prompts = {
      disable: `Disable ${detail.email}? Their current sessions will be revoked and they will not be able to sign in.`,
      restore: `Restore ${detail.email}'s account so they can sign in again?`,
      reset: `Reset ${detail.displayName}'s learning progress? Earlier progress will be archived, drafts cleared, and formal/AI records retained.`,
      delete: `Permanently delete ${detail.email}'s account and ordinary learning data? This cannot be undone.`,
    }
    if (!(await askConfirm(prompts[action]))) return
    setBusy(true)
    setError('')
    try {
      if (action === 'disable' || action === 'restore') {
        await admin.setDisabled(detail.id, action === 'disable')
        toast.success(action === 'disable' ? 'Account disabled' : 'Account restored')
      } else if (action === 'reset') {
        await admin.resetProgress(detail.id)
        toast.success('Learning progress reset')
      } else {
        await admin.deleteStudent(detail.id)
        setSelectedId('')
        setDetail(null)
        setRecords(null)
        setDetailLoading(false)
        toast.success('Account deleted')
        refresh(false)
        return
      }
      refresh()
    } catch (cause) {
      const text = message(cause)
      setError(text)
      toast.error('Admin action failed', { description: text })
    } finally {
      setBusy(false)
    }
  }

  const recordPages = records ? Math.max(1, Math.ceil(records.total / records.pageSize)) : 1
  const protectedRecordCount = detail ? detail.formalRecords + detail.formalSessions + detail.aiInteractions : 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin dashboard"
        summary="Review CForge accounts and stored learning records. All data is loaded through the CForge backend."
        actions={<button className="btn btn-outline btn-sm" onClick={() => refresh()} disabled={loading || busy}>Refresh</button>}
      />

      {error && <Callout tone="error" title="Admin request failed">{error}</Callout>}

      {overview && (
        <section aria-label="Account overview" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['Accounts', overview.accounts],
            ['Verified', overview.verified],
            ['Disabled', overview.disabled],
            ['Created in 7 days', overview.created_last_7_days],
          ].map(([label, value]) => (
            <div key={label} className="card p-4">
              <p className="text-sm text-ink-muted">{label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
            </div>
          ))}
        </section>
      )}

      {overview && (!overview.formalRecordsAvailable || !overview.aiRecordsAvailable) && (
        <Callout tone="warn" title="Some record sources are not configured">
          {!overview.formalRecordsAvailable && <span>Formal assessment tables are unavailable. </span>}
          {!overview.aiRecordsAvailable && <span>AI interaction records are unavailable. </span>}
          Apply the admin and relevant research migrations before relying on these views.
        </Callout>
      )}

      <section className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(22rem,1fr)]">
        <div className="card min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-3">
            <div>
              <h2 className="text-base font-semibold">Accounts</h2>
              <p className="text-sm text-ink-muted">{accounts?.total ?? 0} matching accounts</p>
            </div>
            <button className="btn btn-outline btn-sm" onClick={exportVisible} disabled={!accounts?.items.length}>
              Export visible rows (CSV)
            </button>
          </div>
          <form onSubmit={submitSearch} className="flex gap-2 border-b border-line p-4">
            <label className="sr-only" htmlFor="admin-search">Search accounts</label>
            <input id="admin-search" className="input min-w-0 flex-1" value={search} maxLength={200} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or email" />
            <button className="btn btn-primary btn-sm" type="submit">Search</button>
          </form>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[42rem] text-left text-sm">
              <thead className="bg-sunken text-xs text-ink-muted">
                <tr><th className="px-4 py-2 font-medium">Account</th><th className="px-4 py-2 font-medium">Status</th><th className="px-4 py-2 font-medium">Progress</th><th className="px-4 py-2 font-medium">Last activity</th><th className="px-4 py-2"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {accounts?.items.map((account) => (
                  <tr key={account.id} className={selectedId === account.id ? 'bg-accent-soft/50' : ''}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{account.displayName}</div>
                      <div className="text-xs text-ink-muted">{account.email}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{account.emailVerified ? 'Verified' : 'Unverified'}</div>
                      <div className={account.disabled ? 'text-error' : 'text-ink-muted'}>{account.disabled ? 'Disabled' : 'Active'}</div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{account.progressEvents}</td>
                    <td className="px-4 py-3 text-xs text-ink-muted">{date(account.lastActivity)}</td>
                    <td className="px-4 py-3 text-right">
                      <button className="btn btn-outline btn-sm" onClick={() => selectAccount(account.id)}>View</button>
                    </td>
                  </tr>
                ))}
                {!loading && accounts?.items.length === 0 && (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-ink-muted">No accounts match this search.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
            <span className="text-ink-muted">Page {accounts?.page ?? page} of {accounts ? Math.max(1, Math.ceil(accounts.total / accounts.pageSize)) : 1}</span>
            <div className="flex gap-2">
              <button className="btn btn-outline btn-sm" onClick={() => changePage(Math.max(1, page - 1))} disabled={page <= 1 || loading}>Previous</button>
              <button className="btn btn-outline btn-sm" onClick={() => changePage(page + 1)} disabled={!accounts || page >= Math.ceil(accounts.total / accounts.pageSize) || loading}>Next</button>
            </div>
          </div>
        </div>

        <section className="card min-w-0" aria-label="Selected account details">
          <div className="border-b border-line px-4 py-3">
            <h2 className="text-base font-semibold">Account details</h2>
            <p className="text-sm text-ink-muted">{detail?.email ?? 'Select an account to view its data.'}</p>
          </div>
          {detailLoading && <p className="p-4 text-sm text-ink-muted" role="status">Loading account records…</p>}
          {!detailLoading && detail && (
            <div className="space-y-4 p-4">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-ink-muted">Created</dt><dd>{date(detail.createdAt)}</dd>
                <dt className="text-ink-muted">Email</dt><dd>{detail.emailVerified ? 'Verified' : 'Unverified'}</dd>
                <dt className="text-ink-muted">Account</dt><dd>{detail.disabled ? 'Disabled' : 'Active'}</dd>
                <dt className="text-ink-muted">Progress events</dt><dd>{detail.progressEvents}</dd>
                <dt className="text-ink-muted">Evaluations / drafts</dt><dd>{detail.evaluations} / {detail.drafts}</dd>
                <dt className="text-ink-muted">Formal records / sessions</dt><dd>{detail.formalRecords} / {detail.formalSessions}</dd>
                <dt className="text-ink-muted">AI interactions</dt><dd>{detail.aiInteractions}</dd>
              </dl>
              <div className="flex flex-wrap gap-2 border-y border-line py-3">
                <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => void runAction(detail.disabled ? 'restore' : 'disable')}>
                  {detail.disabled ? 'Restore account' : 'Disable account'}
                </button>
                <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => void runAction('reset')}>Reset progress</button>
                <button className="btn btn-danger btn-sm" disabled={busy || protectedRecordCount > 0} title={protectedRecordCount > 0 ? 'Accounts with formal or AI records cannot be deleted.' : undefined} onClick={() => void runAction('delete')}>Delete account</button>
              </div>
              <p className="text-xs text-ink-muted">Formal assessment and AI research records are retained and cannot be edited or deleted. Account deletion is blocked when either record type exists.</p>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Stored records</h3>
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Record type">
                    {RECORD_KINDS.map((kind) => (
                      <button key={kind.id} className="btn btn-ghost btn-sm" aria-pressed={recordKind === kind.id} onClick={() => selectRecordKind(kind.id)}>{kind.label}</button>
                    ))}
                  </div>
                </div>
                {records && (
                  <>
                    <p className="mt-1 text-xs text-ink-muted">{records.total} records</p>
                    {records.items.length ? (
                      <ol className="mt-2 max-h-[28rem] space-y-2 overflow-auto">
                        {records.items.map((record, index) => (
                          <li key={String(record.id ?? index)} className="rounded border border-line bg-sunken p-2">
                            <pre className="whitespace-pre-wrap break-words text-xs">{JSON.stringify(record, null, 2)}</pre>
                          </li>
                        ))}
                      </ol>
                    ) : <p className="mt-3 text-sm text-ink-muted">No records in this category.</p>}
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="text-ink-muted">Page {records.page} of {recordPages}</span>
                      <div className="flex gap-2">
                        <button className="btn btn-outline btn-sm" onClick={() => changeRecordPage(Math.max(1, recordPage - 1))} disabled={recordPage <= 1 || detailLoading}>Previous</button>
                        <button className="btn btn-outline btn-sm" onClick={() => changeRecordPage(recordPage + 1)} disabled={recordPage >= recordPages || detailLoading}>Next</button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </section>
      </section>
    </div>
  )
}
