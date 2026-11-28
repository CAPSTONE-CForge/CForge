import { useState } from 'react'
import type { Difficulty, ModuleId, ObjectiveId } from '../services/api/types'
import { useApp } from '../state/store'
import { STATUS_LABEL, activityAccess, isUnlocked, lockReason, pickActivity, reinforcementPath, statusOf } from '../adaptive'
import { Card, DiffBadge, Link, Notice, Pill, StatusBadge, Tabs, fmtTime } from '../components/primitives'
import { EmptyState, LockNote, PageHeader, ProgressRing, STATUS_VAR, StatusPill } from '../components/ui'

const SKILL_TONE = { not_seen: 'slate', shown: 'sky', developed: 'emerald', weak: 'rose', reinforcing: 'amber' } as const
const SKILL_LABEL = { not_seen: 'no evidence yet', shown: 'shown', developed: 'developed', weak: 'weak', reinforcing: 'reinforcing' } as const

export function ModulePage({ id }: { id: ModuleId }) {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const m = catalog.modules.find((x) => x.id === id)
  if (!m) return <Notice tone="rose" title="Unknown module">That module does not exist. Pick one from the sidebar.</Notice>
  const objs = content.sequence.filter((o) => content.objectives[o].module === id)
  const open = objs.filter((o) => isUnlocked(model, content, o))
  const locked = objs.filter((o) => !isUnlocked(model, content, o))
  const card = (o: ObjectiveId) => {
    const obj = catalog.objectives.find((x) => x.id === o)!
    const st = statusOf(model, o)
    const un = isUnlocked(model, content, o)
    const total = (content.byObjective[o] ?? []).length
    const done = (content.byObjective[o] ?? []).filter((a) => model.passedActivities.has(a.id)).length
    return (
      <li key={o} className="cf-panel flex flex-col gap-3 p-5" style={{ boxShadow: `inset 4px 0 0 ${STATUS_VAR[st]}, var(--shadow-rest), var(--edge-light)` }}>
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm text-ink-muted">
              <span className="code">SO {o}</span>
              {obj.kind === 'integrated' && <span className="rounded border border-accent px-1.5 text-xs font-medium text-accent">Integrated</span>}
            </span>
            <StatusPill status={st} />
          </div>
          <Link to={`/so/${o}`} className="mt-1 block text-lg font-semibold leading-snug hover:underline">{obj.title}</Link>
        </div>
        <p className="text-[15px] text-ink-muted">{obj.what}</p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-3">
          <ProgressRing value={done} total={total} label="activities" />
          {un ? <span className="flex items-center gap-2 text-sm text-ink-muted">Next level <DiffBadge d={model.objectives[o].recommendedDifficulty} /></span> : <LockNote so={o} />}
        </div>
      </li>
    )
  }
  return (
    <div className="space-y-8">
      <PageHeader eyebrow={`Stage ${m.stage} of 3`} title={m.title} />
      <section className="cf-panel grid gap-x-8 gap-y-4 p-5 md:grid-cols-3" aria-label="About this module">
        <div><h2 className="text-sm font-semibold">What you develop</h2><p className="mt-1 text-[15px] text-ink-muted">{m.summary}</p></div>
        <div><h2 className="text-sm font-semibold">Why it matters</h2><p className="mt-1 text-[15px] text-ink-muted">{m.why}</p></div>
        <div><h2 className="text-sm font-semibold">How it connects</h2><p className="mt-1 text-[15px] text-ink-muted">{m.next}</p></div>
      </section>
      <section aria-label="Available now">
        <h2 className="mb-3 px-1 text-lg font-semibold">Available now <span className="text-base font-normal text-ink-muted">· {open.length} of {objs.length}</span></h2>
        {open.length ? <ul className="grid gap-4 md:grid-cols-2">{open.map(card)}</ul> : <div className="cf-panel"><EmptyState>Nothing in this module is open yet. Each objective below says which earlier skills it needs.</EmptyState></div>}
      </section>
      {locked.length > 0 && (
        <section aria-label="Locked">
          <h2 className="mb-3 px-1 text-lg font-semibold">Locked <span className="text-base font-normal text-ink-muted">· {locked.length}</span></h2>
          <ul className="grid gap-4 md:grid-cols-2">{locked.map(card)}</ul>
        </section>
      )}
    </div>
  )
}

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
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={`/module/${obj.module}`} className="text-sm text-ink-muted hover:underline">← {module.title}</Link>
          <h1 className="mt-1 text-2xl font-bold"><span className="code text-ink-muted">SO {so}</span> {obj.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2"><StatusBadge st={st} />{obj.kind === 'integrated' ? <Pill tone="violet">integrated performance objective</Pill> : <Pill tone="slate">technical sub-topic</Pill>}{un && <span className="text-xs text-ink-muted">recommended level <DiffBadge d={rec.recommendedDifficulty} /></span>}</div>
        </div>
        {next && !rem && <Link to={`/activity/${next.id}`} className="btn-primary">Practice next activity →</Link>}
      </div>
      {!un && <Notice tone="amber" title="Locked">{lockReason(model, content, so)} You can still read the overview and use the laboratory.</Notice>}
      {remHere && rem && (
        <Notice tone="amber" title={`Targeted reinforcement: “${content.subSkills[rem.subSkill]?.label}”`}>
          <p>{catalog.subSkills.find((s) => s.id === rem.subSkill)?.explanation}</p>
          <p className="mt-1">Strengthen only this sub-skill — not the whole module: {rem.achieved} of {rem.needed} independent successes. Then you resume your saved challenge.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {content.subSkills[rem.subSkill]?.demo && <Link to={`/labs/${content.subSkills[rem.subSkill]!.demo}`} className="btn-outline btn-sm">Interactive demonstration (lab)</Link>}
            {path.map((a) => <Link key={a.id} to={`/activity/${a.id}`} className="btn-primary btn-sm">{a.title}</Link>)}
          </div>
        </Notice>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="What you will develop"><p className="text-sm">{obj.what}</p><ul className="mt-2 space-y-1 text-sm">{obj.competencies.map((c) => <li key={c}>✓ {c}</li>)}</ul></Card>
        <Card title="Why it matters"><p className="text-sm">{obj.why}</p></Card>
        <Card title="How it connects">
          <p className="text-sm">{obj.next}</p>
          <div className="label mt-3">Prerequisites</div>
          <div className="mt-1 flex flex-wrap gap-1">{obj.prereqs.length ? obj.prereqs.map((p) => <Link key={p} to={`/so/${p}`}><Pill tone="sky">SO {p} · {STATUS_LABEL[statusOf(model, p)]}</Pill></Link>) : <span className="text-xs text-ink-muted">None — starting skill</span>}</div>
        </Card>
      </div>
      {skills.length > 0 && (
        <Card title="Sub-skills" sub="The unit CForge diagnoses and reinforces">
          <ul className="grid gap-2 sm:grid-cols-2">
            {skills.map((s) => {
              const r = model.subSkills[s.id]
              return (
                <li key={s.id} className="rounded-lg border border-line p-2.5 text-sm dark:border-line" data-testid={`subskill-${s.id}`}>
                  <div className="flex items-start justify-between gap-2"><span className="font-medium">{s.label}</span><Pill tone={SKILL_TONE[r.status]}>{SKILL_LABEL[r.status]}</Pill></div>
                  <p className="mt-1 text-xs text-ink-muted">{s.explanation}</p>
                  <div className="mt-1 text-sm text-ink-muted">independent {r.independentSuccesses} · guided {r.guidedSuccesses} · errors {r.errors}</div>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      {combined.length > 0 && (
        <Card title="Sub-skills this integrated objective combines">
          <div className="flex flex-wrap gap-1.5">{combined.map((s) => <Pill key={s} tone="violet">{content.subSkills[s].label} · SO {content.subSkills[s].objective}</Pill>)}</div>
        </Card>
      )}
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card title="Practical activities" sub="5 Easy · 5 Medium · 5 Hard — the engine suggests the next one">
          <Tabs value={tab} onChange={setTab} tabs={(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => ({ id: d, label: <span className="capitalize">{d} ({(content.byObjective[so] ?? []).filter((a) => a.difficulty === d && model.passedActivities.has(a.id)).length}/5)</span> }))} />
          <ul className="mt-3 divide-y divide-line">
            {list.map((a) => {
              const tries = at.filter((x) => x.activityId === a.id)
              const ok = tries.find((x) => x.passed)
              const acc = activityAccess(model, content, a.id)
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-2 py-2.5">
                  <span className="w-5" aria-hidden>{ok ? (ok.independent ? '✅' : '☑️') : tries.length ? '⭕' : '·'}</span>
                  {acc.allowed ? <Link to={`/activity/${a.id}`} className="font-medium hover:underline">{a.title}</Link> : <span className="font-medium text-ink-muted" title={acc.reason}>🔒 {a.title}</span>}
                  <Pill tone="slate">{a.kind}</Pill>
                  {next?.id === a.id && <Pill tone="violet">recommended</Pill>}
                  {ok && <span className="sr-only">{ok.independent ? 'passed independently' : 'passed with guidance'}</span>}
                  <span className="ml-auto text-xs text-ink-muted">{tries.length ? `${tries.length} submission(s)` : ''}</span>
                </li>
              )
            })}
          </ul>
        </Card>
        <div className="space-y-4">
          <Card title="Competency record">
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-ink-muted">Status</dt><dd><StatusBadge st={st} small /></dd>
              <dt className="text-ink-muted">Recommended level</dt><dd className="capitalize">{rec.recommendedDifficulty}</dd>
              <dt className="text-ink-muted">Activities attempted</dt><dd>{rec.activitiesAttempted}</dd>
              <dt className="text-ink-muted">Successful / unsuccessful</dt><dd>{rec.successes} / {rec.failures}</dd>
              <dt className="text-ink-muted">Independent / guided</dt><dd>{rec.independentSuccesses} / {rec.guidedSuccesses}</dd>
              <dt className="text-ink-muted">Hints used</dt><dd>{rec.hintUsage.tries} tries (max L{rec.hintUsage.maxLevel})</dd>
              <dt className="text-ink-muted">Skill check</dt><dd>{rec.diagnostic ? `${rec.diagnostic.correct}/${rec.diagnostic.answered} correct${rec.diagnostic.skipped ? `, ${rec.diagnostic.skipped} not learned yet` : ''}` : '—'}</dd>
              <dt className="text-ink-muted">Integrated use</dt><dd>{rec.integrated.resumed ? `${rec.integrated.resumedPassed}/${rec.integrated.resumed} resumed challenges passed` : '—'}</dd>
              <dt className="text-ink-muted">Next activity</dt><dd className="truncate">{next ? <Link to={`/activity/${next.id}`} className="text-accent hover:underline dark:text-accent">{next.title}</Link> : '—'}</dd>
            </dl>
            <p className="mt-3 text-sm text-ink-muted">Status rules are provisional — subject to research and instructor validation.</p>
          </Card>
          <Card title="Frequent errors (by sub-skill)">
            {rec.frequentErrors.length ? <ul className="space-y-1 text-sm">{rec.frequentErrors.slice(0, 5).map((e) => <li key={e.subSkill} className="flex justify-between gap-2"><span>{content.subSkills[e.subSkill]?.label ?? e.subSkill}</span><span className="text-ink-muted">×{e.count}</span></li>)}</ul> : <p className="text-sm text-ink-muted">None recorded.</p>}
          </Card>
          <Card title="Reinforcement history">
            {rec.reinforcementHistory.length ? <ul className="space-y-2 text-xs">{rec.reinforcementHistory.map((h, i) => <li key={i}><b>{fmtTime(h.startedAt)}</b> — {h.reason}{h.outcome ? ` · ${h.outcome}` : ' · in progress'}</li>)}</ul> : <p className="text-sm text-ink-muted">None.</p>}
          </Card>
        </div>
      </div>
    </div>
  )
}
