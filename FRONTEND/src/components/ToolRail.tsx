import { Icon, type IconName } from './icons'

export type Tool = 'tutor' | 'viz' | 'feedback' | 'errors' | 'console'
const TOOLS: { id: Tool; label: string; icon: IconName }[] = [
  { id: 'tutor', label: 'Tutor', icon: 'chat' },
  { id: 'viz', label: 'Visualize', icon: 'play' },
  { id: 'feedback', label: 'Feedback', icon: 'check' },
  { id: 'errors', label: 'Errors', icon: 'alert' },
  { id: 'console', label: 'Console', icon: 'terminal' },
]

/** The activity page's tools: a column beside the work on wide screens, a row below 1024px.
 *  `badges`: what needs attention; `text` is shown, `label` is what a screen reader hears. */
export function ToolRail({ row, open, badges, onSelect }: { row: boolean; open: Tool | null; badges: Partial<Record<Tool, { text: string; label: string }>>; onSelect: (t: Tool | null) => void }) {
  const btn = 'relative flex min-h-[52px] min-w-[56px] flex-col items-center justify-center gap-1 rounded-md px-1 text-xs font-medium transition-colors'
  return (
    <nav aria-label="Activity tools" className={`cf-panel flex shrink-0 gap-1 p-1 ${row ? 'flex-row justify-between overflow-x-auto' : 'w-[72px] flex-col'}`}>
      {TOOLS.map((t) => (
        <button key={t.id} type="button" aria-pressed={open === t.id} onClick={() => onSelect(open === t.id ? null : t.id)}
          className={`${btn} ${row ? 'flex-1' : ''} ${open === t.id ? 'bg-accent-soft text-ink' : 'text-ink-muted hover:bg-sunken hover:text-ink'}`}>
          <Icon name={t.icon} />
          <span>{t.label}</span>
          {badges[t.id] && (
            <>
              <span aria-hidden className="absolute right-1 top-1 min-w-4 rounded-full border border-line-strong bg-surface px-1 text-xs leading-4 text-ink">{badges[t.id]!.text}</span>
              <span className="sr-only">, {badges[t.id]!.label}</span>
            </>
          )}
        </button>
      ))}
      {!row && <button type="button" className={`${btn} mt-auto text-ink-muted hover:bg-sunken hover:text-ink disabled:opacity-40`} aria-label="Close the tool panel" title="Close the tool panel" disabled={!open} onClick={() => onSelect(null)}><Icon name="expand" /></button>}
    </nav>
  )
}
