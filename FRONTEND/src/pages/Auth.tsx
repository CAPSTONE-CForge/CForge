import { useState, type FormEvent } from 'react'
import { login, register, useApp } from '../state/store'
import { Callout } from '../components/ui'

export default function AuthPage() {
  const mode = useApp((s) => s.mode)
  const [tab, setTab] = useState<'register' | 'login'>('register')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      if (tab === 'register') await register({ displayName: name, email, password })
      else await login({ email, password })
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-md bg-accent text-xl font-semibold text-accent-ink" aria-hidden>C</span>
          <div>
            <h1 className="text-2xl font-semibold leading-tight">CForge</h1>
            <p className="text-[15px] text-ink-muted">Practise C and build your skills, starting from what you already know.</p>
          </div>
        </div>
        <div className="cf-panel p-6">
          <div className="mb-5 grid grid-cols-2 border-b border-line" role="tablist">
            {(['register', 'login'] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setErr('') }} className={`-mb-px min-h-[44px] border-b-2 text-[15px] font-medium transition-colors ${tab === t ? 'border-accent text-ink' : 'border-transparent text-ink-muted hover:text-ink'}`}>{t === 'register' ? 'Create account' : 'Sign in'}</button>
            ))}
          </div>
          <form onSubmit={submit} className="space-y-4">
            {tab === 'register' && (
              <label className="block"><span className="label">Name</span><input className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>
            )}
            <label className="block"><span className="label">Email</span><input className="input mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
            <label className="block"><span className="label">Password</span><input className="input mt-1" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={tab === 'register' ? 'new-password' : 'current-password'} minLength={tab === 'register' ? 8 : undefined} aria-describedby={tab === 'register' ? 'pw-rule' : undefined} required />
              {tab === 'register' && <span id="pw-rule" className="mt-1 block text-sm text-ink-muted">At least 8 characters.</span>}
            </label>
            {err && <Callout tone="error">{err}</Callout>}
            <button type="submit" className="btn btn-primary min-h-[44px] w-full" disabled={busy}>{busy ? 'Please wait…' : tab === 'register' ? 'Create my account' : 'Sign in'}</button>
          </form>
          {tab === 'register' && <p className="mt-4 text-sm text-ink-muted">A new account starts with nothing preloaded: 0 of 23 objectives, 0 of 345 activities, every competency Not Assessed.</p>}
        </div>
        {mode === 'mock' && <p className="px-1 text-sm text-ink-muted"><span className="mr-2 rounded border border-line px-1.5 py-0.5 text-xs">Mock mode</span>Accounts and progress are stored only in this browser. This is not a secure login. The team’s backend replaces it.</p>}
      </div>
    </main>
  )
}
