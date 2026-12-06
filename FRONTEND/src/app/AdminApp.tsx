import { useEffect, useState, type FormEvent } from 'react'
import { Toaster } from 'sonner'
import { ConfirmHost } from '../components/confirm'
import { Callout } from '../components/ui'
import AdminPage from '../pages/Admin'
import { bootAdmin, loginAdmin, logout, useApp } from '../state/store'

function AdminLogin() {
  const note = useApp((s) => s.authNote)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await loginAdmin({ email: email.trim(), password })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign in could not be completed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10 text-ink">
      <section className="card w-full max-w-md space-y-6 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="" aria-hidden width={40} height={40} className="h-10 w-10 object-contain" />
          <div>
            <p className="text-lg font-semibold">CForge Admin</p>
            <p className="text-sm text-ink-muted">Private account management portal</p>
          </div>
        </div>
        <div>
          <h1 className="text-xl font-semibold">Sign in</h1>
          <p className="mt-1 text-sm text-ink-muted">Use an existing verified account authorized for administration.</p>
        </div>
        {note && <p role="status" className="text-sm text-ink-muted">{note}</p>}
        {error && <Callout tone="error" title="Sign-in failed">{error}</Callout>}
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="label">Email</span>
            <input className="input mt-1" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="block">
            <span className="label">Password</span>
            <input className="input mt-1" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          <div className="-mt-2 text-right">
            <a className="text-sm font-medium text-accent hover:underline" href="/#/forgot-password">Forgot password?</a>
          </div>
          <button type="submit" className="btn btn-primary min-h-[44px] w-full" disabled={busy}>
            {busy ? 'Please wait…' : 'Sign in to Admin'}
          </button>
        </form>
      </section>
    </main>
  )
}

function AdminShell() {
  const student = useApp((s) => s.student)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const signOut = async () => {
    setBusy(true)
    setError('')
    try {
      await logout()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign out could not be completed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-surface px-4 py-3">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="" aria-hidden width={36} height={36} className="h-9 w-9 object-contain" />
            <div>
              <p className="font-semibold leading-tight">CForge Admin</p>
              <p className="text-xs text-ink-muted">Account management</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-ink-muted sm:inline">{student?.email}</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void signOut()} disabled={busy}>
              {busy ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1600px] space-y-4 px-4 py-6 sm:px-6">
        {error && <Callout tone="error" title="Sign-out failed">{error}</Callout>}
        <AdminPage />
      </main>
    </div>
  )
}

export default function AdminApp() {
  const phase = useApp((s) => s.phase)
  const error = useApp((s) => s.error)
  const theme = useApp((s) => s.settings.theme)

  useEffect(() => { void bootAdmin() }, [])
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark') }, [theme])

  let page
  if (phase === 'booting' || phase === 'loading') {
    page = <main className="grid min-h-screen place-items-center bg-canvas text-ink"><p role="status">Loading admin portal…</p></main>
  } else if (phase === 'error') {
    page = <main className="mx-auto mt-16 max-w-lg px-4"><Callout tone="error" title="CForge Admin could not start">{error}</Callout><button className="btn btn-outline mt-4" onClick={() => void bootAdmin()}>Try again</button></main>
  } else if (phase === 'signed_out') {
    page = <AdminLogin />
  } else if (phase === 'unverified') {
    page = <main className="mx-auto mt-16 max-w-lg px-4"><Callout tone="warn" title="Verify your account">An existing verified CForge account is required to use the admin portal.</Callout><button className="btn btn-outline mt-4" onClick={() => void logout()}>Sign out</button></main>
  } else {
    page = <AdminShell />
  }

  return <>{page}<ConfirmHost /><Toaster position="top-right" /></>
}
