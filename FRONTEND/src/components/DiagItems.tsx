// Interactive item widgets (diagnostic and quick check). They collect a response; grading happens in
// EvaluationService, so no answer is present in the browser in API mode.
import { useState } from 'react'
import type { ItemDTO, ItemResponse } from '../services/api/types'
import { runC } from '../engine/c/interpreter'
import { assembleProgram } from '../engine/grading/harness'
import { CodeBlock } from './primitives'
import Editor from './Editor'

export const ITEM_TYPE_LABEL: Record<ItemDTO['type'], string> = {
  build: 'Construct',
  order: 'Arrange the sequence',
  memory: 'Set memory values',
  arrow: 'Connect the pointer',
  repair: 'Repair the code',
  params: 'Match arguments to parameters',
  minitask: 'Write a tiny function',
}

type Props = { item: ItemDTO; onSubmit: (r: ItemResponse) => void; disabled?: boolean; dark?: boolean }

export function ItemView(p: Props) {
  switch (p.item.type) {
    case 'build': return <BuildItem {...p} />
    case 'order': return <OrderItem {...p} />
    case 'memory': return <MemoryItem {...p} />
    case 'arrow': return <ArrowItem {...p} />
    case 'repair': return <RepairItem {...p} />
    case 'params': return <ParamsItem {...p} />
    case 'minitask': return <MiniTaskItem {...p} />
  }
}

export function TokenBuilder({ tokens, onSubmit, disabled, label = 'Check' }: { tokens: string[]; onSubmit: (picked: string[]) => void; disabled?: boolean; label?: string }) {
  const [picked, setPicked] = useState<number[]>([])
  return (
    <div className="space-y-3">
      <div className="code flex min-h-[3rem] flex-wrap items-center gap-1.5 rounded-lg border-2 border-dashed border-brand-300 bg-brand-50/50 p-2 dark:border-brand-800 dark:bg-brand-950/30" aria-label="Your answer" aria-live="polite">
        {picked.length === 0 && <span className="text-xs text-slate-500">Tap or press Enter on pieces below to build your answer. Activate a placed piece to remove it.</span>}
        {picked.map((i, k) => (
          <button key={k} onClick={() => setPicked(picked.filter((_, j) => j !== k))} className="min-h-[44px] rounded-md bg-brand-600 px-2 py-1 text-[13px] text-white shadow-sm hover:bg-brand-700" aria-label={`Remove ${tokens[i]}`}>{tokens[i]}</button>
        ))}
      </div>
      <div className="code flex flex-wrap gap-1.5" role="group" aria-label="Available pieces">
        {tokens.map((t, i) => (
          <button key={i} disabled={picked.includes(i) || disabled} onClick={() => setPicked([...picked, i])} className="min-h-[44px] rounded-md border border-slate-300 bg-white px-2 py-1 text-[13px] shadow-sm hover:border-brand-400 disabled:opacity-25 dark:border-slate-600 dark:bg-slate-900">{t}</button>
        ))}
      </div>
      <button className="btn-primary" disabled={disabled || picked.length === 0} onClick={() => onSubmit(picked.map((i) => tokens[i]))}>{label}</button>
    </div>
  )
}

function BuildItem({ item, onSubmit, disabled }: Props) {
  return (
    <div className="space-y-3">
      {item.code && <CodeBlock code={item.code} />}
      <TokenBuilder tokens={item.tokens ?? []} disabled={disabled} onSubmit={(tokens) => onSubmit({ kind: 'build', tokens })} />
    </div>
  )
}

function OrderItem({ item, onSubmit, disabled }: Props) {
  const steps = item.steps ?? []
  const [order] = useState(() => steps.map((_, i) => i).sort((a, b) => ((a * 7 + 3) % steps.length) - ((b * 7 + 3) % steps.length)))
  const [picked, setPicked] = useState<number[]>([])
  return (
    <div className="space-y-3">
      {item.code && <CodeBlock code={item.code} />}
      <ol className="space-y-1.5" aria-label="Your order">
        {picked.map((i, k) => (
          <li key={k} className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white" aria-hidden>{k + 1}</span>
            <button onClick={() => setPicked(picked.filter((_, j) => j !== k))} className="code min-h-[44px] flex-1 rounded-md border border-brand-300 bg-brand-50 px-2 py-1 text-left text-[12.5px] dark:border-brand-800 dark:bg-brand-950" aria-label={`Remove step ${k + 1}: ${steps[i]}`}>{steps[i]}</button>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-1.5" role="group" aria-label="Remaining steps">
        {order.filter((i) => !picked.includes(i)).map((i) => (
          <button key={i} disabled={disabled} onClick={() => setPicked([...picked, i])} className="code min-h-[44px] rounded-md border border-slate-300 bg-white px-2 py-1.5 text-left text-[12.5px] shadow-sm hover:border-brand-400 dark:border-slate-600 dark:bg-slate-900">{steps[i]}</button>
        ))}
      </div>
      <button className="btn-primary" disabled={disabled || picked.length !== steps.length} onClick={() => onSubmit({ kind: 'order', order: picked })}>Check order</button>
    </div>
  )
}

export function MemoryBoxes({ code, cells, onSubmit, disabled, label = 'Check memory' }: { code?: string; cells: { name: string; owner: string }[]; onSubmit: (cells: Record<string, string>) => void; disabled?: boolean; label?: string }) {
  const [vals, setVals] = useState<Record<string, string>>({})
  return (
    <div className="space-y-3">
      {code && <CodeBlock code={code} lines />}
      <div className="label">Memory after execution</div>
      <div className="flex flex-wrap gap-3">
        {cells.map((c) => (
          <label key={c.name} className="flex flex-col items-center gap-1">
            <span className="code text-xs font-semibold">{c.name}</span>
            <input value={vals[c.name] ?? ''} disabled={disabled} onChange={(e) => setVals({ ...vals, [c.name]: e.target.value })} className="code h-11 w-20 rounded-md border-2 border-slate-300 bg-white text-center text-base dark:border-slate-600 dark:bg-slate-950" aria-label={`value of ${c.name} (${c.owner})`} />
            <span className="text-[10px] text-slate-500">{c.owner}</span>
          </label>
        ))}
      </div>
      <button className="btn-primary" disabled={disabled || cells.some((c) => !(vals[c.name] ?? '').trim())} onClick={() => onSubmit(vals)}>{label}</button>
    </div>
  )
}

function MemoryItem({ item, onSubmit, disabled }: Props) {
  return <MemoryBoxes code={item.code} cells={item.cells ?? []} disabled={disabled} onSubmit={(cells) => onSubmit({ kind: 'memory', cells })} />
}

function ArrowItem({ item, onSubmit, disabled }: Props) {
  const [pick, setPick] = useState<string>()
  return (
    <div className="space-y-3">
      {item.code && <CodeBlock code={item.code} lines />}
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex flex-col items-center">
          <span className="code text-xs font-semibold">{item.pointer}</span>
          <div className="code flex h-11 w-16 items-center justify-center rounded-md border-2 border-brand-400 text-lg" aria-hidden>•</div>
        </div>
        <span className="text-2xl text-brand-500" aria-hidden>⟶</span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`Where does ${item.pointer} point?`}>
          {(item.boxes ?? []).map((b) => (
            <button key={b.name} role="radio" aria-checked={pick === b.name} disabled={disabled} onClick={() => setPick(b.name)} className={`flex min-h-[44px] flex-col items-center rounded-lg border-2 p-1.5 ${pick === b.name ? 'border-brand-600 bg-brand-50 dark:bg-brand-950' : 'border-slate-200 hover:border-brand-300 dark:border-slate-700'}`}>
              <span className="code text-xs font-semibold">{b.name}</span>
              <span className="code flex h-9 w-14 items-center justify-center rounded border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900">{b.value}</span>
              <span className="text-[10px] text-slate-500">{b.owner}</span>
            </button>
          ))}
        </div>
      </div>
      <button className="btn-primary" disabled={disabled || !pick} onClick={() => onSubmit({ kind: 'arrow', target: pick! })}>Connect arrow</button>
    </div>
  )
}

function RepairItem({ item, onSubmit, disabled }: Props) {
  const lines = (item.code ?? '').split('\n')
  const ln = item.repairLine ?? 1
  const [line, setLine] = useState(lines[ln - 1] ?? '')
  const [out, setOut] = useState<string>()
  const run = () => {
    const src = lines.map((l, i) => (i === ln - 1 ? line : l)).join('\n')
    const r = runC(src.includes('#include') ? src : '#include <stdio.h>\n' + src, { record: false })
    setOut(r.compileErrors[0] ? `Compile error: ${r.compileErrors[0].msg}` : r.runtimeError ? `${r.output}\nRuntime error: ${r.runtimeError.msg}` : r.output || '(no output)')
  }
  return (
    <div className="space-y-3">
      <CodeBlock code={item.code ?? ''} lines hl={ln} />
      <label className="block">
        <span className="label">Line {ln} (edit it)</span>
        <input value={line} disabled={disabled} onChange={(e) => setLine(e.target.value)} className="input code mt-1" spellCheck={false} />
      </label>
      <div className="flex gap-2">
        <button className="btn-outline" onClick={run} disabled={disabled}>Run</button>
        <button className="btn-primary" disabled={disabled} onClick={() => onSubmit({ kind: 'repair', line })}>Submit repair</button>
      </div>
      {out !== undefined && <pre className="code rounded-lg bg-slate-900 p-2 text-xs text-slate-100">{out}</pre>}
    </div>
  )
}

function ParamsItem({ item, onSubmit, disabled }: Props) {
  const p = item.params!
  const [assign, setAssign] = useState<Record<string, string>>({})
  const [held, setHeld] = useState<string>()
  return (
    <div className="space-y-3">
      {item.code && <CodeBlock code={item.code} lines />}
      <div className="code rounded-lg bg-slate-50 p-2 text-sm dark:bg-slate-950">{p.signature}</div>
      <div className="label">Arguments — pick one, then drop it on a parameter</div>
      <div className="code flex flex-wrap gap-1.5" role="radiogroup" aria-label="Arguments">
        {p.args.map((a) => (
          <button key={a} role="radio" aria-checked={held === a} disabled={disabled} onClick={() => setHeld(a)} className={`min-h-[44px] rounded-md border px-2 py-1 text-[13px] ${held === a ? 'border-brand-600 bg-brand-50 dark:bg-brand-950' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'}`}>{a}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {p.slots.map((s) => (
          <button key={s.name} disabled={disabled} onClick={() => held && setAssign({ ...assign, [s.name]: held })} onDragOver={(e) => e.preventDefault()} className="flex min-h-[44px] min-w-[9rem] flex-col items-start rounded-lg border-2 border-dashed border-slate-300 p-2 text-left dark:border-slate-600" aria-label={`Parameter ${s.type} ${s.name}${assign[s.name] ? `, receives ${assign[s.name]}` : ''}`}>
            <span className="code text-xs text-slate-500">{s.type} {s.name}</span>
            <span className="code text-sm font-semibold">{assign[s.name] ?? '—'}</span>
          </button>
        ))}
      </div>
      <button className="btn-primary" disabled={disabled || p.slots.some((s) => !assign[s.name])} onClick={() => onSubmit({ kind: 'params', assignments: assign })}>Check</button>
    </div>
  )
}

function MiniTaskItem({ item, onSubmit, disabled, dark }: Props) {
  const t = item.minitask!
  const [code, setCode] = useState(t.starter)
  const [out, setOut] = useState<string>()
  const run = () => {
    const r = runC(assembleProgram('function', '#include <stdio.h>\n#include <stdlib.h>\n' + code, t.example), { record: false })
    setOut(r.compileErrors[0] ? `Compile error: ${r.compileErrors[0].msg}` : r.runtimeError ? `Runtime error: ${r.runtimeError.msg}` : r.output || '(no output)')
  }
  return (
    <div className="space-y-3">
      {item.code && <CodeBlock code={item.code} />}
      <div className="h-40 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700"><Editor value={code} onChange={setCode} dark={dark} readOnly={disabled} /></div>
      {t.example && <div className="text-xs text-slate-500">Run uses: <span className="code">{t.example}</span></div>}
      <div className="flex gap-2">
        <button className="btn-outline" onClick={run} disabled={disabled}>Run</button>
        <button className="btn-primary" disabled={disabled} onClick={() => onSubmit({ kind: 'minitask', code })}>Submit</button>
      </div>
      {out !== undefined && <pre className="code rounded-lg bg-slate-900 p-2 text-xs text-slate-100">{out}</pre>}
    </div>
  )
}
