import { Mark } from '../components/icons'
import { useApp } from '../state/store'
import { activityAccess, challengeProgress, isUnlocked, statusOf } from '../adaptive'
import { DiffBadge, Link, fmtTime } from '../components/primitives'
import { Callout, EmptyState, LockNote, PageHeader, Panel, ProgressRing, STATUS_VAR, StatusPill } from '../components/ui'

export default function Integrated() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const objs = content.sequence.filter((o) => content.objectives[o].kind === 'integrated')
  const history = model.remediations.filter((r) => content.objectives[r.originObjective]?.kind === 'integrated' || r.resumeAttempts > 0)
  return (
    <div className="space-y-8">
      <PageHeader title="Integrated Challenges" summary="Problems that combine functions, pointers and parameter passing. If one sub-skill breaks down inside a mixed problem, CForge revisits only that sub-skill and then brings you back to the problem." />
      <Callout tone="info">Hard integrated activities run without hints or voiceover, include hidden tests and use unfamiliar scenarios to check that you can transfer what you know.</Callout>

      <div className="grid gap-6 md:grid-cols-2">
        {objs.map((o) => {
          const un = isUnlocked(model, content, o)
          const st = statusOf(model, o)
          const acts = content.byObjective[o] ?? []
          const combined = [...new Set(acts.flatMap((a) => [...(content.activitySkills[a.id] ?? [])]))].filter((s) => content.subSkills[s])
          const prereqs = content.objectives[o].prereqs
          const ready = prereqs.filter((p) => ['applying', 'demonstrated'].includes(statusOf(model, p))).length
          return (
            <section key={o} className="cf-panel flex flex-col" style={{ boxShadow: `inset 4px 0 0 ${STATUS_VAR[st]}, var(--shadow-rest), var(--edge-light)` }} aria-label={`SO ${o} ${content.objectives[o].title}`}>
              <div className="space-y-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-semibold leading-snug"><span className="code text-ink-muted">SO {o}</span> {content.objectives[o].title}</h2>
                  <StatusPill status={st} />
                </div>
                <ProgressRing value={ready} total={prereqs.length} label="prerequisites ready" />
                {!un && <LockNote so={o} />}
                {combined.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-ink-muted hover:text-ink">Combines {combined.length} sub-skills</summary>
                    <div className="mt-2 flex flex-wrap gap-1.5">{combined.map((s) => <span key={s} className="rounded bg-sunken px-2 py-0.5 text-ink">{content.subSkills[s].label}</span>)}</div>
                  </details>
                )}
              </div>
              {un && (
                <table className="w-full border-t border-line text-[15px]">
                  <caption className="sr-only">Medium and Hard activities</caption>
                  <tbody className="divide-y divide-line">
                    {acts.filter((a) => a.difficulty !== 'easy').map((a) => {
                      const acc = activityAccess(model, content, a.id)
                      const done = model.passedActivities.has(a.id)
                      return (
                        <tr key={a.id}>
                          <td className="py-2 pl-5 pr-2">{acc.allowed ? <Link to={`/activity/${a.id}`} className="hover:underline">{a.title}</Link> : <span className="text-ink-muted" title={acc.reason}>{a.title}</span>}</td>
                          <td className="px-2 py-2"><DiffBadge d={a.difficulty} /></td>
                          <td className="py-2 pl-2 pr-5 text-right text-sm text-ink-muted">{done ? <span className="text-ok"><Mark ok />Passed</span> : 'Not passed yet'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
              <div className="mt-auto border-t border-line px-5 py-3"><Link to={`/so/${o}`} className="text-sm font-medium text-accent hover:underline">All 15 activities, including Easy warm-ups →</Link></div>
            </section>
          )
        })}
      </div>

      <Panel title="Integrated programming challenges" aside={<span className="text-sm text-ink-muted">IC-1 to IC-5 · three per category · apart from the practice activities</span>} testId="ic-challenges">
        <p className="border-b border-line px-5 py-3 text-[15px] text-ink-muted">Each category combines skills from different modules in one problem you have not practised. It opens when every skill it needs is at Applying Independently or better. A challenge counts as completed when you pass it without help. If one skill breaks down inside it, CForge checks only that skill.</p>
        <ul className="divide-y divide-line">
          {challengeProgress(model, content).map(({ category: cat, missing, challenges }) => (
            <li key={cat.id} className="space-y-2 px-5 py-4" data-testid={`ic-${cat.id}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className="text-[15px] font-semibold"><span className="code text-ink-muted">{cat.id}</span> {cat.title}</h3>
                <span className="text-sm text-ink-muted">{missing.length ? `Opens when ${missing.map((o) => `SO ${o}`).join(', ')} ${missing.length === 1 ? 'is' : 'are'} at Applying Independently` : `Open · needs SO ${cat.requires.join(', ')}${cat.recommended?.length ? ` (SO ${cat.recommended.join(', ')} recommended)` : ''}`}</span>
              </div>
              <p className="text-sm text-ink-muted">{cat.example}.</p>
              <ul className="grid gap-2 sm:grid-cols-3">
                {challenges.map(({ activity: x, access, done, tried }) => (
                  <li key={x.id} className="rounded-md border border-line px-3 py-2 text-sm">
                    <div className="font-medium">{access.allowed ? <Link to={`/activity/${x.id}`} className="hover:underline">{x.title}</Link> : <span title={access.reason}>{x.title}</span>}</div>
                    <div className="text-ink-muted">{x.challenge!.transfer === 'far' ? 'Far transfer' : 'Near transfer'} · {done ? <span className="text-ok"><Mark ok />Completed</span> : tried ? 'Tried, not completed yet' : access.allowed ? 'Not started' : 'Locked'}</div>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Integration history" aside={<span className="text-sm text-ink-muted">Skills that failed in context and were revisited</span>}>
        {history.length ? (
          <ul className="divide-y divide-line">
            {history.map((r) => (
              <li key={r.id} className="space-y-0.5 px-5 py-3 text-[15px]">
                <div className="text-sm text-ink-muted">{fmtTime(r.startedAt)}</div>
                “{content.subSkills[r.subSkill]?.label}” (SO {r.objective}) revisited from “{content.activities[r.originActivityId]?.title}” (SO {r.originObjective}) · {r.outcome ?? r.stage}
              </li>
            ))}
          </ul>
        ) : <EmptyState>No integration events yet. If a skill breaks down inside a mixed problem, it will be listed here.</EmptyState>}
      </Panel>
    </div>
  )
}
