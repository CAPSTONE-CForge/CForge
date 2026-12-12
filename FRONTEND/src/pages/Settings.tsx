import { useState } from 'react'
import { getState, logout, resetProgress, saveSettings, useApp } from '../state/store'
import { askConfirm } from '../components/confirm'
import { navigate } from '../components/primitives'
import { PageHeader } from '../components/ui'
import { SimulatedDisclosure } from './Simulated'
import { ChangePassword, NameEditor } from './Account'

const SECTIONS = [
  { id: 'profile', label: 'Profile' },
  { id: 'appearance', label: 'Appearance and voice' },
  { id: 'data', label: 'Your data' },
  { id: 'danger', label: 'Danger zone' },
] as const

const pressed = 'btn btn-outline aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:font-medium'

export default function Settings() {
  const student = useApp((s) => s.student)!
  const settings = useApp((s) => s.settings)
  const [copied, setCopied] = useState('')
  const exportData = async () => {
    const s = getState()
    try {
      await navigator.clipboard.writeText(JSON.stringify({ student: s.student, settings: s.settings, events: s.events, drafts: s.drafts }, null, 2))
      setCopied('Your data (events, drafts, settings) was copied to the clipboard as JSON.')
    } catch {
      setCopied('Copying was blocked by the browser.')
    }
  }
  // the app uses hash routes, so the section menu scrolls and moves focus instead of changing the address
  const go = (id: string) => {
    const el = document.getElementById(id)
    el?.scrollIntoView({ block: 'start' })
    el?.querySelector<HTMLElement>('h2')?.focus()
  }
  const H2 = 'mb-2 text-lg font-semibold leading-tight outline-none focus-visible:ring-2 focus-visible:ring-accent'
  const ROWS = 'divide-y divide-line border-y border-line'
  return (
    <div className="space-y-8">
      <PageHeader title="Profile and Settings" summary="Your account, how CForge looks and sounds, and your data." />
      <div className="grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="lg:sticky lg:top-20 lg:self-start">
          <ul className="flex flex-wrap gap-x-2 lg:flex-col">
            {SECTIONS.map((s) => (
              <li key={s.id}><button className="btn btn-ghost w-full justify-start px-3 font-normal text-ink-muted hover:text-ink" onClick={() => go(s.id)}>{s.label}</button></li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-10">
          <section id="profile" aria-labelledby="h-profile">
            <h2 id="h-profile" tabIndex={-1} className={H2}>Profile</h2>
            <div className={`${ROWS} text-[15px]`}>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-6 gap-y-2 py-4">
                <dt className="text-ink-muted">Name</dt><dd className="min-w-0"><NameEditor name={student.displayName} /></dd>
                <dt className="text-ink-muted">Email</dt><dd className="min-w-0 break-words">{student.email.split('@').map((part, i) => i ? <span key={i}>@<wbr />{part}</span> : part)}</dd>
              </dl>
              <div className="py-4"><ChangePassword /></div>
              <div className="py-4"><button className="btn btn-outline" onClick={() => void logout()}>Sign out</button></div>
            </div>
          </section>

          <section id="appearance" aria-labelledby="h-appearance">
            <h2 id="h-appearance" tabIndex={-1} className={H2}>Appearance and voice</h2>
            <div className={ROWS}>
              <div className="flex flex-wrap items-center justify-between gap-3 py-4">
                <span className="font-medium">Theme</span>
                <div className="flex gap-2">
                  <button className={pressed} onClick={() => void saveSettings({ theme: 'light' })} aria-pressed={settings.theme === 'light'}>Light</button>
                  <button className={pressed} onClick={() => void saveSettings({ theme: 'dark' })} aria-pressed={settings.theme === 'dark'}>Dark</button>
                </div>
              </div>
              <div className="space-y-1 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-medium">Voiceover</span>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-sm"><span className="text-ink-muted">Speed</span>
                      <input type="range" min={0.6} max={1.6} step={0.1} value={settings.voice.rate} onChange={(e) => void saveSettings({ voice: { ...settings.voice, rate: +e.target.value } })} className="h-11 accent-[var(--accent)]" aria-label="Voice rate" />
                      <span className="w-10">{settings.voice.rate.toFixed(1)}×</span>
                    </label>
                    <button className={pressed} aria-pressed={settings.voice.enabled} onClick={() => void saveSettings({ voice: { ...settings.voice, enabled: !settings.voice.enabled } })}>{settings.voice.enabled ? 'On' : 'Off'}</button>
                  </div>
                </div>
                <p className="text-sm text-ink-muted">Voiceover uses your browser’s text-to-speech and is off for Hard activities.</p>
              </div>
            </div>
          </section>

          <section id="data" aria-labelledby="h-data">
            <h2 id="h-data" tabIndex={-1} className={H2}>Your data</h2>
            <div className={`${ROWS} flex flex-wrap items-center justify-between gap-3 py-4`}>
              <p className="max-w-xl text-[15px] text-ink-muted">Copy your attempts, drafts and settings as JSON, for example to keep a backup.</p>
              <button className="btn btn-outline" onClick={exportData}>Copy my data (JSON)</button>
              {copied && <p className="w-full text-sm text-ink-muted" role="status">{copied}</p>}
            </div>
          </section>

          <section id="danger" aria-labelledby="h-danger">
            <h2 id="h-danger" tabIndex={-1} className={H2}>Danger zone</h2>
            <div className={`${ROWS} flex flex-wrap items-center justify-between gap-3 py-4`}>
              <div className="max-w-xl">
                <div className="font-medium">Reset progress</div>
                <p className="text-[15px] text-ink-muted">This clears all your progress. Settings stay as they are.</p>
              </div>
              <button className="btn btn-danger" data-testid="reset-progress" onClick={async () => { if (await askConfirm('Reset all progress? Every attempt, skill-check answer and draft is deleted. This cannot be undone.')) { await resetProgress(); navigate('/') } }}>Reset progress</button>
            </div>
          </section>

          <SimulatedDisclosure />
        </div>
      </div>
    </div>
  )
}
