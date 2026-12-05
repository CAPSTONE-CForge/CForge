// The admin area. Loaded only for a user the server calls an admin; every request is checked by the server again
// (403 FORBIDDEN), so a role changed meanwhile shows "no access" instead of data.
import { isServiceError } from '../../services/errors'
import { adminMessage } from './load'
import { Link } from '../../components/primitives'
import { Icon } from '../../components/icons'
import { PageHeader } from '../../components/ui'

/** What a failed load shows: "no access" for 403, otherwise the reason and Try again. */
export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  if (isServiceError(error) && error.status === 403 && error.code === 'FORBIDDEN') {
    return (
      <div className="mx-auto max-w-lg space-y-3 py-10 text-center" data-testid="no-access">
        <Icon name="lock" size={28} className="mx-auto text-ink-muted" />
        <h1 className="text-xl font-semibold">You don't have access to this page</h1>
        <p className="text-[15px] text-ink-muted">This page is for CForge admins.</p>
        <Link to="/" className="btn btn-primary">Go to the Dashboard</Link>
      </div>
    )
  }
  return (
    <div role="alert" className="cf-panel flex flex-wrap items-center justify-between gap-3 p-5">
      <p className="text-[15px]">{adminMessage(error)}</p>
      <button className="btn btn-outline" onClick={retry}>Try again</button>
    </div>
  )
}

/** Loading placeholder in the page's own shape. */
export const Skeleton = () => (
  <div className="space-y-3" role="status" aria-label="Loading">
    <div className="h-24 animate-pulse rounded-lg bg-sunken motion-reduce:animate-none" />
    <div className="h-64 animate-pulse rounded-lg bg-sunken motion-reduce:animate-none" />
  </div>
)

export default function AdminPage({ parts }: { parts: string[] }) {
  switch (parts[0]) {
    case undefined: return <PageHeader title="Admin dashboard" summary="Class-wide numbers from the CForge server." />
    default: return <p className="text-[15px]">That admin page does not exist. <Link to="/admin" className="text-accent underline">Go to the admin dashboard</Link>.</p>
  }
}
