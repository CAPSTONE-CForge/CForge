import { useState, type FormEvent } from 'react'
import { login, register, useApp } from '../state/store'
import { Notice } from '../components/primitives'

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
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-md p-6">
        <div className="mb-5 flex items-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-lg font-semibold text-accent-ink" aria-hidden>C</span>
          <div>
            <h1 className="text-lg font-bold">CForge</h1>
            <p className="text-xs text-ink-muted">Adaptive and progressive C programming skill development</p>
          </div>
        </div>
        <div className="mb-4 flex gap-1 rounded-lg bg-sunken p-1 " role="tablist">
          {(['register', 'login'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setErr('') }} className={`min-h-[40px] flex-1 rounded-md text-sm font-medium ${tab === t ? 'bg-surface border border-line-strong ' : 'text-ink-muted'}`}>{t === 'register' ? 'Create account' : 'Sign in'}</button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-3">
          {tab === 'register' && (
            <label className="block text-sm"><span className="label">Name</span><input className="input mt-1" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required /></label>
          )}
          <label className="block text-sm"><span className="label">Email</span><input className="input mt-1" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
          <label className="block text-sm"><span className="label">Password</span><input className="input mt-1" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={tab === 'register' ? 'new-password' : 'current-password'} minLength={tab === 'register' ? 8 : undefined} required /></label>
          {err && <Notice tone="rose">{err}</Notice>}
          <button type="submit" className="btn-primary min-h-[44px] w-full" disabled={busy}>{busy ? 'Please wait…' : tab === 'register' ? 'Create my account' : 'Sign in'}</button>
        </form>
        {tab === 'register' && <p className="mt-3 text-xs text-ink-muted">A new account starts with nothing preloaded: 0 of 23 objectives, 0 of 345 activities, every competency Not Assessed.</p>}
        {mode === 'mock' && <p className="mt-3 rounded-md border border-warn bg-warn-soft p-2 text-sm text-warn">Mock mode: accounts and progress are stored only in this browser. This is not a secure login — the team’s backend replaces it.</p>}
      </div>
    </div>
  )
}
