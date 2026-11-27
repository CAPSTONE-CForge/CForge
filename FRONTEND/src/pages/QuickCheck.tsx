// Remediation quick check: one or two items on the suspected sub-skill only. It cannot be skipped.
import { useState } from 'react'
import type { ItemResponse } from '../services/api/types'
import { answerItem, useApp } from '../state/store'
import { recommend, reinforcementPath, type Remediation } from '../adaptive'
import { ITEM_TYPE_LABEL, ItemView } from '../components/DiagItems'
import { Card, Link, Notice, Pill, navigate } from '../components/primitives'

export default function QuickCheckPage() {
  const model = useApp((s) => s.model)!
  const content = useApp((s) => s.content)!
  const catalog = useApp((s) => s.catalog)!
  const dark = useApp((s) => s.settings.theme === 'dark')
  const [resolved, setResolved] = useState<Remediation | null>(null)
  const [last, setLast] = useState<{ correct: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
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
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <div className="label">Cross-module quick check</div>
        <h1 className="text-2xl font-bold">Is this a “{sk?.label}” issue?</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300" data-testid="quickcheck-reason">{shown.reason}</p>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">This short check on <b>SO {shown.objective} · {content.objectives[shown.objective]?.title}</b> separates a real gap from a simple slip in the {originTitle?.toLowerCase()} challenge. It cannot be skipped. Your challenge and code are saved.</p>
      </div>
      {now.stage === 'confirm' && item && (
        <Card title={<span className="flex items-center gap-2"><Pill tone="violet">{ITEM_TYPE_LABEL[item.type]}</Pill> {rem!.quickCheck.responses.length + 1} of {rem!.quickCheck.items.length}</span>}>
          <p className="mb-3 text-sm font-medium">{item.prompt}</p>
          <ItemView key={item.id} item={item} disabled={busy} dark={dark} onSubmit={respond} />
          {last?.correct && <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">Correct — one more item.</p>}
        </Card>
      )}
      {now.stage === 'slip' && (
        <Notice tone="emerald" title="It was a slip">
          You handled “{sk?.label}” correctly on its own, so the error looks like a slip in the {originTitle?.toLowerCase()} challenge rather than a gap in {content.objectives[shown.objective]?.title.toLowerCase()}. Go back to your challenge — the tutor’s Level 1 hint (where to look) is now open, so this try counts as guided.
          <div className="mt-2"><Link to={`/activity/${shown.originActivityId}`} className="btn-primary btn-sm" data-testid="back-to-challenge">Back to my challenge</Link></div>
        </Notice>
      )}
      {(now.stage === 'reinforce' || now.stage === 'integration' || now.stage === 'resume') && (
        <Notice tone="amber" title={`Weakness confirmed: “${sk?.label}”`}>
          <p>{last?.text ?? sk?.explanation}</p>
          <p className="mt-1">CForge reinforces only this sub-skill: a targeted explanation, an interactive demonstration and {now.needed} short activities without hints. Progress elsewhere is paused until it is developed; then you resume your saved challenge.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {sk?.demo && <Link to={`/labs/${sk.demo}`} className="btn-outline btn-sm">Interactive demonstration</Link>}
            {reinforcementPath(model, content).slice(0, 1).map((a) => <Link key={a.id} to={`/activity/${a.id}`} className="btn-primary btn-sm" data-testid="start-reinforcement">Start reinforcement: {a.title}</Link>)}
            <Link to={`/so/${shown.objective}`} className="btn-ghost btn-sm">Explanation and path</Link>
          </div>
        </Notice>
      )}
    </div>
  )
}
