import { useState } from 'react'
import { DEFAULT_THRESHOLDS, type Thresholds } from '../services/api/types'
import { getState, logout, resetProgress, saveSettings, useApp } from '../state/store'
import { askConfirm } from '../components/confirm'
import { Card, Notice, navigate } from '../components/primitives'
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

export default function Settings() {
  const student = useApp((s) => s.student)!
  const settings = useApp((s) => s.settings)
  const content = useApp((s) => s.content)!
  const [copied, setCopied] = useState('')
  const [demoBusy, setDemoBusy] = useState('')
  const mode = useApp((s) => s.mode)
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
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Profile and Settings</h1>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Profile">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-slate-600 dark:text-slate-400">Name</dt><dd>{student.displayName}</dd>
            <dt className="text-slate-600 dark:text-slate-400">Email</dt><dd>{student.email}</dd>
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="label">Theme</span>
            <button className="btn-outline btn-sm min-h-[40px]" onClick={() => void saveSettings({ theme: 'light' })} aria-pressed={settings.theme === 'light'}>Light</button>
            <button className="btn-outline btn-sm min-h-[40px]" onClick={() => void saveSettings({ theme: 'dark' })} aria-pressed={settings.theme === 'dark'}>Dark</button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="label">Voiceover</span>
            <button className="btn-outline btn-sm min-h-[40px]" aria-pressed={settings.voice.enabled} onClick={() => void saveSettings({ voice: { ...settings.voice, enabled: !settings.voice.enabled } })}>{settings.voice.enabled ? 'On' : 'Off'}</button>
            <label className="flex items-center gap-2"><span className="label">Rate</span>
              <input type="range" min={0.6} max={1.6} step={0.1} value={settings.voice.rate} onChange={(e) => void saveSettings({ voice: { ...settings.voice, rate: +e.target.value } })} className="accent-brand-600" aria-label="Voice rate" />
              <span>{settings.voice.rate.toFixed(1)}×</span>
            </label>
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Voiceover uses your browser’s text-to-speech and is off for Hard activities.</p>
          <button className="btn-ghost btn-sm mt-4" onClick={() => void logout()}>Sign out</button>
        </Card>
        <Card title="Reset progress">
          <p className="text-sm">Restore a brand-new student: 0/23 objectives, 0/{content.totalActivities} activities, 0% overall, every competency Not Assessed. Settings stay as they are.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn min-h-[44px] bg-rose-700 text-white hover:bg-rose-800" data-testid="reset-progress" onClick={async () => { if (await askConfirm('Reset all progress? Every attempt, skill-check answer and draft is deleted. This cannot be undone.')) { await resetProgress(); navigate('/') } }}>Reset progress</button>
            <button className="btn-outline min-h-[44px]" onClick={exportData}>Copy my data (JSON)</button>
          </div>
          {copied && <p className="mt-2 text-xs text-slate-600 dark:text-slate-400" role="status">{copied}</p>}
        </Card>
      </div>
      <Card title="Demonstration scenarios" sub="Demo data — simulated student. Separate from the default new-student experience.">
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-400">Launching a scenario creates a separate demo account and signs you into it; your own account is kept (sign back in any time). Its history is built by replaying real submissions through the grader and the adaptive engine — no status is set directly.</p>
        {mode !== 'mock' ? <Notice tone="slate">Demo scenarios need the mock content (reference solutions), so they are available in mock mode only.</Notice> : (
          <div className="grid gap-3 md:grid-cols-2">
            {DEMOS.map((d) => (
              <div key={d.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <div className="font-semibold">{d.id} — {d.title}</div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{d.summary}</p>
                <button className="btn-outline btn-sm mt-2 min-h-[40px]" disabled={!!demoBusy} data-testid={`launch-demo-${d.id}`} onClick={async () => {
                  if (!(await askConfirm(`Create a demo account for scenario ${d.id} and sign in to it? Your own account and progress are kept.`))) return
                  setDemoBusy(`Building scenario ${d.id}…`)
                  try { navigate(await launchDemo(d.id, (n, of) => setDemoBusy(`Building scenario ${d.id}: replaying submission ${n} of ${of}…`))) } catch (e) { setDemoBusy(`Could not build the demo: ${e instanceof Error ? e.message : String(e)}`); return }
                  setDemoBusy('')
                }}>Launch scenario {d.id}</button>
              </div>
            ))}
            <p className="text-xs text-slate-500 md:col-span-2">Scenarios A, B and E follow in Phase 7.</p>
          </div>
        )}
        {demoBusy && <p className="mt-2 text-sm" role="status">{demoBusy}</p>}
      </Card>
      <Card title="Adaptive thresholds" sub="Provisional — subject to research and instructor validation.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {THRESHOLD_FIELDS.map((f) => (
            <label key={f.key} className="text-sm"><span className="label">{f.label}</span>
              <input type="number" min={f.min} max={f.max} className="input mt-1" value={T[f.key]} onChange={(e) => setT(f.key, Math.max(f.min, Math.min(f.max, +e.target.value || f.min)))} />
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Fixed rules: passing with hints counts as guided, never independent; unlocking needs prerequisites at Applying Independently; no single response changes a status by itself (except the verification rule); percentages are never validated measures of competency. Changing a threshold recomputes your whole history with the new rule.</p>
        <button className="btn-ghost btn-sm mt-3" onClick={() => void saveSettings({ thresholds: { ...DEFAULT_THRESHOLDS } })}>Restore defaults</button>
      </Card>
      <SimulatedDisclosure />
      <Notice tone="slate">Accessibility: every control is keyboard reachable with a visible focus ring; animations respect “reduce motion”; colours are always paired with text.</Notice>
    </div>
  )
}
