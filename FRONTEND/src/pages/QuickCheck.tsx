// Remediation quick check: one or two items on the suspected sub-skill only. It cannot be skipped.
import { useEffect, useRef, useState } from 'react'
import type { ItemResponse } from '../services/api/types'
import { answerItem, useApp } from '../state/store'
import { recommend, reinforcementPath, type Remediation } from '../adaptive'
import { ITEM_TYPE_LABEL, ItemView } from '../components/DiagItems'
import { Link, Notice, navigate } from '../components/primitives'
import { PageHeader, RemediationSteps } from '../components/ui'

export default function QuickCheckPage() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const dark = useApp((s) => s.settings.theme === 'dark')
  const [resolved, setResolved] = useState<Remediation | null>(null)
  const [last, setLast] = useState<{ correct: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const fbRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (last) fbRef.current?.scrollIntoView({ block: 'nearest' }) }, [last])
  const rem = model.remediation && model.remediation.stage === 'confirm' ? model.remediation : null
  const shown = rem ?? resolved
  if (!shown) {
    const latest = model.remediations.at(-1)
    return (
      <div className="mx-auto max-w-xl space-y-3">
        <Notice tone="slate">No quick check is pending.</Notice>
        {latest && model.remediation && <Notice tone="amber">Reinforcement is in progress for “{content.subSkills[model.remediation.subSkill]?.label}”.</Notice>}
        <button className="btn-outline" onClick={() => navigate(recommend(model, content).route)}>{recommend(model, content).action}</button>
      </div>
    )
  }
  const sk = catalog.subSkills.find((s) => s.id === shown.subSkill)
  const originTitle = content.objectives[shown.originObjective]?.title
  const nextItemId = rem?.quickCheck.items.find((id) => !rem.quickCheck.responses.some((r) => r.itemId === id))
  const item = catalog.items.find((i) => i.id === nextItemId)
  const respond = async (r: ItemResponse) => {
    if (!rem || !item) return
    setBusy(true)
    try {
      const res = await answerItem(item.id, r, rem.id)
      setLast({ correct: res.correct, text: res.feedback })
      setResolved(rem)
    } finally { setBusy(false) }
  }
  const now = model.remediations.find((r) => r.id === shown.id) ?? shown
  const first = reinforcementPath(model, content)[0]
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader eyebrow="Quick check" title={`Is “${sk?.label}” the problem?`} />
      <div className="cf-panel space-y-3 p-5 shadow-[inset_4px_0_0_var(--warn),var(--shadow-rest)]">
        <RemediationSteps stage={now.stage} />
        {now.stage === 'confirm' && <p className="text-[15px]" data-testid="quickcheck-reason">This mistake is about “{sk?.label}” (from SO {shown.objective}). Let’s do a quick check on it first.</p>}
        {now.stage === 'confirm' && <p className="text-[15px] text-ink-muted">A short check separates a real gap from a slip. It cannot be skipped, and your {originTitle?.toLowerCase()} challenge and code are saved.</p>}
      </div>
      {now.stage === 'confirm' && item && (
        <section className="cf-panel space-y-4 p-5 sm:p-6" aria-label="Current item">
          <div className="text-sm text-ink-muted">{ITEM_TYPE_LABEL[item.type]} · item {rem!.quickCheck.responses.length + 1} of {rem!.quickCheck.items.length}</div>
          <h2 className="text-lg font-semibold leading-snug">{item.prompt}</h2>
          <ItemView key={item.id} item={item} disabled={busy} dark={dark} onSubmit={respond} />
          {last?.correct && <p ref={fbRef} className="scroll-mb-4 text-[15px] text-ok">Correct. One more item.</p>}
        </section>
      )}
      {now.stage === 'slip' && (
        <section className="cf-panel space-y-3 p-5 shadow-[inset_4px_0_0_var(--ok),var(--shadow-rest)]">
          <h2 className="text-lg font-semibold">It was a slip</h2>
          <p className="text-[15px] text-ink-muted">You handled “{sk?.label}” correctly on its own, so the error looks like a slip in the {originTitle?.toLowerCase()} challenge, not a gap in {content.objectives[shown.objective]?.title.toLowerCase()}. The tutor’s Level 1 hint (where to look) is now open, so this try counts as guided.</p>
          <Link to={`/activity/${shown.originActivityId}`} className="btn btn-primary" data-testid="back-to-challenge">Back to my challenge</Link>
        </section>
      )}
      {(now.stage === 'reinforce' || now.stage === 'integration' || now.stage === 'resume') && (
        <section className="cf-panel space-y-3 p-5 shadow-[inset_4px_0_0_var(--warn),var(--shadow-rest)]">
          <h2 className="text-lg font-semibold">Weakness confirmed: “{sk?.label}”</h2>
          <p className="text-[15px] text-ink-muted">{last?.text ?? sk?.explanation}</p>
          <p className="text-[15px] text-ink-muted">CForge reinforces only this sub-skill: an explanation, an interactive demonstration, a short round of 1–3 activities (hints are fine), then one check on an activity you have not seen, without help. Progress elsewhere is paused until it is developed. Then you resume your saved challenge.</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
            {first && <Link to={`/activity/${first.id}`} className="btn btn-primary" data-testid="start-reinforcement">Start reinforcement</Link>}
            {sk?.demo && <Link to={`/labs/${sk.demo}`} className="btn btn-outline">Interactive demonstration</Link>}
            <Link to={`/so/${shown.objective}`} className="text-sm font-medium text-accent hover:underline">Explanation and path</Link>
          </div>
          {first && <p className="text-sm text-ink-muted">First activity: {first.title}</p>}
        </section>
      )}
    </div>
  )
}
