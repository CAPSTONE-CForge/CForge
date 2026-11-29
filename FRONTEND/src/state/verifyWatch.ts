// While the Verify page is open: notice at once when another tab verified, and ask the server every 5 s
// while this tab is visible. Hidden tabs do not poll; a 429 waits for Retry-After.
import { isServiceError } from '../services/errors'

const CHANNEL = 'cforge-auth'
const KEY = 'cforge:v2:verified-at'

/** Tells this browser's other tabs that the student just verified (BroadcastChannel, with a storage event as fallback). */
export function announceVerified() {
  try { const c = new BroadcastChannel(CHANNEL); c.postMessage('verified'); c.close() } catch { /* not supported */ }
  try { globalThis.localStorage?.setItem(KEY, String(Date.now())) } catch { /* storage blocked */ }
}

/** Runs `check` (resolves true once verified, which ends the watch) on a signal from another tab and every `everyMs` while visible. Returns stop(). */
export function watchVerification(check: () => Promise<boolean>, everyMs = 5000): () => void {
  let stopped = false
  let busy = false
  let again = false
  let notBefore = 0 // set by a 429
  let timer: ReturnType<typeof setTimeout> | undefined
  const hidden = () => globalThis.document?.visibilityState === 'hidden'
  const schedule = (ms: number) => {
    clearTimeout(timer)
    if (!stopped && !hidden()) timer = setTimeout(run, Math.max(ms, notBefore - Date.now()))
  }
  async function run() {
    if (stopped) return
    if (busy) { again = true; return }
    busy = true
    try {
      if (await check()) return stop()
    } catch (e) {
      if (isServiceError(e) && e.status === 429) notBefore = Date.now() + Number(e.details?.retryAfterSec ?? 60) * 1000
    } finally {
      busy = false
    }
    schedule(again ? 0 : everyMs)
    again = false
  }
  const now = () => schedule(0)
  const onVisibility = () => (hidden() ? clearTimeout(timer) : now())
  const onStorage = (e: Event) => { if ((e as StorageEvent).key === KEY) now() }
  let channel: BroadcastChannel | undefined
  try { channel = new BroadcastChannel(CHANNEL); channel.onmessage = now } catch { /* not supported */ }
  globalThis.document?.addEventListener('visibilitychange', onVisibility)
  globalThis.addEventListener?.('storage', onStorage)
  function stop() {
    stopped = true
    clearTimeout(timer)
    channel?.close()
    globalThis.document?.removeEventListener('visibilitychange', onVisibility)
    globalThis.removeEventListener?.('storage', onStorage)
  }
  schedule(everyMs)
  return stop
}
