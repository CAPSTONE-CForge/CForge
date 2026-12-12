import { useLayoutEffect, useRef, useState } from 'react'
import { useApp } from '../state/store'
import { learningPath, recommend } from '../adaptive'
import type { ObjectiveId } from '../services/api/types'
import { DiffBadge, Link, Tip, fmtTime, navigate } from '../components/primitives'
import { Icon } from '../components/icons'
import { PageHeader, Section, StatusPill } from '../components/ui'

const PATH_KINDS = new Set(['continue_practice', 'explain_concept', 'interactive_demo', 'easier_activities', 'increase_difficulty', 'reduce_assistance', 'revisit_prerequisite', 'integrated_challenge', 'resume_challenge', 'quick_check', 'verification', 'instructor_consultation', 'integration_confirmed', 'diagnostic'])

type Line = { d: string; related: 'needs' | 'opens' }

/** The adjustment kinds in the student's words (the engine's kind names stay as data). */
const KIND_LABEL: Record<string, string> = {
  continue_practice: 'Keep practising', explain_concept: 'Explanation first', interactive_demo: 'Interactive walkthrough',
  easier_activities: 'Easier activities', increase_difficulty: 'Harder activities', reduce_assistance: 'Less help',
  revisit_prerequisite: 'Back to an earlier skill', integrated_challenge: 'Integrated challenge', resume_challenge: 'Back to your challenge',
  quick_check: 'Quick check', verification: 'Show it on your own', instructor_consultation: 'Talk with your instructor',
  integration_confirmed: 'Skills combined', diagnostic: 'Skill check',
}
// lines start and end this far outside the cards, so they stay in the gutter and never touch a card or its text
const OUT = 6

export default function LearningPathPage() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const path = learningPath(model, content)
  const rec = recommend(model, content)
  const [view, setView] = useState<'map' | 'list'>('map')
  // the skill whose connector lines are drawn: the hovered or focused one, else the recommended one
  const [picked, setPicked] = useState<ObjectiveId | null>(null)
  const [allDecisions, setAllDecisions] = useState(false)
  const selected: ObjectiveId = picked ?? rec.objective ?? content.sequence[0]
  // the map is one Tab stop: arrow keys move focus between nodes (roving tabindex)
  const [focusSo, setFocusSo] = useState<ObjectiveId | null>(null)
  const cols = catalog.modules.map((m) => content.sequence.filter((x) => content.objectives[x].module === m.id))
  const focusNode = (so: ObjectiveId) => { setFocusSo(so); requestAnimationFrame(() => mapRef.current?.querySelector<HTMLElement>(`[data-node="${so}"]`)?.focus()) }
  const onNodeKey = (e: React.KeyboardEvent, x: ObjectiveId) => {
    const c = cols.findIndex((col) => col.includes(x)); const r = cols[c].indexOf(x)
    const go = (nc: number, nr: number) => { e.preventDefault(); if (cols[nc]) focusNode(cols[nc][Math.min(nr, cols[nc].length - 1)]) }
    if (e.key === 'ArrowDown' && cols[c][r + 1]) go(c, r + 1)
    else if (e.key === 'ArrowUp' && r > 0) go(c, r - 1)
    else if (e.key === 'ArrowRight') go(c + 1, r)
    else if (e.key === 'ArrowLeft') go(c - 1, r)
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(x) }
  }
  const open = (x: ObjectiveId) => { if (entry(x).unlocked) navigate(`/so/${x}`) }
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
        const ax = a.right + OUT - b.left, ay = a.top + a.height / 2 - b.top
        const cx = (sameCol ? c.right + OUT : c.left - OUT) - b.left, cy = c.top + c.height / 2 - b.top
        const bend = sameCol ? 20 : Math.max(12, Math.abs(cx - ax) / 2)
        const ca = cols.findIndex((col) => col.includes(from as ObjectiveId)), cc = cols.findIndex((col) => col.includes(to as ObjectiveId))
        if (cc - ca < 2) {
          out.push({ d: `M${ax},${ay} C${ax + bend},${ay} ${sameCol ? cx + bend : cx - bend},${cy} ${cx},${cy}`, related: kind })
          return
        }
        // a line that skips a stage crosses it through the space between two of its cards, never over one
        const mid = cols[ca + 1].map((x) => rect(x)!)
        const gaps = [mid[0].top - 5, ...mid.slice(1).map((r, i) => (mid[i].bottom + r.top) / 2), mid[mid.length - 1].bottom + 5].map((y) => y - b.top)
        const gy = gaps.reduce((best, y) => (Math.abs(y - (ay + cy) / 2) < Math.abs(best - (ay + cy) / 2) ? y : best))
        const left = mid[0].left - OUT - b.left, right = mid[0].right + OUT - b.left
        out.push({ d: `M${ax},${ay} C${left},${ay} ${ax},${gy} ${left},${gy} L${right},${gy} C${cx},${gy} ${right},${cy} ${cx},${cy}`, related: kind })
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

  return (
    <div className="space-y-8">
      <PageHeader
        title="My Learning Path"
        summary="Built from your own results."
        aboutLabel="About your learning path"
        about={<>
          <p>Objectives you have already shown are skipped, and a locked objective names the skills it still needs.</p>
          <p>On the map, point at or focus a skill to see dashed lines to the skills it needs (long dashes) and the skills it opens (short dashes).</p>
        </>}
        actions={
          <div className="hidden rounded-md border border-line p-0.5 lg:flex" role="group" aria-label="View">
            {(['map', 'list'] as const).map((v) => (
              <button key={v} className={`btn btn-sm ${view === v ? 'bg-accent-soft font-medium text-ink' : 'btn-ghost text-ink-muted'}`} aria-pressed={view === v} onClick={() => setView(v)}>{v === 'map' ? 'Map' : 'List'}</button>
            ))}
          </div>
        }
      />

      <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-[10px] bg-accent-soft p-6" aria-label="Your next step">
        <div className="min-w-0 max-w-3xl space-y-1.5">
          <p className="text-sm font-medium text-accent">Your next step</p>
          <h2 className="text-xl font-semibold leading-tight">{rec.title}</h2>
          <p className="text-[15px] text-ink-muted">{rec.reason}</p>
        </div>
        <Link to={rec.route} className="btn btn-primary">{rec.action}</Link>
      </section>

      {/* map: stages left to right, one node per objective; lines show what the selected objective needs and opens */}
      <div className={view === 'map' ? 'hidden lg:block' : 'hidden'}>
        <div ref={mapRef} className="relative">
          <p id="map-hint" className="mb-3 px-1 text-sm text-ink-muted">Use arrow keys to move between skills. Press Enter to open one.</p>
          <div className="grid grid-cols-3 gap-x-10">
            {catalog.modules.map((m) => (
              <section key={m.id} aria-label={`Stage ${m.stage}: ${m.title}`}>
                <h2 className="px-1 text-lg font-semibold leading-tight"><span className="block text-sm font-normal text-ink-muted">Stage {m.stage}</span>{m.title}</h2>
                <div className="mb-1 px-1"><Link to={`/module/${m.id}?overview`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-accent hover:underline" data-testid={`read-overview-${m.id}`}>Read the overview<span className="sr-only">: {m.title}</span></Link></div>
                <ol className="space-y-2">
                  {content.sequence.filter((x) => content.objectives[x].module === m.id).map((x) => {
                    const p = entry(x)
                    return (
                      <li key={x}>
                        <Tip label={p.reason} off={p.unlocked}>
                          <button
                            data-node={x}
                            aria-disabled={!p.unlocked || undefined}
                            aria-describedby={p.unlocked ? 'map-hint' : `lock-${x} map-hint`}
                            tabIndex={x === (focusSo ?? selected) ? 0 : -1}
                            onFocus={() => { setFocusSo(x); setPicked(x) }}
                            onMouseEnter={() => setPicked(x)}
                            onKeyDown={(e) => onNodeKey(e, x)}
                            onClick={() => open(x)}
                            className={`cf-panel block w-full px-3 py-2 text-left transition-opacity hover:border-line-strong ${p.unlocked ? '' : 'cursor-not-allowed'} ${selected === x ? '!border-accent' : related.has(x) ? '!border-line-strong' : ''}`}
                          >
                            <span className="flex items-start gap-2 text-sm leading-snug">
                              <span className="code shrink-0 text-ink-muted">{x}</span>
                              <span className="min-w-0 flex-1 font-medium">{content.objectives[x].title}</span>
                              {!p.unlocked && <Icon name="lock" size={14} className="mt-0.5 shrink-0 text-ink-muted" />}
                            </span>
                            <span className="mt-1.5 block"><StatusPill status={p.status} /></span>
                          </button>
                        </Tip>
                        {!p.unlocked && <span id={`lock-${x}`} className="sr-only">Locked. {p.reason}</span>}
                      </li>
                    )
                  })}
                </ol>
              </section>
            ))}
          </div>
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {lines.map((l, i) => <path key={i} d={l.d} fill="none" strokeWidth={2} strokeLinecap="round" strokeDasharray={l.related === 'opens' ? '2 4' : '6 4'} style={{ stroke: 'var(--ink-faint)' }} />)}
          </svg>
        </div>

      </div>

      {/* list: the same objectives in order, with the full reason (used below 1024px, or by choice) */}
      <div className={view === 'list' ? 'space-y-8' : 'space-y-8 lg:hidden'}>
        {catalog.modules.map((m) => (
          <Section key={m.id} title={<><span className="block text-sm font-normal text-ink-muted">Stage {m.stage}</span>{m.title}</>} aside={<Link to={`/module/${m.id}?overview`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-accent hover:underline" data-testid={`read-overview-${m.id}`}>Read the overview<span className="sr-only">: {m.title}</span></Link>}>
            <ol className="divide-y divide-line border-y border-line">
              {path.filter((p) => content.objectives[p.objective].module === m.id).map((p) => (
                <li key={p.objective} data-testid={`path-${p.objective}`} className="py-2">
                  <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <Link to={`/so/${p.objective}`} className="inline-flex min-h-11 min-w-0 items-center font-medium hover:underline"><span><span className="code text-ink-muted">SO {p.objective}</span> {content.objectives[p.objective].title}</span></Link>
                    <span className="flex items-center gap-2"><StatusPill status={p.status} />{p.unlocked && !p.skipped && <DiffBadge d={p.difficulty} />}</span>
                  </div>
                  <p className="flex items-start gap-1.5 text-sm text-ink-muted">{!p.unlocked && <Icon name="lock" size={14} className="mt-0.5 shrink-0" />}{p.reason}</p>
                </li>
              ))}
            </ol>
          </Section>
        ))}
      </div>

      <Section title="Path adjustments" aside={decisions.length > 5 ? <button className="-my-3 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline" onClick={() => setAllDecisions((v) => !v)}>{allDecisions ? 'Show fewer' : `View all ${decisions.length}`}</button> : undefined}>
        {shown.length ? (
          <ul className="divide-y divide-line border-y border-line" data-testid="path-adjustments">
            {shown.map((d, i) => (
              <li key={i} className="space-y-0.5 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm"><span className="font-medium">{KIND_LABEL[d.kind] ?? d.kind.replace(/_/g, ' ')}</span><span className="text-ink-muted">{fmtTime(d.ts)}</span></div>
                <div className="max-w-[75ch] text-[15px]">{d.reason}</div>
              </li>
            ))}
          </ul>
        ) : <p className="text-[15px] text-ink-muted">No adjustments yet. Each one appears here, with its reason, as soon as you submit work.</p>}
      </Section>
    </div>
  )
}
