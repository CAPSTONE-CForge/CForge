import { Icon } from '../components/icons'
import { Suspense, lazy, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { getState, login, register, useApp } from '../state/store'
import { Callout } from '../components/ui'
import { navigate, useRoute } from '../components/primitives'

// loaded only on wide screens, so phones never download the interpreter for a preview they do not see
const AuthPreview = lazy(() => import('./AuthPreview'))

function useDesktop() {
  const [on, setOn] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const f = () => setOn(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  return on
}

const POINTS = ['Finds the exact skill that is weak.', 'Shows memory step by step.', 'Moves on only when you can do it on your own.']
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Field = 'name' | 'email' | 'password' | 'confirm'

export default function AuthPage() {
  const note = useApp((s) => s.authNote)
  const desktop = useDesktop()
  const route = useRoute()
  // #/register (Get started on the front page) opens the Create account tab; #/login and everything else, Sign in
  const [tab, setTab] = useState<'register' | 'login'>(route === '/register' ? 'register' : 'login')
  // #/sign-in (links back from the password pages): keep the address at #/ so the app opens on the Dashboard after signing in
  useEffect(() => { if (route === '/sign-in') history.replaceState(null, '', '#/') }, [route])
  const [name, setName] = useState('')
  // after a password reset on another device the email is known: only the new password is left to type
  const [prefilled] = useState(() => getState().authEmail ?? '')
  const [email, setEmail] = useState(prefilled)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({})
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const reg = tab === 'register'
  const problems: Partial<Record<Field, string>> = {}
  if (reg && !name.trim()) problems.name = 'Enter your full name.'
  if (!EMAIL.test(email.trim())) problems.email = 'Enter your email address, for example name@example.com.'
  if (!password) problems.password = reg ? 'Choose a password with at least 8 characters.' : 'Enter your password.'
  else if (reg && password.length < 8) problems.password = 'Use at least 8 characters.'
  if (reg && confirm !== password) problems.confirm = 'Enter the same password again.'
  const shown = (f: Field) => (touched[f] ? problems[f] : undefined)
  const blur = (f: Field) => setTouched((t) => ({ ...t, [f]: true }))
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setTouched({ name: true, email: true, password: true, confirm: true })
    setErr('')
    if (Object.keys(problems).length) return
    setBusy(true)
    try {
      if (reg) await register({ displayName: name.trim(), email: email.trim(), password })
      else await login({ email: email.trim(), password })
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x))
    } finally {
      setBusy(false)
    }
  }
  const pick = (t: typeof tab) => { setTab(t); setErr(''); setTouched({}) }
  const long = password.length >= 8
  const lines = (
    <ul className="space-y-2 text-[15px] text-ink-muted" aria-label="What CForge does">
      {POINTS.map((p) => <li key={p}>{p}</li>)}
    </ul>
  )
  const err1 = (f: Field) => shown(f) && <p id={`${f}-err`} className="mt-1 text-sm text-error">{shown(f)}</p>
  return (
    <AuthFrame home>
      <main id="main" className="mx-auto grid max-w-[1200px] gap-x-16 gap-y-8 px-4 pb-10 pt-4 sm:px-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:pb-6 lg:pt-6">
        <section className="auth-enter space-y-5">
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.01em] sm:text-[2rem]">C practice that starts from what you already know</h1>
          <div>
            <div className="mb-5 grid grid-cols-2 border-b border-line" role="tablist" aria-label="Account">
              {(['login', 'register'] as const).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => pick(t)} className={`-mb-px min-h-[44px] border-b-2 text-[15px] font-medium transition-colors ${tab === t ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:text-ink'}`}>{t === 'register' ? 'Create account' : 'Sign in'}</button>
              ))}
            </div>
            <h2 className="text-lg font-semibold">{reg ? 'Welcome to CForge' : 'Welcome back'}</h2>
            <p className="mb-4 text-[15px] text-ink-muted">{reg ? 'After you sign up, a short skill check shows where to start.' : 'Pick up where you left off.'}</p>
            {note && !reg && <p className="mb-4 flex items-center gap-2 text-[15px] text-ok" role="status"><Icon name="check" size={16} />{note}</p>}
            <form onSubmit={submit} noValidate className="space-y-4">
              {reg && (
                <label className="block"><span className="label">Full name</span>
                  <input className="input mt-1" value={name} onChange={(e) => { setName(e.target.value); setErr('') }} onBlur={() => blur('name')} autoComplete="name" required aria-invalid={!!shown('name')} aria-describedby={shown('name') ? 'name-err' : undefined} />
                  {err1('name')}
                </label>
              )}
              <label className="block"><span className="label">Email</span>
                <input className="input mt-1" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} onBlur={() => blur('email')} autoComplete="email" required aria-invalid={!!shown('email')} aria-describedby={shown('email') ? 'email-err' : undefined} />
                {err1('email')}
              </label>
              <div>
                <label htmlFor="auth-password" className="label">Password</label>
                <span className="relative mt-1 block">
                  <input id="auth-password" className="input pr-16" type={show ? 'text' : 'password'} value={password} onChange={(e) => { setPassword(e.target.value); setErr('') }} onBlur={() => blur('password')} autoComplete={reg ? 'new-password' : 'current-password'} autoFocus={!!prefilled} required aria-invalid={!!shown('password')} aria-describedby={[reg ? 'pw-rule' : '', shown('password') ? 'password-err' : ''].filter(Boolean).join(' ') || undefined} />
                  <button type="button" className="btn btn-ghost btn-sm absolute right-1 top-1/2 -translate-y-1/2 px-2 text-accent" aria-controls="auth-password" aria-pressed={show} title={show ? 'Hide password' : 'Show password'} onClick={() => setShow((v) => !v)}>{show ? 'Hide' : 'Show'}</button>
                </span>
                {err1('password')}
                {!reg && <button type="button" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline" onClick={() => navigate('/forgot-password')}>Forgot password?</button>}
                {reg && (
                  <ul id="pw-rule" className="mt-1.5 text-sm text-ink-muted" aria-label="Requirements">
                    <li className={long ? 'text-ok' : ''}><span aria-hidden className="mr-0.5 inline-flex w-4 justify-center align-middle">{long ? <Icon name="check" size={14} /> : <span className="h-2.5 w-2.5 rounded-full border border-current" />}</span> At least 8 characters<span className="sr-only">{long ? ', done' : ', not yet'}</span></li>
                  </ul>
                )}
              </div>
              {reg && (
                <div>
                  <label htmlFor="auth-confirm" className="label">Confirm password</label>
                  <input id="auth-confirm" className="input mt-1" type={show ? 'text' : 'password'} value={confirm} onChange={(e) => { setConfirm(e.target.value); setErr('') }} onBlur={() => blur('confirm')} autoComplete="new-password" required aria-invalid={!!shown('confirm')} aria-describedby={shown('confirm') ? 'confirm-err' : undefined} />
                  {err1('confirm')}
                </div>
              )}
              {err && <div role="alert"><Callout tone="error">{err}</Callout></div>}
              <button type="submit" className="btn btn-primary min-h-[44px] w-full transition-transform active:translate-y-px" disabled={busy}>{busy ? 'Please wait…' : reg ? 'Create my account' : 'Sign in'}</button>
            </form>
            <p className="mt-4 text-[15px] text-ink-muted">
              {reg ? 'Already have an account? ' : 'New here? '}
              <button type="button" className="inline-flex min-h-11 items-center font-medium text-accent hover:underline" onClick={() => pick(reg ? 'login' : 'register')}>{reg ? 'Sign in' : 'Create an account'}</button>
            </p>
          </div>
          {!desktop && lines}
        </section>
        {desktop && (
          <aside className="auth-enter space-y-6" style={{ animationDelay: '120ms' }}>
            <Suspense fallback={null}><AuthPreview /></Suspense>
            {lines}
          </aside>
        )}
      </main>
    </AuthFrame>
  )
}

/** The dark frame shared by the front page, sign-in, sign-up and email verification. `home`: the brand links to the
 *  front page; `actions`: controls at the right of the header (the front page's Log in). */
export function AuthFrame({ children, home, actions }: { children: ReactNode; home?: boolean; actions?: ReactNode }) {
  const brand = <>
    <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" aria-hidden width={32} height={32} className="h-8 w-8 max-w-none shrink-0 object-contain" />
    <span className="text-lg font-semibold">CForge</span>
  </>
  return (
    // The dark tokens already exist (.dark in tokens.css); scoping the class here darkens only this page and leaves the saved theme alone.
    <div className="dark relative isolate min-h-screen overflow-hidden bg-canvas text-ink">
      <div aria-hidden className="auth-grid absolute inset-0 -z-10" />
      <header className="mx-auto flex h-14 max-w-[1200px] items-center justify-between px-4 sm:px-6">
        {home || actions ? (
          <a href="#/" className="flex min-h-11 items-center gap-2.5" aria-label="CForge home">{brand}</a>
        ) : <div className="flex items-center gap-2.5">{brand}</div>}
        {actions}
      </header>
      {children}
    </div>
  )
}
