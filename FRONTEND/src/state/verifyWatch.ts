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

/** The tab that opened the emailed link asks whether a registration tab of this browser is still waiting on the
 *  Verify page. That tab answers at once and continues to the Dashboard itself, so the link tab only confirms and does
 *  not open a second Dashboard. Resolves false when no tab answers in time (none open, or no BroadcastChannel). */
export function handOffToWaitingTab(waitMs = 800): Promise<boolean> {
  let channel: BroadcastChannel
  try { channel = new BroadcastChannel(CHANNEL) } catch { return Promise.resolve(false) }
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return new Promise((resolve) => {
    const done = (answered: boolean) => { clearTimeout(timer); channel.close(); resolve(answered) }
    const timer = setTimeout(() => done(false), waitMs)
    channel.onmessage = (e: MessageEvent) => { if (e.data?.t === 'waiting' && e.data.id === id) done(true) }
    channel.postMessage({ t: 'verified', id })
  })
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
  // a signal from another tab is acted on even while this tab is hidden: the student is reading the link tab, and this
  // tab should already show the Dashboard when they come back to it
  const atOnce = () => { if (stopped) return; clearTimeout(timer); void run() }
  const onVisibility = () => (hidden() ? clearTimeout(timer) : now())
  const onStorage = (e: Event) => { if ((e as StorageEvent).key === KEY) atOnce() }
  let channel: BroadcastChannel | undefined
  try {
    channel = new BroadcastChannel(CHANNEL)
    channel.onmessage = (e: MessageEvent) => {
      if (e.data?.t === 'verified' && e.data.id) channel?.postMessage({ t: 'waiting', id: e.data.id }) // "I am the registration tab"
      atOnce()
    }
  } catch { /* not supported */ }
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
