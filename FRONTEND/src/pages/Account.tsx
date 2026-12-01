// Password and profile: forgot password and the reset link,
// and the name and password editors in Settings → Profile.
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { resetPassword, svc, updateName } from '../state/store'
import { isServiceError } from '../services/errors'
import { navigate } from '../components/primitives'
import { Callout } from '../components/ui'
import { AuthFrame } from './Auth'
import { Card } from './Verify'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const wait = (sec: number) => (sec > 60 ? `${Math.ceil(sec / 60)} minute${Math.ceil(sec / 60) === 1 ? '' : 's'}` : `${sec} seconds`)
/** Problems with a new password and its confirmation, shared by sign-up, reset and change password. */
function newPasswordProblems(pw: string, confirm: string) {
  return { pw: pw.length < 8 ? 'Use at least 8 characters.' : '', confirm: confirm !== pw ? 'Enter the same password again.' : '' }
}

export function PasswordField({ id, label, value, onChange, onBlur, error, show, autoComplete, autoFocus }: {
  id: string; label: string; value: string; onChange: (v: string) => void; onBlur?: () => void; error?: string; show: boolean; autoComplete: string; autoFocus?: boolean
}) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} className="input mt-1" type={show ? 'text' : 'password'} value={value} autoFocus={autoFocus} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} />
      {error && <p id={`${id}-err`} className="mt-1 text-sm text-error">{error}</p>}
    </div>
  )
}

function ShowPasswords({ show, setShow }: { show: boolean; setShow: (v: boolean) => void }) {
  return <label className="flex min-h-[32px] items-center gap-2 text-sm text-ink-muted"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords</label>
}

/** #/forgot-password */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState('')
  const [err, setErr] = useState('')
  const problem = EMAIL.test(email.trim()) ? '' : 'Enter your email address, for example name@example.com.'
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setTouched(true); setErr('')
    if (problem) return
    setBusy(true)
    try {
      const r = await svc().auth.requestPasswordReset(email.trim())
      if (r.status === 'ok') setSentTo(email.trim().toLowerCase())
      else setErr(`You have asked for several emails. You can ask again in ${wait(r.retryAfterSec)}.`)
    } catch (x) { setErr(message(x)) } finally { setBusy(false) }
  }
  return (
    <AuthFrame>
      <Card icon="mail" title="Reset your password">
        {sentTo ? (
          <>
            <p className="text-[15px] text-ink-muted" role="status">If an account uses <b className="font-medium text-ink">{sentTo}</b>, we sent it a link to choose a new password. Open the newest email; each link works once.</p>
            <button className="btn btn-outline min-h-[44px] w-full" onClick={() => navigate('/sign-in')}>Back to sign in</button>
          </>
        ) : (
          <>
            <p className="text-[15px] text-ink-muted">Enter the email you use for CForge. We will send you a link to choose a new password.</p>
            <form onSubmit={submit} noValidate className="space-y-4">
              <label className="block"><span className="label">Email</span>
                <input className="input mt-1" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} onBlur={() => setTouched(true)} aria-invalid={touched && !!problem} aria-describedby={touched && problem ? 'forgot-email-err' : undefined} />
                {touched && problem && <p id="forgot-email-err" className="mt-1 text-sm text-error">{problem}</p>}
              </label>
              {err && <div role="alert"><Callout tone="error">{err}</Callout></div>}
              <button type="submit" className="btn btn-primary min-h-[44px] w-full" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
            </form>
            <button className="text-sm font-medium text-accent hover:underline" onClick={() => navigate('/sign-in')}>Back to sign in</button>
          </>
        )}
      </Card>
    </AuthFrame>
  )
}

const LINK_STATE = {
  invalid: { title: 'Link not valid', text: 'This link does not work. It may be incomplete, already used, or replaced by a newer link.' },
  expired: { title: 'Link expired', text: 'This link has expired. Ask for a new one.' },
}

/** #/reset-password?token=… */
export function ResetPasswordPage({ token }: { token: string }) {
  const [pw, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [touched, setTouched] = useState<{ pw?: boolean; confirm?: boolean }>({})
  const [busy, setBusy] = useState(false)
  const [state, setState] = useState<'form' | 'invalid' | 'expired'>(token ? 'form' : 'invalid')
  const [err, setErr] = useState('')
  const problems = newPasswordProblems(pw, confirm)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setTouched({ pw: true, confirm: true }); setErr('')
    if (problems.pw || problems.confirm) return
    setBusy(true)
    try {
      const r = await resetPassword(token, pw)
      if (r === 'signed_in') { navigate('/'); toast.success('Password changed. You are signed in.') }
      else if (r === 'sign_in') navigate('/') // signed out: the sign-in page says the password changed
      else setState(r)
    } catch (x) { setErr(message(x)) } finally { setBusy(false) }
  }
  if (state !== 'form') {
    const v = LINK_STATE[state]
    return (
      <AuthFrame>
        <Card icon={state === 'expired' ? 'info' : 'close'} title={v.title}>
          <p className="text-[15px] text-ink-muted" role="status">{v.text}</p>
          <button className="btn btn-primary min-h-[44px] w-full" onClick={() => navigate('/forgot-password')}>Ask for a new link</button>
        </Card>
      </AuthFrame>
    )
  }
  return (
    <AuthFrame>
      <Card icon="mail" title="Choose a new password">
        <form onSubmit={submit} noValidate className="space-y-4">
          <PasswordField id="reset-pw" label="New password" value={pw} onChange={(v) => { setPw(v); setErr('') }} onBlur={() => setTouched((t) => ({ ...t, pw: true }))} error={touched.pw ? problems.pw : ''} show={show} autoComplete="new-password" autoFocus />
          <PasswordField id="reset-confirm" label="Confirm new password" value={confirm} onChange={(v) => { setConfirm(v); setErr('') }} onBlur={() => setTouched((t) => ({ ...t, confirm: true }))} error={touched.confirm ? problems.confirm : ''} show={show} autoComplete="new-password" />
          <ShowPasswords show={show} setShow={setShow} />
          {err && <div role="alert"><Callout tone="error">{err}</Callout></div>}
          <button type="submit" className="btn btn-primary min-h-[44px] w-full" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        </form>
      </Card>
    </AuthFrame>
  )
}

/** Settings → Profile: the name, renamed in place. */
export function NameEditor({ name }: { name: string }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(name)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const problem = !value.trim() ? 'Enter your name.' : value.trim().length > 60 ? 'Use at most 60 characters.' : ''
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (problem) { setErr(problem); return }
    setBusy(true)
    try { await updateName(value.trim()); setEditing(false); toast.success('Name saved') } catch (x) { setErr(message(x)) } finally { setBusy(false) }
  }
  if (!editing) {
    return <span className="flex flex-wrap items-center gap-x-3 gap-y-1">{name}<button className="text-sm font-medium text-accent hover:underline" onClick={() => { setValue(name); setErr(''); setEditing(true) }}>Edit name</button></span>
  }
  return (
    <form onSubmit={save} noValidate className="flex flex-wrap items-start gap-2" onKeyDown={(e) => { if (e.key === 'Escape') setEditing(false) }}>
      <label htmlFor="profile-name" className="sr-only">Name</label>
      <input id="profile-name" className="input max-w-xs" value={value} autoFocus autoComplete="name" onChange={(e) => { setValue(e.target.value); setErr('') }} aria-invalid={!!err} aria-describedby={err ? 'profile-name-err' : undefined} />
      <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Save name'}</button>
      <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
      {err && <p id="profile-name-err" className="w-full text-sm text-error">{err}</p>}
    </form>
  )
}

/** Settings → Profile: change password (needs the current one). */
export function ChangePassword() {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [pw, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [touched, setTouched] = useState<{ current?: boolean; pw?: boolean; confirm?: boolean }>({})
  const [wrong, setWrong] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const problems = { current: current ? '' : 'Enter your current password.', ...newPasswordProblems(pw, confirm) }
  const close = () => { setOpen(false); setCurrent(''); setPw(''); setConfirm(''); setTouched({}); setWrong(''); setErr('') }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setTouched({ current: true, pw: true, confirm: true }); setErr(''); setWrong('')
    if (problems.current || problems.pw || problems.confirm) return
    setBusy(true)
    try {
      await svc().auth.changePassword(current, pw)
      close()
      toast.success('Password changed')
    } catch (x) {
      if (isServiceError(x) && x.code === 'WRONG_PASSWORD') setWrong(x.message)
      else setErr(message(x))
    } finally { setBusy(false) }
  }
  if (!open) return <button className="btn btn-outline btn-sm" onClick={() => setOpen(true)}>Change password</button>
  return (
    <form onSubmit={submit} noValidate className="max-w-sm space-y-4 rounded-md border border-line p-4" aria-label="Change password">
      <PasswordField id="pw-current" label="Current password" value={current} onChange={(v) => { setCurrent(v); setWrong('') }} onBlur={() => setTouched((t) => ({ ...t, current: true }))} error={wrong || (touched.current ? problems.current : '')} show={show} autoComplete="current-password" autoFocus />
      <PasswordField id="pw-new" label="New password" value={pw} onChange={setPw} onBlur={() => setTouched((t) => ({ ...t, pw: true }))} error={touched.pw ? problems.pw : ''} show={show} autoComplete="new-password" />
      <PasswordField id="pw-confirm" label="Confirm new password" value={confirm} onChange={setConfirm} onBlur={() => setTouched((t) => ({ ...t, confirm: true }))} error={touched.confirm ? problems.confirm : ''} show={show} autoComplete="new-password" />
      <ShowPasswords show={show} setShow={setShow} />
      {err && <div role="alert"><Callout tone="error">{err}</Callout></div>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={close}>Cancel</button>
      </div>
    </form>
  )
}
