import { Icon, Mark } from '../components/icons'
import { Suspense, lazy, useState } from 'react'
import type { Difficulty, ModuleId, ObjectiveId } from '../services/api/types'
import { useApp } from '../state/store'
import { activityAccess, atLeastApplying, isUnlocked, pickActivity, recommend, reinforcementPath, statusOf } from '../adaptive'
import { DiffBadge, Link, Notice, Pill, Tabs, fmtTime, useRoute } from '../components/primitives'
import { ActivityRow, EmptyState, LockNote, PageHeader, Panel, ProgressRing, StatusPill } from '../components/ui'

const Overview = lazy(() => import('./Overview'))

const SKILL_TONE = { not_seen: 'slate', shown: 'sky', developed: 'emerald', weak: 'rose', reinforcing: 'amber' } as const
const SKILL_LABEL = { not_seen: 'no evidence yet', shown: 'shown', developed: 'developed', weak: 'weak', reinforcing: 'reinforcing' } as const

export function ModulePage({ id }: { id: ModuleId }) {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const route = useRoute()
  const [showLocked, setShowLocked] = useState(false)
  const m = catalog.modules.find((x) => x.id === id)
  if (!m) return <Notice tone="rose" title="Unknown module">That module does not exist. Pick one from the sidebar.</Notice>
  const objs = content.sequence.filter((o) => content.objectives[o].module === id)
  const open = objs.filter((o) => isUnlocked(model, content, o))
  const locked = objs.filter((o) => !isUnlocked(model, content, o))
  const rec = recommend(model, content)
  const nextHere = rec.objective && objs.includes(rec.objective) ? rec.objective : undefined
  const applying = objs.filter((o) => atLeastApplying(model, o)).length
  // Start practice: the first open objective not yet demonstrated (else the first open one); with none open, the first
  // objective's page, which says what it needs
  const target = open.find((o) => statusOf(model, o) !== 'demonstrated') ?? open[0]
  const start = target
    ? { to: `/so/${target}`, label: 'Start practice', upNext: `SO ${target} ${content.objectives[target].title}` }
    : { to: `/so/${objs[0]}`, label: 'See what this module needs', note: 'Nothing in this module is open yet. It opens after the skills it builds on.' }
  const focus = /[?&]overview(=|&|$)/.test(route)
  const card = (o: ObjectiveId) => {
    const obj = catalog.objectives.find((x) => x.id === o)!
    const st = statusOf(model, o)
    const un = isUnlocked(model, content, o)
    const total = (content.byObjective[o] ?? []).length
    const done = (content.byObjective[o] ?? []).filter((a) => model.passedActivities.has(a.id)).length
    return (
      <li key={o} className="cf-panel flex flex-col gap-3 p-5" data-next={o === nextHere ? 'true' : undefined} style={o === nextHere ? { boxShadow: '0 0 0 1.5px var(--accent), var(--shadow-rest), var(--edge-light)' } : undefined}>
        <div>
          {o === nextHere && <div className="mb-1.5 text-sm font-medium text-accent">Your next objective</div>}
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm text-ink-muted">
              <span className="code whitespace-nowrap">SO {o}</span>
              {obj.kind === 'integrated' && <span>Integrated objective</span>}
            </span>
            <StatusPill status={st} />
          </div>
          <Link to={`/so/${o}`} className="flex min-h-11 items-center text-lg font-semibold leading-snug hover:underline">{obj.title}</Link>
        </div>
        <p className="text-[15px] text-ink-muted">{obj.what}</p>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-3">
          <ProgressRing value={done} total={total} label="activities" />
          {un ? <span className="flex items-center gap-2 text-sm text-ink-muted">Next level <DiffBadge d={model.objectives[o].recommendedDifficulty} /></span> : <LockNote so={o} />}
        </div>
        {o === nextHere && <Link to={rec.route} className="btn btn-outline w-full">{rec.action}</Link>}
      </li>
    )
  }
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={`Stage ${m.stage} of 3`} title={m.title} summary={<span data-testid="module-progress">{applying} of {objs.length} objectives at Applying Independently or higher</span>} />
      <section className="cf-panel grid gap-x-8 gap-y-5 p-6 md:grid-cols-3" aria-labelledby="about-module">
        <h2 id="about-module" className="sr-only">About this module</h2>
        <div><h3 className="text-base font-semibold">What you develop</h3><p className="mt-1.5 text-base leading-relaxed">{m.summary}</p></div>
        <div><h3 className="text-base font-semibold">Why it matters</h3><p className="mt-1.5 text-base leading-relaxed">{m.why}</p></div>
        <div><h3 className="text-base font-semibold">How it connects</h3><p className="mt-1.5 text-base leading-relaxed">{m.next}</p></div>
      </section>
      <Suspense fallback={<div className="cf-panel h-11" />}><Overview key={`${id}|${focus}`} module={id} focus={focus} start={start} /></Suspense>
      <section aria-label="Available now">
        <div className="mb-3 flex items-baseline justify-between gap-4 px-1"><h2 className="text-lg font-semibold">Available now</h2><span className="text-sm text-ink-muted">{open.length} of {objs.length} objectives open</span></div>
        {open.length ? <ul className="grid gap-4 md:grid-cols-2 md:items-start">{[...open].sort((x, y) => Number(y === nextHere) - Number(x === nextHere)).map(card)}</ul> : <div className="cf-panel"><EmptyState>Nothing in this module is open yet. Each objective below says which earlier skills it needs.</EmptyState></div>}
      </section>
      {locked.length > 0 && (
        <section aria-label="Locked">
          {/* closed on every visit: what is open now comes first */}
          <h2 className="mb-3 text-lg font-semibold">
            <button type="button" className="btn btn-ghost -ml-2 gap-2 px-2 text-lg font-semibold text-ink" aria-expanded={showLocked} aria-controls="locked-objectives" onClick={() => setShowLocked(!showLocked)}>
              <Icon name="chevronRight" size={18} className={`transition-transform ${showLocked ? 'rotate-90' : ''}`} />{showLocked ? 'Hide' : 'Show'} locked objectives ({locked.length})
            </button>
          </h2>
          <ul id="locked-objectives" className={`${showLocked ? 'grid' : 'hidden'} gap-4 md:grid-cols-2 md:items-start`}>{locked.map(card)}</ul>
        </section>
      )}
    </div>
  )
}

const STEPS = [
  ['Explain', 'Read what the skill is and why it matters'],
  ['Demonstrate', 'Watch how it works in a laboratory'],
  ['Guide', 'Use hints while you practise'],
  ['Explore', 'Try it yourself in a laboratory'],
  ['Practice', 'Easy and Medium activities'],
  ['Apply', 'Hard activities, without help'],
  ['Assess', 'Your status updates from independent work'],
] as const

export function ObjectivePage({ so }: { so: ObjectiveId }) {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const obj = catalog.objectives.find((x) => x.id === so)
  const rec = model.objectives[so]
  const [tab, setTab] = useState<Difficulty>(rec?.recommendedDifficulty ?? 'easy')
  if (!obj || !rec) return <Notice tone="rose">Unknown objective.</Notice>
  const st = statusOf(model, so)
  const un = isUnlocked(model, content, so)
  const next = un ? pickActivity(model, content, so) : undefined
  const rem = model.remediation
  const remHere = rem && rem.objective === so && rem.stage === 'reinforce'
  const path = remHere ? reinforcementPath(model, content) : []
  const skills = catalog.subSkills.filter((s) => s.objective === so)
  const combined = obj.kind === 'integrated' ? [...new Set((content.byObjective[so] ?? []).flatMap((a) => [...(content.activitySkills[a.id] ?? [])]))].filter((s) => content.subSkills[s]) : []
  const list = (content.byObjective[so] ?? []).filter((a) => a.difficulty === tab)
  const at = model.attempts.filter((a) => a.objective === so)
  const module = catalog.modules.find((m) => m.id === obj.module)!
  const firstInModule = content.sequence.find((o) => content.objectives[o].module === obj.module) === so
  // where the student is, from real data: no work yet -> Explain; below Applying Independently -> Practice; then Apply; Demonstrated -> Assess
  const step = !at.length ? 0 : st === 'demonstrated' ? 6 : st === 'applying' ? 5 : 4
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={<>Stage {module.stage} of {catalog.modules.length} · {module.title}</>}
        title={<><span className="code text-xl text-ink-muted">SO {so}</span> {obj.title}</>}
        summary={<span className="flex flex-wrap items-center gap-x-3 gap-y-1"><StatusPill status={st} />{un && <span>Recommended level <DiffBadge d={rec.recommendedDifficulty} /></span>}{obj.kind === 'integrated' && <span>Integrated objective</span>}</span>}
        actions={next && !rem ? <Link to={`/activity/${next.id}`} className="btn btn-primary">Practice next activity</Link> : undefined}
      />

      <ol className="cf-panel grid divide-y divide-line sm:grid-cols-4 sm:divide-y-0 lg:grid-cols-7 lg:divide-x" aria-label="How this objective works">
        {STEPS.map(([name, hint], i) => (
          <li key={name} aria-current={i === step ? 'step' : undefined} className={`p-3 ${i === step ? 'bg-accent-soft' : ''}`}>
            <div className={`text-sm ${i === step ? 'font-semibold' : 'font-medium'}`}><span className="text-ink-muted">{i + 1}</span> {name}{i === step && <span className="sr-only"> (you are here)</span>}</div>
            <div className="mt-0.5 text-sm text-ink-muted">{hint}</div>
          </li>
        ))}
      </ol>

      {!un && (
        <div className="cf-notice flex flex-wrap items-center gap-x-4 gap-y-1" data-tone="warn">
          <LockNote so={so} />
          <span className="text-sm">You can still read the overview and use the laboratory.</span>
        </div>
      )}
      {remHere && rem && (
        <section className="cf-panel space-y-3 p-5 shadow-[inset_4px_0_0_var(--warn),var(--shadow-rest)]" aria-label="Targeted reinforcement">
          <h2 className="text-lg font-semibold">Targeted reinforcement: “{content.subSkills[rem.subSkill]?.label}”</h2>
          <p className="text-[15px] text-ink-muted">{catalog.subSkills.find((s) => s.id === rem.subSkill)?.explanation}</p>
          <p className="text-[15px]">Strengthen only this sub-skill, not the whole module: a short round (hints are fine), then one check on an activity you have not seen, without help{rem.failedCycles ? ` (cycle ${rem.failedCycles + 1})` : ''}. Then you resume your saved challenge.</p>
          <div className="flex flex-wrap gap-2">
            {path.map((a, i) => <Link key={a.id} to={`/activity/${a.id}`} className={`btn btn-sm ${i === 0 ? 'btn-primary' : 'btn-outline'}`}>{a.title}</Link>)}
            {content.subSkills[rem.subSkill]?.demo && <Link to={`/labs/${content.subSkills[rem.subSkill]!.demo}`} className="btn btn-outline btn-sm">Interactive demonstration (lab)</Link>}
          </div>
        </section>
      )}

      <Panel title="About this objective" aside={firstInModule ? <Link to={`/module/${obj.module}?overview`} className="inline-flex min-h-[44px] items-center text-sm font-medium text-accent hover:underline" data-testid="read-overview">Read the overview<span className="sr-only">: {module.title}</span></Link> : undefined}>
        <div className="grid divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="space-y-2 p-5">
            <h3 className="font-semibold">What you will develop</h3>
            <p className="text-[15px] text-ink-muted">{obj.what}</p>
            <ul className="space-y-1 text-[15px]">{obj.competencies.map((c) => <li key={c}><Mark ok />{c}</li>)}</ul>
          </div>
          <div className="space-y-2 p-5"><h3 className="font-semibold">Why it matters</h3><p className="text-[15px] text-ink-muted">{obj.why}</p></div>
          <div className="space-y-2 p-5">
            <h3 className="font-semibold">How it connects</h3>
            <p className="text-[15px] text-ink-muted">{obj.next}</p>
            <div className="text-sm font-medium">Needs first</div>
            {obj.prereqs.length
              ? <ul className="space-y-1.5">{obj.prereqs.map((p) => <li key={p} className="flex flex-wrap items-center justify-between gap-2 text-sm"><Link to={`/so/${p}`} className="hover:underline">SO {p}{obj.gates?.includes(p) ? <span className="text-ink-muted"> · sequencing gate</span> : null}</Link><StatusPill status={statusOf(model, p)} /></li>)}</ul>
              : <p className="text-sm text-ink-muted">Nothing. This is a starting skill.</p>}
          </div>
        </div>
      </Panel>

      {skills.length > 0 && (
        <Panel title="Sub-skills" aside={<span className="text-sm text-ink-muted">CForge checks and reinforces these one by one</span>}>
          <ul className={`grid divide-y divide-line md:divide-y-0 ${skills.length === 3 ? 'md:grid-cols-3 md:divide-x' : 'md:grid-cols-2'}`}>
            {skills.map((s) => {
              const r = model.subSkills[s.id]
              return (
                <li key={s.id} className={`space-y-1 p-5 ${skills.length === 3 ? '' : 'md:[&:nth-child(n+3)]:border-t md:[&:nth-child(n+3)]:border-line'}`} data-testid={`subskill-${s.id}`}>
                  <div className="flex items-start justify-between gap-3"><span className="font-medium">{s.label}</span><span className="shrink-0 whitespace-nowrap"><Pill tone={SKILL_TONE[r.status]}>{SKILL_LABEL[r.status]}</Pill></span></div>
                  <p className="text-[15px] text-ink-muted">{s.explanation}</p>
                  <div className="text-sm text-ink-muted">Independent {r.independentSuccesses} · guided {r.guidedSuccesses} · errors {r.errors}</div>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}
      {combined.length > 0 && (
        <Panel title="Sub-skills this objective combines">
          <div className="flex flex-wrap gap-2 p-5">{combined.map((s) => <Pill key={s} tone="violet">{content.subSkills[s].label} · SO {content.subSkills[s].objective}</Pill>)}</div>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Panel title="Activities" aside={<span className="text-sm text-ink-muted">5 Easy · 5 Medium · 5 Hard</span>}>
          <div className="border-b border-line px-5 pt-3">
            <Tabs value={tab} onChange={setTab} tabs={(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => ({ id: d, label: <span className="capitalize">{d} ({(content.byObjective[so] ?? []).filter((a) => a.difficulty === d && model.passedActivities.has(a.id)).length}/{(content.byObjective[so] ?? []).filter((a) => a.difficulty === d).length})</span> }))} />
          </div>
          <ul className="divide-y divide-line">
            {list.map((a) => {
              const tries = at.filter((x) => x.activityId === a.id)
              const ok = tries.find((x) => x.passed)
              const acc = activityAccess(model, content, a.id)
              return <ActivityRow key={a.id} title={a.title} to={acc.allowed ? `/activity/${a.id}` : undefined} lockedReason={acc.allowed ? undefined : acc.reason} kind={a.kind} recommended={next?.id === a.id} submissions={tries.length} state={ok ? (ok.independent ? 'independent' : 'guided') : tries.length ? 'tried' : 'new'} />
            })}
          </ul>
        </Panel>
        <Panel title="Your record">
          <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 p-5 text-sm">
            <dt className="text-ink-muted">Activities attempted</dt><dd>{rec.activitiesAttempted}</dd>
            <dt className="text-ink-muted">Passed / not yet</dt><dd>{rec.successes} / {rec.failures}</dd>
            <dt className="text-ink-muted">Independent / guided</dt><dd>{rec.independentSuccesses} / {rec.guidedSuccesses}</dd>
            <dt className="text-ink-muted">Hints used</dt><dd>{rec.hintUsage.tries} (up to level {rec.hintUsage.maxLevel})</dd>
            <dt className="text-ink-muted">Skill check</dt><dd>{rec.diagnostic ? `${rec.diagnostic.correct} of ${rec.diagnostic.answered} correct${rec.diagnostic.skipped ? `, ${rec.diagnostic.skipped} not learned yet` : ''}` : 'Not taken'}</dd>
            {rec.integrated.resumed > 0 && <><dt className="text-ink-muted">Resumed challenges passed</dt><dd>{rec.integrated.resumedPassed} of {rec.integrated.resumed}</dd></>}
          </dl>
          {rec.frequentErrors.length > 0 && (
            <div className="border-t border-line p-5">
              <h3 className="mb-1.5 text-sm font-medium">Frequent errors</h3>
              <ul className="space-y-1 text-sm">{rec.frequentErrors.slice(0, 5).map((e) => <li key={e.subSkill} className="flex justify-between gap-2"><span>{content.subSkills[e.subSkill]?.label ?? e.subSkill}</span><span className="text-ink-muted">×{e.count}</span></li>)}</ul>
            </div>
          )}
          {rec.reinforcementHistory.length > 0 && (
            <div className="border-t border-line p-5">
              <h3 className="mb-1.5 text-sm font-medium">Reinforcement history</h3>
              <ul className="space-y-2 text-sm">{rec.reinforcementHistory.map((h, i) => <li key={i}><b className="font-semibold">{fmtTime(h.startedAt)}</b> · {h.reason}{h.outcome ? ` · ${h.outcome}` : ' · in progress'}</li>)}</ul>
            </div>
          )}
          <p className="border-t border-line px-5 py-3 text-sm text-ink-muted">Status rules are provisional, subject to research and instructor validation.</p>
        </Panel>
      </div>
    </div>
  )
}
