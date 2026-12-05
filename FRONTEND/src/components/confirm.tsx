// In-page confirmation dialog (browser confirm() is blocked inside sandboxed frames).
import { useSyncExternalStore } from 'react'
import { Modal } from './primitives'

type Req = { msg: string; action: string; resolve: (ok: boolean) => void } | null
let cur: Req = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
/** `action`: the confirm button's label, a verb naming what happens (e.g. "Disable account"). */
export function askConfirm(msg: string, action = 'Continue'): Promise<boolean> {
  return new Promise((resolve) => { cur = { msg, action, resolve }; emit() })
}
export function ConfirmHost() {
  const req = useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, () => cur)
  const done = (ok: boolean) => { req?.resolve(ok); cur = null; emit() }
  return (
    <Modal open={!!req} onClose={() => done(false)} title="Please confirm">
      <p className="text-sm">{req?.msg}</p>
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn-ghost" onClick={() => done(false)}>Cancel</button>
        <button className="btn-primary" onClick={() => done(true)}>{req?.action ?? 'Continue'}</button>
      </div>
    </Modal>
  )
}
