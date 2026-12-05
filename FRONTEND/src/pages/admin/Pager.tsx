// Previous / Next paging for server-paged admin lists.
export function Pager({ page, pageSize, total, onPage, busy, what }: { page: number; pageSize: number; total: number; onPage: (p: number) => void; busy: boolean; what: string }) {
  const last = Math.max(1, Math.ceil(total / pageSize))
  if (total <= pageSize && page === 1) return null
  const from = (page - 1) * pageSize + 1
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm text-ink-muted">
      <span aria-live="polite">Showing {Math.min(from, total)}–{Math.min(page * pageSize, total)} of {total} {what}</span>
      <span className="flex gap-2">
        <button className="btn btn-outline btn-sm" onClick={() => onPage(page - 1)} disabled={busy || page <= 1}>Previous page</button>
        <button className="btn btn-outline btn-sm" onClick={() => onPage(page + 1)} disabled={busy || page >= last}>Next page</button>
      </span>
    </nav>
  )
}
