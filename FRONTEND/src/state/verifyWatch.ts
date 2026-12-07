// While a page waits for an emailed link (the Verify page, or the Forgot password page after sending): notice at once
// when another tab of this browser used the link, and ask the server every 5 s while this tab is visible. Hidden tabs
// do not poll; a 429 waits for Retry-After. Each kind of link has its own signal, so the tabs of one never answer the
// other.
import { isServiceError } from '../services/errors'

const CHANNEL = 'cforge-auth'
/** 'verified': the email verification link. 'password-reset': the password reset link. */
export type LinkKind = 'verified' | 'password-reset'
const KEY: Record<LinkKind, string> = { verified: 'cforge:v2:verified-at', 'password-reset': 'cforge:v2:password-reset-at' }

/** Tells this browser's other tabs that the link was used (BroadcastChannel, with a storage event as fallback). */
export function announceVerified(kind: LinkKind = 'verified') {
  try { const c = new BroadcastChannel(CHANNEL); c.postMessage({ t: kind }); c.close() } catch { /* not supported */ }
  try { globalThis.localStorage?.setItem(KEY[kind], String(Date.now())) } catch { /* storage blocked */ }
}

/** The tab that opened the emailed link asks whether a tab of this browser is still waiting for it (the registration
 *  tab on the Verify page, or the tab that asked for a password reset). That tab answers at once and continues to the
 *  Dashboard itself, so the link tab only confirms and does not open a second Dashboard. Resolves false when no tab
 *  answers in time (none open, or no BroadcastChannel). */
export function handOffToWaitingTab(waitMs = 800, kind: LinkKind = 'verified'): Promise<boolean> {
  let channel: BroadcastChannel
  try { channel = new BroadcastChannel(CHANNEL) } catch { return Promise.resolve(false) }
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return new Promise((resolve) => {
    const done = (answered: boolean) => { clearTimeout(timer); channel.close(); resolve(answered) }
    const timer = setTimeout(() => done(false), waitMs)
    channel.onmessage = (e: MessageEvent) => { if (e.data?.t === 'waiting' && e.data.id === id) done(true) }
    channel.postMessage({ t: kind, id })
  })
}

/** Runs `check` (resolves true once the link was used, which ends the watch) on a signal from another tab and every
 *  `everyMs` while visible. Returns stop(). */
export function watchVerification(check: () => Promise<boolean>, everyMs = 5000, kind: LinkKind = 'verified'): () => void {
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
  const onStorage = (e: Event) => { if ((e as StorageEvent).key === KEY[kind]) atOnce() }
  let channel: BroadcastChannel | undefined
  try {
    channel = new BroadcastChannel(CHANNEL)
    channel.onmessage = (e: MessageEvent) => {
      if (e.data?.t !== kind) return // the other kind of link, or this kind's "waiting" answers
      if (e.data.id) channel?.postMessage({ t: 'waiting', id: e.data.id }) // "I am the tab that is waiting"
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
