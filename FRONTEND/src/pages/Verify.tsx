// Email verification: the page an unverified student sees on every route, and the landing page for the emailed link.
// The guard is for the student's sake only; the server must refuse protected requests from unverified accounts.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { ResendResult, VerifyResult } from '../services/api/types'
import { changePendingEmail, checkVerified, continueAfterVerify, getState, logout, svc, useApp } from '../state/store'
import { Icon } from '../components/icons'
import { navigate } from '../components/primitives'
import { AuthFrame } from './Auth'

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

/** Demo mode only: the services that run in this browser can show the message that would have been emailed. */
type DemoAuth = { mockInbox(): { email: string; token: string } | null }
const demoInbox = (): DemoAuth | null => {
  if (getState().mode !== 'mock') return null
  const auth = svc().auth as unknown as Partial<DemoAuth>
  return typeof auth.mockInbox === 'function' ? (auth as DemoAuth) : null
}

function Card({ icon, title, children }: { icon: 'mail' | 'check' | 'info' | 'close'; title: string; children: ReactNode }) {
  return (
    <main id="main" className="mx-auto max-w-md px-4 pb-12 pt-6 sm:pt-12">
      <section className="auth-enter cf-panel space-y-5 p-6 sm:p-8">
        <span className="flex h-10 w-10 items-center justify-center rounded-md border border-line-strong text-accent"><Icon name={icon} size={20} /></span>
        <h1 className="text-[1.6rem] font-semibold leading-tight tracking-[-0.01em]">{title}</h1>
        {children}
      </section>
    </main>
  )
}

/** Counts down to zero, one step a second. */
function useCountdown(start = 0) {
  const [left, setLeft] = useState(start)
  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [left])
  return [left, setLeft] as const
}

export function VerifyPage() {
  const student = useApp((s) => s.student)!
  const [busy, setBusy] = useState<'' | 'check' | 'resend' | 'change' | 'out'>('')
  const [note, setNote] = useState<{ tone: 'ok' | 'error' | 'plain'; text: string } | null>(null)
  const sentAt = useApp((s) => s.verifySentAt)
  const [left, setLeft] = useCountdown(sentAt ? Math.max(0, 60 - Math.floor((Date.now() - sentAt) / 1000)) : 0)
  const [editing, setEditing] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [emailErr, setEmailErr] = useState('')
  const [inbox, setInbox] = useState(() => demoInbox()?.mockInbox() ?? null)
  const refreshInbox = () => setInbox(demoInbox()?.mockInbox() ?? null)
  const sent = (r: ResendResult, to: string) => {
    refreshInbox()
    if (r.status === 'ok') { setLeft(60); setNote({ tone: 'ok', text: `We sent a new link to ${to}.` }); return }
    setLeft(r.retryAfterSec)
    setNote({ tone: 'plain', text: r.retryAfterSec > 60 ? `You have asked for several emails in the last hour. You can ask again in ${plural(Math.ceil(r.retryAfterSec / 60), 'minute')}.` : 'An email was sent a moment ago. You can ask for another one when the timer ends.' })
  }
  const check = async () => {
    if (busy) return
    setBusy('check'); setNote(null)
    try {
      if (!(await checkVerified())) setNote({ tone: 'plain', text: 'Your email is not verified yet. Open the link in the email, then try again.' })
    } catch (e) { setNote({ tone: 'error', text: message(e) }) } finally { setBusy('') }
  }
  const resend = async () => {
    if (busy || left > 0) return
    setBusy('resend'); setNote(null)
    try { sent(await svc().auth.resendVerification(student.email), student.email) } catch (e) { setNote({ tone: 'error', text: message(e) }) } finally { setBusy('') }
  }
  const change = async (ev: FormEvent) => {
    ev.preventDefault()
    if (busy) return
    const email = newEmail.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setEmailErr('Enter a valid email address, for example name@example.com.'); return }
    setBusy('change'); setEmailErr(''); setNote(null)
    try {
      const r = await changePendingEmail(email)
      if (r.status === 'rate_limited') { setEmailErr(`You have asked for several emails in the last hour. Your email was not changed. Try again in ${plural(Math.ceil(r.retryAfterSec / 60), 'minute')}.`); return }
      setEditing(false); setNewEmail('')
      sent(r, email.toLowerCase())
    } catch (e) { setEmailErr(message(e)) } finally { setBusy('') }
  }
  const signOut = async () => { if (busy) return; setBusy('out'); try { await logout() } finally { setBusy('') } }
  return (
    <AuthFrame>
      <Card icon="mail" title="Verify your email address">
        <p className="text-[15px] text-ink-muted">We sent a link to <b className="font-medium text-ink" data-testid="verify-email">{student.email}</b>. Open it to finish creating your account, then come back here.</p>
        <button className="btn btn-primary min-h-[44px] w-full" onClick={check} disabled={!!busy} aria-busy={busy === 'check'}>{busy === 'check' ? 'Checking…' : 'I’ve verified my email'}</button>
        <div role="status" aria-live="polite">{note && <p className={`text-sm ${note.tone === 'error' ? 'text-error' : note.tone === 'ok' ? 'text-ok' : 'text-ink-muted'}`}>{note.text}</p>}</div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4">
          <button className="btn btn-outline btn-sm gap-1.5" onClick={resend} disabled={!!busy || left > 0} data-testid="resend">
            <Icon name="refresh" size={14} />{busy === 'resend' ? 'Sending…' : left > 0 ? `Resend email in ${left > 90 ? `${Math.ceil(left / 60)} min` : `${left} s`}` : 'Resend email'}
          </button>
          {!editing && <button className="text-sm font-medium text-accent hover:underline disabled:opacity-50" disabled={!!busy} onClick={() => { setEditing(true); setNewEmail(''); setEmailErr('') }}>Use a different email</button>}
        </div>
        {editing && (
          <form onSubmit={change} noValidate className="space-y-2">
            <label className="block"><span className="label">New email address</span>
              <input className="input mt-1" type="email" autoComplete="email" autoFocus value={newEmail} onChange={(e) => { setNewEmail(e.target.value); setEmailErr('') }} aria-invalid={!!emailErr} aria-describedby={emailErr ? 'new-email-err' : undefined} />
            </label>
            {emailErr && <p id="new-email-err" className="text-sm text-error">{emailErr}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-primary btn-sm" disabled={!!busy}>{busy === 'change' ? 'Sending…' : 'Send the link to this email'}</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </form>
        )}
        <button className="btn btn-ghost btn-sm -ml-2" onClick={signOut} disabled={!!busy}>Sign out</button>
        {inbox && (
          <aside className="rounded-md border border-dashed border-line-strong p-4" aria-label="Demo inbox" data-testid="demo-inbox">
            <h2 className="text-sm font-semibold">Demo inbox (no real email is sent)</h2>
            <p className="mt-1 text-sm text-ink-muted">In demo mode CForge does not send email. This is the message that would arrive at {inbox.email}:</p>
            <div className="mt-3 rounded border border-line bg-sunken p-3 text-sm">
              <div className="font-medium">Verify your CForge email</div>
              <p className="mt-1 text-ink-muted">Open this link within 24 hours to verify your email address.</p>
              <a className="mt-2 inline-flex items-center gap-1.5 font-medium text-accent hover:underline" href={`#/verify-email?token=${inbox.token}`}><Icon name="mail" size={14} />Open the verification link</a>
            </div>
          </aside>
        )}
      </Card>
    </AuthFrame>
  )
}

const LANDING: Record<VerifyResult['status'], { icon: 'check' | 'info' | 'close'; title: string; text: string }> = {
  verified: { icon: 'check', title: 'Email verified', text: 'Your email address is verified. Continue to start with a short skill check.' },
  already_verified: { icon: 'check', title: 'Already verified', text: 'This email address was already verified. Sign in to continue.' },
  expired: { icon: 'info', title: 'Link expired', text: 'This link is older than 24 hours. Ask for a new one.' },
  invalid: { icon: 'close', title: 'Link not valid', text: 'This link does not work. It may be incomplete, or a newer link replaced it.' },
}

/** #/verify-email?token=… */
export function VerifyLanding({ token }: { token: string }) {
  const phase = useApp((s) => s.phase)
  const [result, setResult] = useState<VerifyResult['status'] | 'error' | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [resent, setResent] = useState('')
  const asked = useRef(false) // check the token once, also under StrictMode's double effect
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    svc().auth.verifyEmail(token).then((r) => setResult(r.status), (e) => { setErr(message(e)); setResult('error') })
  }, [token])
  const go = async () => { if (busy) return; setBusy(true); navigate('/'); try { await continueAfterVerify() } finally { setBusy(false) } }
  const resend = async () => {
    if (busy) return
    if (phase !== 'unverified') { navigate('/'); return }
    setBusy(true)
    try {
      const r = await svc().auth.resendVerification(getState().student!.email)
      setResent(r.status === 'ok' ? 'We sent a new link. Open the newest email.' : `You can ask for a new link in ${plural(Math.ceil(r.retryAfterSec / 60), 'minute')}.`)
    } catch (e) { setResent(message(e)) } finally { setBusy(false) }
  }
  if (!result) return <AuthFrame><Card icon="mail" title="Checking your link…"><p className="text-[15px] text-ink-muted" role="status">One moment.</p></Card></AuthFrame>
  if (result === 'error') return <AuthFrame><Card icon="close" title="The link could not be checked"><p className="text-[15px] text-error" role="alert">{err}</p><button className="btn btn-outline" onClick={() => navigate('/')}>Back to sign in</button></Card></AuthFrame>
  const v = LANDING[result]
  return (
    <AuthFrame>
      <Card icon={v.icon} title={v.title}>
        <p className="text-[15px] text-ink-muted" role="status">{v.text}</p>
        {result === 'verified' && <button className="btn btn-primary min-h-[44px] w-full" onClick={go} disabled={busy}>{busy ? 'Opening CForge…' : 'Continue'}</button>}
        {result === 'already_verified' && <button className="btn btn-primary min-h-[44px] w-full" onClick={go} disabled={busy}>Sign in</button>}
        {result === 'expired' && (
          <>
            <button className="btn btn-primary min-h-[44px] w-full" onClick={resend} disabled={busy || !!resent}>{busy ? 'Sending…' : 'Resend'}</button>
            {phase !== 'unverified' && <p className="text-sm text-ink-muted">You will sign in first, then you can ask for a new link.</p>}
            {resent && <p className="text-sm text-ink-muted" role="status">{resent} <button className="font-medium text-accent hover:underline" onClick={() => navigate('/')}>Back to the verify page</button></p>}
          </>
        )}
        {result === 'invalid' && <button className="btn btn-outline min-h-[44px] w-full" onClick={() => navigate('/')}>Back to sign in</button>}
      </Card>
    </AuthFrame>
  )
}
