// Email verification: the page an unverified student sees on every route,
// and the landing page for the emailed link. The guard is for the student's sake only; the server must refuse
// protected requests from unverified accounts.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import type { ResendResult, VerifyResult } from '../services/api/types'
import { changePendingEmail, checkVerified, continueAfterVerify, getState, login, logout, openVerifyLink, svc, useApp } from '../state/store'
import { watchVerification } from '../state/verifyWatch'
import { Icon } from '../components/icons'
import { navigate } from '../components/primitives'
import { AuthFrame } from './Auth'

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

export function Card({ icon, title, children }: { icon: 'mail' | 'check' | 'info' | 'close'; title: string; children: ReactNode }) {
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
  // opening the link in another tab, or on another device, moves this page on by itself
  useEffect(() => watchVerification(checkVerified), [])
  const sent = (r: ResendResult, to: string) => {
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
        <p className="text-[15px] text-ink-muted">We sent a link to <b className="font-medium text-ink" data-testid="verify-email">{student.email}</b>. Open it to finish creating your account. This page continues by itself once your email is verified.</p>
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
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <button className="text-sm text-ink-muted underline underline-offset-4 hover:text-ink disabled:opacity-50" onClick={check} disabled={!!busy}>{busy === 'check' ? 'Checking…' : 'Already verified? Check now'}</button>
          <button className="btn btn-ghost btn-sm -mr-2" onClick={signOut} disabled={!!busy}>Sign out</button>
        </div>
      </Card>
    </AuthFrame>
  )
}

type LinkState = VerifyResult['status']
const LANDING: Record<Exclude<LinkState, 'verified'>, { icon: 'check' | 'info' | 'close'; title: string; text: string }> = {
  already_verified: { icon: 'check', title: 'Already verified', text: 'This email address is already verified. If you registered on another computer, return to it: CForge continues there by itself. Otherwise, sign in.' },
  expired: { icon: 'info', title: 'Link expired', text: 'This link is older than 24 hours. Ask for a new one.' },
  invalid: { icon: 'close', title: 'Link not valid', text: 'This link does not work. It may be incomplete, or a newer link replaced it.' },
}

/** #/verify-email?token=… Opening the link verifies the address and signs nobody in (B6-12). The browser that
 *  registered continues to the Dashboard with its own session; any other device (the phone the email was read on) is
 *  offered a normal password-authenticated sign-in on the confirmation page. The link alone never grants a session. */
export function VerifyLanding({ token }: { token: string }) {
  const phase = useApp((s) => s.phase)
  const [result, setResult] = useState<LinkState | 'error' | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [resent, setResent] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signInError, setSignInError] = useState('')
  const signInHere = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || getState().phase !== 'signed_out') return
    setBusy(true); setSignInError('')
    try {
      await login({ email: email.trim(), password })
      setPassword('')
      navigate('/')
    } catch (e) {
      setSignInError(message(e))
      setPassword('')
    } finally { setBusy(false) }
  }
  const asked = useRef(false) // check the token once, also under StrictMode's double effect
  const open = () => {
    setResult(null); setErr('')
    openVerifyLink(token).then(async (r) => {
      if (r === 'signed_in') { navigate('/'); toast.success('Email verified') } else if (r === 'sign_in') navigate('/')
      else if (r === 'already_verified' && getState().phase !== 'signed_out') {
        // this browser is signed in already (its own session): open the app instead of a page with one button
        await continueAfterVerify()
        navigate('/')
        if (getState().phase === 'ready') toast.success('Your email is already verified')
      } else setResult(r)
    }).catch((e) => { setErr(message(e)); setResult('error') })
  }
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    open()
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  if (result === 'error') return <AuthFrame><Card icon="close" title="The link could not be checked"><p className="text-[15px] text-error" role="alert">{err}</p><p className="text-sm text-ink-muted">Check your connection, then try again. The link stays valid until it is used.</p><div className="flex flex-wrap gap-2"><button className="btn btn-primary" onClick={open}>Try again</button><button className="btn btn-outline" onClick={() => navigate('/')}>Back to sign in</button></div></Card></AuthFrame>
  if (result === 'verified') return (
    <AuthFrame>
      <Card icon="check" title="Email Verified Successfully!">
        <div role="status" className="space-y-3 text-[15px] text-ink-muted">
          <p>Your email address has been verified. The browser where you registered will continue automatically.</p>
          {phase === 'signed_out' && <p>To use CForge on this device too, sign in securely below.</p>}
        </div>
        {phase === 'signed_out' ? (
          <form className="space-y-4 border-t border-line pt-4" onSubmit={signInHere}>
            <label className="block"><span className="label">Email</span>
              <input className="input mt-1" type="email" autoComplete="username" required value={email} onChange={(e) => { setEmail(e.target.value); setSignInError('') }} disabled={busy} />
            </label>
            <label className="block"><span className="label">Password</span>
              <input className="input mt-1" type="password" autoComplete="current-password" required value={password} onChange={(e) => { setPassword(e.target.value); setSignInError('') }} disabled={busy} />
            </label>
            {signInError && <p className="text-sm text-error" role="alert">{signInError}</p>}
            <button type="submit" className="btn btn-primary min-h-[44px] w-full" disabled={busy}>{busy ? 'Signing in…' : 'Continue to CForge'}</button>
            <button type="button" className="text-sm font-medium text-accent hover:underline" onClick={() => navigate('/forgot-password')} disabled={busy}>Forgot password?</button>
          </form>
        ) : (
          <button className="btn btn-primary min-h-[44px] w-full" onClick={() => navigate('/')}>Return to your current session</button>
        )}
      </Card>
    </AuthFrame>
  )
  const v = LANDING[result]
  return (
    <AuthFrame>
      <Card icon={v.icon} title={v.title}>
        <p className="text-[15px] text-ink-muted" role="status">{v.text}</p>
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
