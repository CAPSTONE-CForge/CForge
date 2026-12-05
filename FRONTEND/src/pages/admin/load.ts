// Loading admin data: one request per key, the last answer wins, earlier data stays on screen while reloading.
import { useEffect, useState } from 'react'
import { isServiceError } from '../../services/errors'

/** Fixed text for failures the admin cannot act on; a 4xx keeps the contract's message. */
export function adminMessage(e: unknown): string {
  if (isServiceError(e) && e.status >= 400 && e.status < 500) return e.message
  return 'The server did not answer. Try again.'
}

export type Load<T> = { data: T | null; error: unknown; busy: boolean; reload: () => void }
/** Loads on mount and whenever `key` changes. */
export function useLoad<T>(load: () => Promise<T>, key: string): Load<T> {
  const [n, setN] = useState(0)
  const id = `${key}#${n}`
  const [got, setGot] = useState<{ id: string; data: T | null; error: unknown }>({ id: '', data: null, error: null })
  useEffect(() => {
    let live = true
    load().then((data) => { if (live) setGot({ id, data, error: null }) }, (error) => { if (live) setGot((g) => ({ id, data: g.data, error })) })
    return () => { live = false }
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  const busy = got.id !== id
  return { data: got.data, error: busy ? null : got.error, busy, reload: () => setN((x) => x + 1) }
}
