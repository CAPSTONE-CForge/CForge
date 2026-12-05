// Admin dashboard: class-wide numbers the server computed. Read-only; same panels and chart style as Learning Analytics.
import { svc, useApp } from '../../state/store'
import { STATUS_LABEL } from '../../adaptive'
import { fmtTime } from '../../components/primitives'
import { EmptyState, PageHeader, Panel, STATUS_VAR } from '../../components/ui'
import { STATUS_ORDER, Stat } from '../Dashboard'
import { LoadError, Skeleton } from './parts'
import { useLoad } from './load'

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '')

export default function AdminDashboard() {
  const content = useApp((s) => s.content)!
  const { data: d, error, busy, reload } = useLoad(() => svc().admin.summary(), 'summary')
  const header = (
    <PageHeader
      title="Admin dashboard"
      summary={d ? `Class-wide numbers from the CForge server, as of ${fmtTime(d.computedAt)}. Statuses are computed by the server.` : 'Class-wide numbers from the CForge server.'}
      actions={d && <button className="btn btn-outline" onClick={reload} disabled={busy}>{busy ? 'Refreshing…' : 'Refresh numbers'}</button>}
    />
  )
  if (error && !d) return <div className="space-y-8">{header}<LoadError error={error} retry={reload} /></div>
  if (!d) return <div className="space-y-8">{header}<Skeleton /></div>
  if (!d.students) return <div className="space-y-8">{header}<Panel><EmptyState>No students yet. The numbers appear here once students sign up and submit work.</EmptyState></Panel></div>

  const mixTotal = STATUS_ORDER.reduce((t, s) => t + (d.statusMix[s] ?? 0), 0)
  const maxWeak = Math.max(1, ...d.weakSubSkills.map((w) => w.students))
  const title = (id: string) => content.activities[id]?.title ?? id
  return (
    <div className="space-y-8">
      {header}
      {error ? <LoadError error={error} retry={reload} /> : null}
      <section aria-label="Overview" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="admin-tiles">
        <Stat label="Students" value={String(d.students)} sub="accounts with the student role" />
        <Stat label="Active in the last 7 days" value={String(d.activeLast7Days)} sub={`${pct(d.activeLast7Days, d.students)} of students`} />
        <Stat label="Verified" value={`${d.verified} of ${d.verified + d.unverified}`} sub={`${d.unverified} not verified`} />
        <Stat label="Activities attempted this week" value={String(d.attemptedThisWeek)} sub="per student, each activity counted once" />
      </section>

      <Panel title="Status mix" aside={<span className="text-sm text-ink-muted">{d.students} {d.students === 1 ? 'student' : 'students'} × {content.sequence.length} objectives</span>} testId="status-mix">
        <div className="space-y-4 p-5">
          <div className="flex h-3 overflow-hidden rounded-full bg-sunken" aria-hidden>
            {STATUS_ORDER.map((s) => (d.statusMix[s] ? <div key={s} style={{ width: `${(d.statusMix[s] / Math.max(1, mixTotal)) * 100}%`, background: STATUS_VAR[s] }} /> : null))}
          </div>
          <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {STATUS_ORDER.map((s) => (
              <div key={s} className="flex items-center justify-between gap-3 text-[15px]">
                <dt className="flex items-center gap-2"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: STATUS_VAR[s] }} aria-hidden />{STATUS_LABEL[s]}</dt>
                <dd className="text-ink-muted">{d.statusMix[s] ?? 0} <span className="text-sm">({pct(d.statusMix[s] ?? 0, mixTotal) || '0%'})</span></dd>
              </div>
            ))}
          </dl>
        </div>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Weakest sub-skills" testId="weak-subskills">
          {d.weakSubSkills.length ? (
            <ul className="space-y-3 p-5">
              <li className="text-sm text-ink-muted">Students with an unsuccessful submission diagnosed at the sub-skill.</li>
              {d.weakSubSkills.map((w) => (
                <li key={w.subSkill}>
                  <div className="flex justify-between gap-3 text-[15px]"><span>{content.subSkills[w.subSkill]?.label ?? w.subSkill} <span className="text-sm text-ink-muted">SO {content.subSkills[w.subSkill]?.objective ?? ''}</span></span><span className="shrink-0 text-ink-muted">{w.students} {w.students === 1 ? 'student' : 'students'}</span></div>
                  <div className="mt-1 h-2 rounded-full bg-sunken" aria-hidden><div className="h-2 rounded-full bg-error" style={{ width: `${(w.students / maxWeak) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <EmptyState>No diagnosed errors yet.</EmptyState>}
        </Panel>
        <Panel title="Lowest success rate" testId="lowest-success">
          {d.lowestSuccess.length ? (
            <div className="overflow-x-auto">
              <p className="px-4 pt-3 text-sm text-ink-muted">Passed of all submissions; an identical resubmission counts once.</p>
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-ink-muted"><th className="px-4 py-2 font-medium">Activity</th><th className="px-3 py-2 font-medium">Passed</th><th className="px-4 py-2 text-right font-medium">Rate</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {d.lowestSuccess.map((a) => (
                    <tr key={a.activityId}>
                      <td className="px-4 py-2"><span className="block text-[15px]">{title(a.activityId)}</span><span className="code text-ink-muted">{a.activityId}</span></td>
                      <td className="whitespace-nowrap px-3 py-2">{a.passed} of {a.submissions}</td>
                      <td className="px-4 py-2 text-right">{pct(a.passed, a.submissions) || '0%'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState>No submissions yet.</EmptyState>}
        </Panel>
      </div>
    </div>
  )
}
