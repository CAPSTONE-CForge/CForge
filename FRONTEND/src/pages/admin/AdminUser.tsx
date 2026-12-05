// One user: progress per module, recent attempts, hints used, the account actions and that user's activity log.
import { useState } from 'react'
import { toast } from 'sonner'
import { getState, svc, useApp } from '../../state/store'
import type { AdminUserDetailDTO, ModuleId, ResendResult } from '../../services/api/types'
import { askConfirm } from '../../components/confirm'
import { Modal, fmtTime, navigate } from '../../components/primitives'
import { EmptyState, PageHeader, Panel, StatusPill } from '../../components/ui'
import { Stat } from '../Dashboard'
import { LoadError, Skeleton } from './parts'
import { adminMessage, useLoad } from './load'
import { blocks } from './guards'
import { AuditLog } from './AuditLog'

/** A button that may be blocked: then it is disabled and says why, right under it. */
function Action({ id, label, reason, onClick, busy, danger }: { id: string; label: string; reason?: string; onClick: () => void; busy: boolean; danger?: boolean }) {
  return (
    <div className="space-y-1">
      <button className={`btn ${danger ? 'btn-danger' : 'btn-outline'} w-full justify-center sm:w-auto`} onClick={onClick} disabled={busy || !!reason} aria-describedby={reason ? `${id}-why` : undefined} data-testid={`action-${id}`}>{label}</button>
      {reason && <p id={`${id}-why`} className="text-sm text-ink-muted">{reason}</p>}
    </div>
  )
}

function DeleteDialog({ user, onClose, onDeleted }: { user: AdminUserDetailDTO; onClose: () => void; onDeleted: () => void }) {
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const match = typed.trim().toLowerCase() === user.email.toLowerCase()
  const go = async () => {
    setBusy(true); setErr('')
    try { await svc().admin.deleteUser(user.id, typed.trim()); onDeleted() } catch (e) { setErr(adminMessage(e)) } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={busy ? undefined : onClose} title="Delete account">
      <div className="space-y-4">
        <p className="text-[15px]">This deletes the account of <b className="font-medium">{user.displayName}</b> and all of their progress. It cannot be undone. To disable the account instead, close this and use Disable account.</p>
        <label className="block"><span className="label">Type {user.email} to confirm</span>
          <input className="input mt-1" value={typed} onChange={(e) => { setTyped(e.target.value); setErr('') }} autoComplete="off" spellCheck={false} />
        </label>
        {err && <p role="alert" className="text-sm text-error">{err}</p>}
        <div className="flex justify-end gap-2">
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-danger" onClick={go} disabled={!match || busy}>{busy ? 'Deleting…' : 'Delete account'}</button>
        </div>
      </div>
    </Modal>
  )
}

export default function AdminUser({ id }: { id: string }) {
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const { data: u, error, reload } = useLoad(() => svc().admin.user(id), id)
  const [busy, setBusy] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [logKey, setLogKey] = useState(0)
  if (error && !u) return <LoadError error={error} retry={reload} />
  if (!u) return <Skeleton />

  const me = getState().student?.id ?? ''
  const why = blocks(u, me, u.admins)
  const done = () => { reload(); setLogKey((k) => k + 1) }
  /** Runs one action; the server's refusal (409, 422, 429) is shown as it says, anything else as a fixed message. */
  const run = async (key: string, act: () => Promise<unknown>, ok: string) => {
    setBusy(key)
    try { await act(); toast.success(ok); done() } catch (e) { toast.error(adminMessage(e)) } finally { setBusy('') }
  }
  const email = async (key: string, send: () => Promise<ResendResult>, ok: string) => {
    setBusy(key)
    try {
      const r = await send()
      if (r.status === 'rate_limited') toast.error(`Wait ${r.retryAfterSec} seconds before sending another email to this user.`)
      else { toast.success(ok); done() }
    } catch (e) { toast.error(adminMessage(e)) } finally { setBusy('') }
  }
  const disable = async () => {
    if (u.disabled) return run('disable', () => svc().admin.setDisabled(u.id, false), `${u.displayName} can sign in again.`)
    if (await askConfirm(`Disable the account of ${u.displayName}? They are signed out at once and cannot sign in until an admin enables the account again. Their progress is kept.`, 'Disable account')) {
      await run('disable', () => svc().admin.setDisabled(u.id, true), `${u.displayName}'s account is disabled.`)
    }
  }
  const role = async () => {
    const toAdmin = u.role !== 'admin'
    const msg = toAdmin
      ? `Make ${u.displayName} an admin? Admins can see every student's progress and change other users' accounts and roles.`
      : `Remove the admin role of ${u.displayName}? They keep their account and become a student.`
    if (await askConfirm(msg, toAdmin ? 'Make admin' : 'Remove admin role')) {
      await run('role', () => svc().admin.setRole(u.id, toAdmin ? 'admin' : 'student'), toAdmin ? `${u.displayName} is now an admin.` : `${u.displayName} is now a student.`)
    }
  }

  const modules = catalog.modules.map((m) => ({ m, rows: u.objectives.filter((o) => content.objectives[o.objective]?.module === (m.id as ModuleId)) }))
  const high = u.objectives.filter((o) => o.status === 'applying' || o.status === 'demonstrated').length
  return (
    <div className="space-y-8">
      {u && error ? <LoadError error={error} retry={reload} /> : null}
      <PageHeader
        title={u.displayName}
        summary={<>{u.email} · {u.role === 'admin' ? 'Admin' : 'Student'} · {u.emailVerified ? 'Email verified' : 'Email not verified'} · {u.disabled ? 'Account disabled' : 'Account enabled'}</>}
      />
      <section aria-label="Overview" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Objectives at Applying or higher" value={`${high} of ${u.objectives.length}`} />
        <Stat label="Hints used" value={String(u.hintsUsed)} sub="hint requests in total" testId="hints-used" />
        <Stat label="Last active" value={u.lastActiveAt ? fmtTime(u.lastActiveAt) : 'Never'} />
        <Stat label="Joined" value={fmtTime(u.createdAt)} />
      </section>

      <Panel title="Account actions" testId="account-actions">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:flex-wrap sm:items-start">
          {!u.emailVerified && <Action id="resend" label="Resend verification email" busy={!!busy} onClick={() => email('resend', () => svc().admin.resendVerification(u.id), `A new verification email was sent to ${u.email}.`)} />}
          <Action id="reset" label="Send password reset link" busy={!!busy} onClick={() => email('reset', () => svc().admin.sendPasswordReset(u.id), `A password reset link was sent to ${u.email}.`)} />
          <Action id="disable" label={u.disabled ? 'Enable account' : 'Disable account'} reason={why.disable} busy={!!busy} onClick={disable} />
          <Action id="role" label={u.role === 'admin' ? 'Remove admin role' : 'Make admin'} reason={why.role} busy={!!busy} onClick={role} />
          {u.hardDeleteAvailable && <Action id="delete" label="Delete account" reason={why.delete} busy={!!busy} danger onClick={() => setDeleting(true)} />}
        </div>
      </Panel>
      {deleting && <DeleteDialog user={u} onClose={() => setDeleting(false)} onDeleted={() => { toast.success(`${u.displayName}'s account was deleted.`); navigate('/admin/users') }} />}

      <section aria-label="Progress per module" className="grid gap-6 lg:grid-cols-3">
        {modules.map(({ m, rows }) => (
          <Panel key={m.id} title={m.title} aside={<span className="text-sm text-ink-muted">{rows.filter((o) => o.status === 'applying' || o.status === 'demonstrated').length} of {rows.length}</span>}>
            <ul className="divide-y divide-line">
              {rows.map((o) => (
                <li key={o.objective} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <span className="min-w-0 text-[15px]"><span className="code text-ink-muted">{o.objective}</span> {content.objectives[o.objective]?.title}</span>
                  <StatusPill status={o.status} />
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </section>

      <Panel title="Recent attempts" aside={<span className="text-sm text-ink-muted">newest first, up to 20</span>}>
        {u.recentAttempts.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="recent-attempts">
              <thead><tr className="border-b border-line text-left text-ink-muted"><th className="px-5 py-2 font-medium">When</th><th className="py-2 pr-4 font-medium">Activity</th><th className="py-2 pr-4 font-medium">Result</th><th className="py-2 pr-5 font-medium">Highest hint</th></tr></thead>
              <tbody className="divide-y divide-line">
                {u.recentAttempts.map((a, i) => (
                  <tr key={`${a.ts}|${i}`}>
                    <td className="whitespace-nowrap px-5 py-2 text-ink-muted">{fmtTime(a.ts)}</td>
                    <td className="py-2 pr-4"><span className="text-[15px]">{content.activities[a.activityId]?.title ?? a.activityId}</span> <span className="code text-ink-muted">{a.activityId}</span></td>
                    <td className="py-2 pr-4">{a.passed ? (a.independent ? 'Passed, independent' : 'Passed, guided') : 'Not yet'}</td>
                    <td className="py-2 pr-5">{a.hintsUsed ? `Level ${a.hintsUsed}` : 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState>No submissions yet.</EmptyState>}
      </Panel>

      <Panel title="Activity log" aside={<span className="text-sm text-ink-muted">admin actions on this user</span>}>
        <AuditLog key={logKey} targetId={u.id} pageSize={10} />
      </Panel>
    </div>
  )
}
