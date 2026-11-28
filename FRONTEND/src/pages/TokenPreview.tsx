// Dev-only token preview (#/tokens). Not part of the production build. Shows the design tokens in light and dark.
import type { CSSProperties, ReactNode } from 'react'
import type { CompetencyStatus } from '../services/api/types'
import { Callout, DifficultyMeter, StatusPill, TryPill } from '../components/ui'

const STATUSES: CompetencyStatus[] = ['not_assessed', 'needs_development', 'developing', 'applying', 'demonstrated', 'needs_reinforcement']

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="cf-card" style={{ padding: 16, marginTop: 16 }}>
      <h2 className="cf-h2" style={{ marginBottom: 12 }}>{title}</h2>
      {children}
    </section>
  )
}

const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }

function Cell({ x, y, name, type, value, addr, state, note }: { x: number; y: number; name: string; type: string; value: string; addr: string; state?: 'changed' | 'invalid' | 'dead'; note?: string }) {
  const edge = state === 'invalid' ? 'var(--error)' : 'var(--line-strong)'
  return (
    <div className="cf-mono" style={{ position: 'absolute', left: x, top: y, width: 176, padding: '6px 8px', background: 'var(--surface)', border: `1px ${state === 'dead' ? 'dashed' : 'solid'} ${edge}`, borderRadius: 6, boxShadow: state === 'changed' ? '-3px 0 0 var(--accent)' : undefined }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
        <span style={{ fontWeight: 500 }}>{name}</span>
        <span style={{ color: 'var(--ink-faint)', fontSize: 12 }}>{type}</span>
      </div>
      <div style={{ marginTop: 4, padding: '2px 6px', borderRadius: 4, fontSize: 13, background: state === 'changed' ? 'var(--accent-soft)' : 'var(--sunken)', color: state === 'invalid' ? 'var(--error)' : 'var(--ink)' }}>{value}</div>
      <div style={{ marginTop: 3, fontSize: 12, color: state === 'invalid' ? 'var(--error)' : 'var(--ink-faint)' }}>{note ?? addr}</div>
    </div>
  )
}

function MemoryDemo() {
  return (
    <div style={{ position: 'relative', width: 560, height: 212, maxWidth: '100%' }}>
      <svg width="560" height="212" style={{ position: 'absolute', inset: 0 }} aria-hidden>
        <defs>
          <marker id="arr-ok" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" style={{ fill: 'var(--accent)' }} /></marker>
          <marker id="arr-bad" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" style={{ fill: 'var(--error)' }} /></marker>
        </defs>
        <path d="M200,155 C258,155 258,51 202,51" fill="none" strokeWidth="2" markerEnd="url(#arr-ok)" style={{ stroke: 'var(--accent)' }} />
        <path d="M514,155 C560,155 560,51 516,51" fill="none" strokeWidth="2" strokeDasharray="5 4" markerEnd="url(#arr-bad)" style={{ stroke: 'var(--error)' }} transform="translate(-40 0)" />
      </svg>
      <Cell x={24} y={14} name="score" type="int" value="75" addr="0x7ffe0010" state="changed" />
      <Cell x={24} y={118} name="p" type="int *" value="0x7ffe0010" addr="" note="→ score (valid)" />
      <Cell x={300} y={14} name="block #1" type="freed" value="—" addr="" state="dead" note="released by free()" />
      <Cell x={300} y={118} name="q" type="int *" value="0x5000" addr="" state="invalid" note="→ freed block (invalid)" />
    </div>
  )
}

function Panel({ mode }: { mode: 'light' | 'dark' }) {
  return (
    <div className={`cf-scope ${mode === 'dark' ? 'dark' : ''}`} style={{ padding: 24 }}>
      <h1 className="cf-h1">{mode === 'light' ? 'Light' : 'Dark'} — design tokens</h1>
      <p className="cf-secondary" style={{ color: 'var(--ink-muted)', marginTop: 4 }}>Body 16px, secondary 14px, meta 12px. Colour carries meaning only, always with text.</p>

      <Section title="Buttons">
        <div style={row}>
          <button className="cf-btn cf-btn-primary">Check My Skill</button>
          <button className="cf-btn cf-btn-secondary">Run &amp; Visualize</button>
          <button className="cf-btn cf-btn-ghost">Reset</button>
          <button className="cf-btn cf-btn-danger">Reset progress</button>
          <button className="cf-btn cf-btn-primary" disabled>Checking…</button>
        </div>
      </Section>

      <Section title="Competency status">
        <div style={row}>{STATUSES.map((s) => <StatusPill key={s} status={s} />)}</div>
      </Section>

      <Section title="Difficulty, and guided or independent">
        <div style={{ ...row, gap: 20 }}>
          <DifficultyMeter level="easy" />
          <DifficultyMeter level="medium" />
          <DifficultyMeter level="hard" />
          <TryPill kind="independent" />
          <TryPill kind="guided" />
        </div>
      </Section>

      <Section title="Notices">
        <div style={{ display: 'grid', gap: 10 }}>
          <Callout tone="warn" title="Reinforcement in progress">“gets an address with &amp;” · 1 of 2 independent successes · original challenge saved.</Callout>
          <Callout tone="error" title="Weak sub-skill: gets an address with &amp;">Line 13 did not compile: passing argument 1 of 'update' makes pointer from integer.</Callout>
          <Callout tone="info" title="Predict first">Type what the program prints before you run it.</Callout>
          <Callout tone="ok" title="Skill shown independently">No hints were used on this try.</Callout>
        </div>
      </Section>

      <Section title="Memory cells and pointer arrows">
        <MemoryDemo />
        <p className="cf-meta" style={{ marginTop: 8 }}>Solid accent arrow = valid pointer. Dashed red arrow plus the words “invalid” = dangling pointer.</p>
      </Section>

      <Section title="Panel text sizes (Workspace)">
        <p className="cf-secondary">14px for panel body text, test results and the tutor.</p>
        <p className="cf-mono" style={{ fontSize: 13, marginTop: 6, padding: '6px 8px' }}>int old = update(&amp;score);</p>
      </Section>
    </div>
  )
}

export default function TokenPreview() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(600px, 1fr))' }}>
      <Panel mode="light" />
      <Panel mode="dark" />
    </div>
  )
}
