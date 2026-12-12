import { Mark } from '../components/icons'
import { useApp } from '../state/store'
import { activityAccess, challengeProgress, isUnlocked, recommend, statusOf } from '../adaptive'
import type { RemediationStage } from '../adaptive/types'
import { DiffBadge, Link, fmtTime } from '../components/primitives'
import { LockNote, PageHeader, Section, StatusPill } from '../components/ui'

/** Near and far transfer (the research terms, explained in the popover) in the student's words. */
const TRANSFER = { near: 'Similar problem', far: 'New kind of problem' } as const
const STAGE: Record<RemediationStage, string> = {
  confirm: 'Quick check in progress', reinforce: 'Reinforcing the skill', integration: 'Practising it in context', resume: 'Back to the problem',
  done: 'Finished', slip: 'It was a slip, not a gap', superseded: 'Replaced by a newer check', released: 'Ended',
}
const ROW_LINK = 'inline-flex min-h-11 min-w-0 items-center hover:underline'

export default function Integrated() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const objs = content.sequence.filter((o) => content.objectives[o].kind === 'integrated')
  const history = model.remediations.filter((r) => content.objectives[r.originObjective]?.kind === 'integrated' || r.resumeAttempts > 0)
  const cats = challengeProgress(model, content)

  // the focal block: the first open challenge not completed yet, else the first open integrated activity not passed yet
  const openIc = cats.flatMap((c) => c.challenges.map((x) => ({ ...x, cat: c.category }))).find((x) => x.access.allowed && !x.done)
  const openSo = openIc ? undefined : objs.flatMap((o) => isUnlocked(model, content, o) ? (content.byObjective[o] ?? []).filter((a) => a.difficulty !== 'easy') : [])
    .find((a) => activityAccess(model, content, a.id).allowed && !model.passedActivities.has(a.id))
  const rec = recommend(model, content)

  return (
    <div className="space-y-10">
      <PageHeader
        title="Integrated Challenges"
        summary="Problems that combine functions, pointers and parameter passing."
        aboutLabel="About integrated challenges"
        about={<>
          <p>If one sub-skill breaks down inside a mixed problem, CForge revisits only that sub-skill and then brings you back to the problem.</p>
          <p>Hard integrated activities run without hints or voiceover, include hidden tests and use unfamiliar scenarios to check that you can transfer what you know.</p>
          <p>There are 15 challenges in 5 categories (IC-1 to IC-5), counted separately from practice activities. Each category combines skills from different modules in one problem you have not practised. It opens when every skill it needs is at Applying Independently or better, and a challenge counts as completed when you pass it without help.</p>
          <p>A similar problem is near transfer: the same kind of task in a new setting. A new kind of problem is far transfer: the skills used in a task you have not seen before.</p>
        </>}
      />

      <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-[10px] bg-accent-soft p-6" aria-label="Up next here" data-testid="integrated-next">
        <div className="min-w-0 max-w-3xl space-y-1.5">
          <p className="text-sm font-medium text-accent">Up next here</p>
          {openIc ? <>
            <h2 className="text-xl font-semibold leading-tight">{openIc.activity.title}</h2>
            <p className="text-[15px] text-ink-muted">{openIc.cat.id} {openIc.cat.title}, a {TRANSFER[openIc.activity.challenge!.transfer].toLowerCase()}{openIc.tried ? '. You tried it; it is not completed yet.' : '.'}</p>
          </> : openSo ? <>
            <h2 className="text-xl font-semibold leading-tight">{openSo.reserved ? 'Show it on your own' : openSo.title}</h2>
            <p className="text-[15px] text-ink-muted">SO {openSo.objective} {content.objectives[openSo.objective].title}. No challenge category is open yet.</p>
          </> : <>
            <h2 className="text-xl font-semibold leading-tight">Nothing here is open yet</h2>
            <p className="text-[15px] text-ink-muted">Challenges open as the skills they combine reach Applying Independently. Your next step builds toward them.</p>
          </>}
        </div>
        {openIc ? <Link to={`/activity/${openIc.activity.id}`} className="btn btn-primary">{openIc.tried ? 'Try again' : 'Start challenge'}</Link>
          : openSo ? <Link to={`/activity/${openSo.id}`} className="btn btn-primary">Start activity</Link>
          : <Link to={rec.route} className="btn btn-primary">{rec.action}</Link>}
      </section>

      <Section title="Integrated objectives">
        <ul className="grid gap-x-10 lg:grid-cols-2">
          {objs.map((o) => {
            const un = isUnlocked(model, content, o)
            const st = statusOf(model, o)
            const acts = content.byObjective[o] ?? []
            const combined = [...new Set(acts.flatMap((a) => [...(content.activitySkills[a.id] ?? [])]))].filter((s) => content.subSkills[s])
            const prereqs = content.objectives[o].prereqs
            const ready = prereqs.filter((p) => ['applying', 'demonstrated'].includes(statusOf(model, p))).length
            let check = 0
            return (
              <li key={o} className="space-y-2 border-t border-line py-5" aria-label={`SO ${o} ${content.objectives[o].title}`}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-semibold leading-snug"><span className="code text-ink-muted">SO {o}</span> {content.objectives[o].title}</h3>
                  <StatusPill status={st} />
                </div>
                <p className="text-sm text-ink-muted"><b className="font-semibold text-ink">{ready}</b> of {prereqs.length} prerequisites ready</p>
                {!un && <LockNote so={o} />}
                {combined.length > 0 && (
                  <details className="text-sm">
                    <summary className="flex min-h-11 cursor-pointer items-center text-ink-muted hover:text-ink">Combines {combined.length} sub-skills</summary>
                    <p className="pb-2 text-ink">{combined.map((s) => content.subSkills[s].label).join(', ')}</p>
                  </details>
                )}
                {un && (
                  <ul className="divide-y divide-line border-y border-line text-[15px]" aria-label="Medium and Hard activities">
                    {acts.filter((a) => a.difficulty !== 'easy').map((a) => {
                      const acc = activityAccess(model, content, a.id)
                      const done = model.passedActivities.has(a.id)
                      const title = a.reserved ? `Show it on your own (${++check} of ${acts.filter((x) => x.reserved).length})` : a.title
                      return (
                        <li key={a.id} className="flex items-center justify-between gap-3">
                          {acc.allowed ? <Link to={`/activity/${a.id}`} className={ROW_LINK}>{title}</Link> : <span className="py-2.5 text-ink-muted" title={acc.reason}>{title}</span>}
                          <span className="flex shrink-0 items-center gap-4 text-sm">
                            <DiffBadge d={a.difficulty} />
                            <span className={`w-28 text-right ${done ? 'text-ok' : 'text-ink-muted'}`}>{done ? <><Mark ok />Passed</> : 'Not passed yet'}</span>
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                )}
                <Link to={`/so/${o}`} className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline">All 15 activities, including Easy warm-ups<span className="sr-only">: SO {o}</span></Link>
              </li>
            )
          })}
        </ul>
      </Section>

      <Section title="Integrated programming challenges" testId="ic-challenges">
        <ul className="divide-y divide-line border-y border-line">
          {cats.map(({ category: cat, missing, challenges }) => (
            <li key={cat.id} className="space-y-2 py-5" data-testid={`ic-${cat.id}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="font-semibold"><span className="code text-ink-muted">{cat.id}</span> {cat.title}</h3>
                <span className="text-sm text-ink-muted">{missing.length
                  ? `Opens when ${missing.map((o) => `SO ${o}`).join(', ')} ${missing.length === 1 ? 'is' : 'are'} at Applying Independently`
                  : `Open, needs SO ${cat.requires.join(', ')}${cat.recommended?.length ? ` (SO ${cat.recommended.join(', ')} recommended)` : ''}`}</span>
              </div>
              <p className="text-sm text-ink-muted">{cat.example}.</p>
              <ul className="divide-y divide-line">
                {challenges.map(({ activity: x, access, done, tried }) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-4 text-[15px]">
                    <span className="flex min-w-0 flex-wrap items-baseline gap-x-3">
                      {access.allowed ? <Link to={`/activity/${x.id}`} className={`${ROW_LINK} font-medium`}>{x.title}</Link> : <span className="py-2.5 font-medium text-ink-muted" title={access.reason}>{x.title}</span>}
                      <span className="text-sm text-ink-muted">{TRANSFER[x.challenge!.transfer]}</span>
                    </span>
                    <span className={`text-sm ${done ? 'text-ok' : 'text-ink-muted'}`}>{done ? <><Mark ok />Completed</> : tried ? 'Tried, not completed yet' : access.allowed ? 'Not started' : 'Locked'}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Integration history">
        {history.length ? (
          <ul className="divide-y divide-line border-y border-line">
            {history.map((r) => (
              <li key={r.id} className="space-y-0.5 py-3 text-[15px]">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm"><span className="font-medium">{r.outcome ? 'Finished' : STAGE[r.stage]}</span><span className="text-ink-muted">{fmtTime(r.startedAt)}</span></div>
                <p className="max-w-[75ch]">“{content.subSkills[r.subSkill]?.label}” (SO {r.objective}) was revisited from “{content.activities[r.originActivityId]?.title}” (SO {r.originObjective}).</p>
                {r.outcome && <p className="max-w-[75ch] text-sm text-ink-muted">{r.outcome}</p>}
              </li>
            ))}
          </ul>
        ) : <p className="text-[15px] text-ink-muted">No integration events yet. If a skill breaks down inside a mixed problem, it is listed here with what happened next.</p>}
      </Section>
    </div>
  )
}
