import { useLayoutEffect, useRef, useState } from 'react'
import { useApp } from '../state/store'
import { learningPath, recommend } from '../adaptive'
import type { ObjectiveId } from '../services/api/types'
import { DiffBadge, Link, fmtTime } from '../components/primitives'
import { Icon } from '../components/icons'
import { PageHeader, Panel, STATUS_VAR, StatusPill } from '../components/ui'

const PATH_KINDS = new Set(['continue_practice', 'explain_concept', 'interactive_demo', 'easier_activities', 'increase_difficulty', 'reduce_assistance', 'revisit_prerequisite', 'integrated_challenge', 'resume_challenge', 'quick_check', 'verification', 'instructor_consultation', 'integration_confirmed', 'diagnostic'])

type Line = { d: string; related: 'needs' | 'opens' }

export default function LearningPathPage() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const path = learningPath(model, content)
  const rec = recommend(model, content)
  const [view, setView] = useState<'map' | 'list'>('map')
  const [picked, setPicked] = useState<ObjectiveId | null>(null)
  const [allDecisions, setAllDecisions] = useState(false)
  const selected: ObjectiveId = picked ?? rec.objective ?? content.sequence[0]
  // the map is one Tab stop: arrow keys move focus between nodes (roving tabindex)
  const [focusSo, setFocusSo] = useState<ObjectiveId | null>(null)
  const cols = catalog.modules.map((m) => content.sequence.filter((x) => content.objectives[x].module === m.id))
  const focusNode = (so: ObjectiveId) => { setFocusSo(so); requestAnimationFrame(() => mapRef.current?.querySelector<HTMLElement>(`[data-node="${so}"]`)?.focus()) }
  const headingRef = useRef<HTMLHeadingElement>(null)
  const onNodeKey = (e: React.KeyboardEvent, x: ObjectiveId) => {
    const c = cols.findIndex((col) => col.includes(x)); const r = cols[c].indexOf(x)
    const go = (nc: number, nr: number) => { e.preventDefault(); if (cols[nc]) focusNode(cols[nc][Math.min(nr, cols[nc].length - 1)]) }
    if (e.key === 'ArrowDown' && cols[c][r + 1]) go(c, r + 1)
    else if (e.key === 'ArrowUp' && r > 0) go(c, r - 1)
    else if (e.key === 'ArrowRight') go(c + 1, r)
    else if (e.key === 'ArrowLeft') go(c - 1, r)
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(x); setFocusSo(x); requestAnimationFrame(() => headingRef.current?.focus()) }
  }
  const entry = (so: ObjectiveId) => path.find((p) => p.objective === so)!
  const needs = content.objectives[selected].prereqs as ObjectiveId[]
  const opens = content.sequence.filter((o) => (content.objectives[o].prereqs as ObjectiveId[]).includes(selected))
  const related = new Set<ObjectiveId>([selected, ...needs, ...opens])

  const decisions = model.decisions.filter((d) => PATH_KINDS.has(d.kind)).reverse()
  const shown = allDecisions ? decisions : decisions.slice(0, 5)

  // lines from the selected skill to what it needs and what it opens, measured from the rendered nodes
  const mapRef = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<Line[]>([])
  useLayoutEffect(() => {
    const box = mapRef.current
    if (!box || view !== 'map') return
    const draw = () => {
      const b = box.getBoundingClientRect()
      const rect = (so: string) => box.querySelector(`[data-node="${so}"]`)?.getBoundingClientRect()
      const out: Line[] = []
      const link = (from: string, to: string, kind: Line['related']) => {
        const a = rect(from); const c = rect(to)
        if (!a || !c) return
        const sameCol = Math.abs(a.left - c.left) < 8
        const ax = (sameCol ? a.right : a.right) - b.left, ay = a.top + a.height / 2 - b.top
        const cx = (sameCol ? c.right : c.left) - b.left, cy = c.top + c.height / 2 - b.top
        const bend = sameCol ? 28 : Math.max(24, Math.abs(cx - ax) / 2)
        out.push({ d: `M${ax},${ay} C${ax + bend},${ay} ${sameCol ? cx + bend : cx - bend},${cy} ${cx},${cy}`, related: kind })
      }
      needs.forEach((p) => link(p, selected, 'needs'))
      opens.forEach((o) => link(selected, o, 'opens'))
      setLines(out)
    }
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(box)
    return () => ro.disconnect()
  }, [view, selected, needs.join(), opens.join()]) // eslint-disable-line react-hooks/exhaustive-deps

  const sel = entry(selected)
  const so = content.objectives[selected]

  return (
    <div className="space-y-8">
      <PageHeader
        title="My Learning Path"
        summary="Built from your own results. Objectives you have already shown are skipped, and a locked objective names the skills it still needs."
        actions={
          <div className="hidden rounded-md border border-line p-0.5 lg:flex" role="group" aria-label="View">
            {(['map', 'list'] as const).map((v) => (
              <button key={v} className={`btn btn-sm ${view === v ? 'bg-accent-soft font-medium text-ink' : 'btn-ghost text-ink-muted'}`} aria-pressed={view === v} onClick={() => setView(v)}>{v === 'map' ? 'Map' : 'List'}</button>
            ))}
          </div>
        }
      />

      <section className="cf-panel flex flex-wrap items-center justify-between gap-x-8 gap-y-3 p-5 shadow-[inset_4px_0_0_var(--accent),var(--shadow-rest)]" aria-label="Your next step">
        <div className="min-w-0 max-w-3xl space-y-1">
          <p className="text-sm font-medium text-accent">Your next step</p>
          <h2 className="text-lg font-semibold leading-tight">{rec.title}</h2>
          <p className="text-[15px] text-ink-muted">{rec.reason}</p>
        </div>
        <Link to={rec.route} className="btn btn-primary">{rec.action}</Link>
      </section>

      {/* map: stages left to right, one node per objective; lines show what the selected objective needs and opens */}
      <div className={view === 'map' ? 'hidden lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-6' : 'hidden'}>
        <div ref={mapRef} className="relative">
          <p id="map-hint" className="mb-3 px-1 text-sm text-ink-muted">Use arrow keys to move between skills. Press Enter to see its details.</p>
          <div className="grid grid-cols-3 gap-x-10">
            {catalog.modules.map((m) => (
              <section key={m.id} aria-label={`Stage ${m.stage}: ${m.title}`}>
                <h2 className="mb-2.5 px-1 text-lg font-semibold leading-tight"><span className="block text-sm font-normal text-ink-muted">Stage {m.stage}</span>{m.title}</h2>
                <ol className="space-y-2">
                  {content.sequence.filter((x) => content.objectives[x].module === m.id).map((x) => {
                    const p = entry(x)
                    return (
                      <li key={x}>
                        <button
                          data-node={x}
                          aria-pressed={selected === x}
                          aria-describedby="map-hint"
                          tabIndex={x === (focusSo ?? selected) ? 0 : -1}
                          onFocus={() => setFocusSo(x)}
                          onKeyDown={(e) => onNodeKey(e, x)}
                          onClick={() => setPicked(x)}
                          className={`cf-panel block w-full px-3 py-2 text-left transition-opacity hover:border-line-strong ${selected === x ? '!border-accent' : related.has(x) ? '!border-line-strong' : ''}`}
                          style={{ boxShadow: `inset 4px 0 0 ${STATUS_VAR[p.status]}, var(--shadow-rest), var(--edge-light)` }}
                        >
                          <span className="flex items-start gap-2 text-sm leading-snug">
                            <span className="code shrink-0 text-ink-muted">{x}</span>
                            <span className="min-w-0 flex-1 font-medium">{content.objectives[x].title}</span>
                            {!p.unlocked && <Icon name="lock" size={14} className="mt-0.5 shrink-0 text-ink-muted" />}
                          </span>
                          <span className="mt-1.5 block"><StatusPill status={p.status} /></span>
                        </button>
                      </li>
                    )
                  })}
                </ol>
              </section>
            ))}
          </div>
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {lines.map((l, i) => <path key={i} d={l.d} fill="none" strokeWidth={2} strokeDasharray={l.related === 'opens' ? '5 4' : undefined} style={{ stroke: 'var(--accent)' }} />)}
          </svg>
        </div>

        <aside className="self-start lg:sticky lg:top-20" aria-label="Selected objective" onKeyDown={(e) => { if (e.key === 'Escape') focusNode(selected) }}>
          <div className="cf-panel space-y-3 p-5" style={{ boxShadow: `inset 4px 0 0 ${STATUS_VAR[sel.status]}, var(--shadow-rest), var(--edge-light)` }}>
            <div>
              <div className="code text-sm text-ink-muted">SO {selected}</div>
              <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold leading-snug outline-none focus-visible:ring-2 focus-visible:ring-accent">{so.title}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2"><StatusPill status={sel.status} />{sel.unlocked && !sel.skipped && <DiffBadge d={sel.difficulty} />}</div>
            <p className="text-[15px] text-ink-muted">{sel.reason}</p>
            {needs.length > 0 && (
              <div>
                <h3 className="mb-1 text-sm font-medium">Needs</h3>
                <ul className="space-y-1 text-sm">{needs.map((p) => <li key={p} className="flex items-center justify-between gap-2"><Link to={`/so/${p}`} className="hover:underline">SO {p}</Link><StatusPill status={entry(p).status} /></li>)}</ul>
              </div>
            )}
            {opens.length > 0 && (
              <div>
                <h3 className="mb-1 text-sm font-medium">Opens</h3>
                <ul className="flex flex-wrap gap-x-3 gap-y-1 text-sm">{opens.map((o) => <li key={o}><Link to={`/so/${o}`} className="hover:underline">SO {o}</Link></li>)}</ul>
              </div>
            )}
            <Link to={`/so/${selected}`} className="btn btn-outline w-full">Open this objective</Link>
          </div>
        </aside>
      </div>

      {/* list: the same objectives in order, with the full reason (used below 1024px, or by choice) */}
      <div className={view === 'list' ? 'space-y-8' : 'space-y-8 lg:hidden'}>
        {catalog.modules.map((m) => (
          <Panel key={m.id} title={`Stage ${m.stage} · ${m.title}`}>
            <ol className="divide-y divide-line">
              {path.filter((p) => content.objectives[p.objective].module === m.id).map((p) => (
                <li key={p.objective} data-testid={`path-${p.objective}`} className="space-y-1 px-5 py-3" style={{ boxShadow: `inset 4px 0 0 ${STATUS_VAR[p.status]}` }}>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <Link to={`/so/${p.objective}`} className="min-w-0 font-medium hover:underline"><span className="code text-ink-muted">SO {p.objective}</span> {content.objectives[p.objective].title}</Link>
                    <span className="flex items-center gap-2"><StatusPill status={p.status} />{p.unlocked && !p.skipped && <DiffBadge d={p.difficulty} />}</span>
                  </div>
                  <p className="flex items-start gap-1.5 text-sm text-ink-muted">{!p.unlocked && <Icon name="lock" size={14} className="mt-0.5 shrink-0" />}{p.reason}</p>
                </li>
              ))}
            </ol>
          </Panel>
        ))}
      </div>

      <Panel title="Path adjustments" aside={decisions.length > 5 ? <button className="text-sm font-medium text-accent hover:underline" onClick={() => setAllDecisions((v) => !v)}>{allDecisions ? 'Show fewer' : `View all ${decisions.length} →`}</button> : undefined}>
        {shown.length ? (
          <ul className="divide-y divide-line" data-testid="path-adjustments">
            {shown.map((d, i) => (
              <li key={i} className="space-y-0.5 px-5 py-3">
                <div className="text-sm text-ink-muted">{d.kind.replace(/_/g, ' ')} · {fmtTime(d.ts)}</div>
                <div className="text-[15px]">{d.reason}</div>
              </li>
            ))}
          </ul>
        ) : <p className="p-5 text-[15px] text-ink-muted">No adjustments yet. Each one appears here, with its reason, as soon as you submit work.</p>}
      </Panel>
    </div>
  )
}
