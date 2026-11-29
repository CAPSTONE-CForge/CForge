import { useState } from 'react'
import { DEFAULT_THRESHOLDS, type Thresholds } from '../services/api/types'
import { getState, logout, resetProgress, saveSettings, useApp } from '../state/store'
import { askConfirm } from '../components/confirm'
import { navigate } from '../components/primitives'
import { Callout, PageHeader } from '../components/ui'
import { SimulatedDisclosure } from './Simulated'
import { DEMOS, launchDemo } from '../demo/scenarios'

const THRESHOLD_FIELDS: { key: keyof Thresholds; label: string; min: number; max: number }[] = [
  { key: 'indepForApplying', label: 'Independent passes on different Medium/Hard activities for “Applying Independently”', min: 1, max: 6 },
  { key: 'hardForDemonstrated', label: 'Different independent Hard passes for “Demonstrated Competency”', min: 1, max: 6 },
  { key: 'failsToStepDown', label: 'Consecutive failures before lowering difficulty', min: 1, max: 6 },
  { key: 'successesToStepUp', label: 'Consecutive independent successes before raising difficulty', min: 1, max: 6 },
  { key: 'reinforceSuccesses', label: 'Independent successes on the affected sub-skill to finish reinforcement', min: 1, max: 6 },
  { key: 'integrationSuccesses', label: 'Independent successes in integration practice before the challenge reopens', min: 1, max: 4 },
  { key: 'quickCheckItems', label: 'Items in a remediation quick check', min: 1, max: 2 },
]

const SECTIONS = [
  { id: 'profile', label: 'Profile' },
  { id: 'appearance', label: 'Appearance and voice' },
  { id: 'thresholds', label: 'Adaptive thresholds' },
  { id: 'demos', label: 'Demonstration scenarios' },
  { id: 'data', label: 'Your data' },
  { id: 'danger', label: 'Danger zone' },
] as const

const pressed = 'btn btn-outline btn-sm aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:font-medium'

export default function Settings() {
  const student = useApp((s) => s.student)!
  const settings = useApp((s) => s.settings)
  const mode = useApp((s) => s.mode)
  const [copied, setCopied] = useState('')
  const [demoBusy, setDemoBusy] = useState('')
  const T = settings.thresholds
  const setT = (k: keyof Thresholds, v: number) => void saveSettings({ thresholds: { ...T, [k]: v } })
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
  return (
    <div className="space-y-8">
      <PageHeader title="Profile and Settings" summary={`Your account, how CForge looks and sounds, and ${mode === 'mock' ? 'the data it keeps in this browser' : 'your data'}.`} />
      <div className="grid gap-8 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="lg:sticky lg:top-20 lg:self-start">
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            {SECTIONS.map((s) => (
              <li key={s.id}><button className={`btn btn-ghost btn-sm w-full justify-start text-ink-muted hover:text-ink ${s.id === 'danger' ? 'text-error' : ''}`} onClick={() => go(s.id)}>{s.label}</button></li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-8">
          <section id="profile" aria-labelledby="h-profile">
            <h2 id="h-profile" tabIndex={-1} className="mb-2.5 px-1 text-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent">Profile</h2>
            <div className="cf-panel space-y-4 p-5">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]">
                <dt className="text-ink-muted">Name</dt><dd>{student.displayName}</dd>
                <dt className="text-ink-muted">Email</dt><dd>{student.email}</dd>
              </dl>
              <button className="btn btn-outline btn-sm" onClick={() => void logout()}>Sign out</button>
            </div>
          </section>

          <section id="appearance" aria-labelledby="h-appearance">
            <h2 id="h-appearance" tabIndex={-1} className="mb-2.5 px-1 text-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent">Appearance and voice</h2>
            <div className="cf-panel divide-y divide-line">
              <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                <span className="font-medium">Theme</span>
                <div className="flex gap-2">
                  <button className={pressed} onClick={() => void saveSettings({ theme: 'light' })} aria-pressed={settings.theme === 'light'}>Light</button>
                  <button className={pressed} onClick={() => void saveSettings({ theme: 'dark' })} aria-pressed={settings.theme === 'dark'}>Dark</button>
                </div>
              </div>
              <div className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-medium">Voiceover</span>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2 text-sm"><span className="text-ink-muted">Speed</span>
                      <input type="range" min={0.6} max={1.6} step={0.1} value={settings.voice.rate} onChange={(e) => void saveSettings({ voice: { ...settings.voice, rate: +e.target.value } })} className="accent-[var(--accent)]" aria-label="Voice rate" />
                      <span className="w-10">{settings.voice.rate.toFixed(1)}×</span>
                    </label>
                    <button className={pressed} aria-pressed={settings.voice.enabled} onClick={() => void saveSettings({ voice: { ...settings.voice, enabled: !settings.voice.enabled } })}>{settings.voice.enabled ? 'On' : 'Off'}</button>
                  </div>
                </div>
                <p className="text-sm text-ink-muted">Voiceover uses your browser’s text-to-speech and is off for Hard activities.</p>
              </div>
            </div>
          </section>

          <section id="thresholds" aria-labelledby="h-thresholds">
            <h2 id="h-thresholds" tabIndex={-1} className="mb-2.5 px-1 text-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent">Adaptive thresholds</h2>
            <div className="cf-panel">
              <div className="grid gap-5 p-5 sm:grid-cols-2">
                {THRESHOLD_FIELDS.map((f) => (
                  <label key={f.key} className="text-sm"><span className="label">{f.label}</span>
                    <input type="number" min={f.min} max={f.max} className="input mt-1" value={T[f.key]} onChange={(e) => setT(f.key, Math.max(f.min, Math.min(f.max, +e.target.value || f.min)))} />
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3 border-t border-line p-5">
                <p className="max-w-2xl text-sm text-ink-muted">Provisional, subject to research and instructor validation. Fixed rules: passing with hints counts as guided, never independent; unlocking needs prerequisites at Applying Independently; no single response changes a status by itself (except the verification rule). Changing a threshold recomputes your whole history with the new rule.</p>
                <button className="btn btn-outline btn-sm" onClick={() => void saveSettings({ thresholds: { ...DEFAULT_THRESHOLDS } })}>Restore defaults</button>
              </div>
            </div>
          </section>

          <section id="demos" aria-labelledby="h-demos">
            <h2 id="h-demos" tabIndex={-1} className="mb-1 px-1 text-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent">Demonstration scenarios</h2>
            <p className="mb-2.5 px-1 text-[15px] text-ink-muted">Launching a scenario creates a separate demo account and signs you into it. Your own account is kept, and you can sign back in any time. Each history is built by replaying real submissions through the grader and the adaptive engine; no status is set directly.</p>
            {mode !== 'mock' ? <Callout tone="plain">Demo scenarios are not available when CForge is connected to the server.</Callout> : (
              <ul className="cf-panel divide-y divide-line">
                {DEMOS.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-5">
                    <div className="min-w-0 max-w-3xl space-y-1">
                      <h3 className="font-semibold">Scenario {d.id}: {d.title}</h3>
                      <p className="text-[15px] text-ink-muted">{d.summary}</p>
                    </div>
                    <button className="btn btn-outline btn-sm shrink-0" disabled={!!demoBusy} data-testid={`launch-demo-${d.id}`} onClick={async () => {
                      if (!(await askConfirm(`Create a demo account for scenario ${d.id} and sign in to it? Your own account and progress are kept.`))) return
                      setDemoBusy(`Building scenario ${d.id}…`)
                      try { navigate(await launchDemo(d.id, (n, of) => setDemoBusy(`Building scenario ${d.id}: replaying submission ${n} of ${of}…`))) } catch (e) { setDemoBusy(`Could not build the demo: ${e instanceof Error ? e.message : String(e)}`); return }
                      setDemoBusy('')
                    }}>Launch scenario {d.id}</button>
                  </li>
                ))}
              </ul>
            )}
            {demoBusy && <p className="mt-2 px-1 text-sm" role="status">{demoBusy}</p>}
          </section>

          <section id="data" aria-labelledby="h-data">
            <h2 id="h-data" tabIndex={-1} className="mb-2.5 px-1 text-lg font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent">Your data</h2>
            <div className="cf-panel flex flex-wrap items-center justify-between gap-3 p-5">
              <p className="max-w-xl text-[15px] text-ink-muted">Copy your attempts, drafts and settings as JSON, for example to keep a backup.</p>
              <button className="btn btn-outline" onClick={exportData}>Copy my data (JSON)</button>
              {copied && <p className="w-full text-sm text-ink-muted" role="status">{copied}</p>}
            </div>
          </section>

          <section id="danger" aria-labelledby="h-danger">
            <h2 id="h-danger" tabIndex={-1} className="mb-2.5 px-1 text-lg font-semibold text-error outline-none focus-visible:ring-2 focus-visible:ring-accent">Danger zone</h2>
            <div className="cf-panel flex flex-wrap items-center justify-between gap-3 border-error p-5">
              <div className="max-w-xl">
                <div className="font-medium">Reset progress</div>
                <p className="text-[15px] text-ink-muted">This clears all your progress. Settings stay as they are.</p>
              </div>
              <button className="btn btn-danger" data-testid="reset-progress" onClick={async () => { if (await askConfirm('Reset all progress? Every attempt, skill-check answer and draft is deleted. This cannot be undone.')) { await resetProgress(); navigate('/') } }}>Reset progress</button>
            </div>
          </section>

          <SimulatedDisclosure />
          <Callout tone="plain">Accessibility: every control is reachable with the keyboard and shows a focus ring, animations respect “reduce motion”, and colours always come with words.</Callout>
        </div>
      </div>
    </div>
  )
}
