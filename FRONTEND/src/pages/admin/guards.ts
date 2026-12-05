// Which user actions an admin may not take, and why. The server enforces the same rules (409 SELF_ACTION / LAST_ADMIN);
// this only disables the buttons with a short reason.
import type { Role } from '../../services/api/types'

export type Blocks = { disable?: string; role?: string; delete?: string }

/** `admins`: enabled admins in CForge, from the server. */
export function blocks(target: { id: string; role: Role; disabled: boolean }, me: string, admins: number): Blocks {
  const self = target.id === me
  const lastAdmin = target.role === 'admin' && !target.disabled && admins <= 1
  const last = 'CForge needs at least one admin.'
  return {
    disable: target.disabled ? undefined : self ? "You can't disable your own account." : lastAdmin ? last : undefined,
    role: target.role !== 'admin' ? undefined : self ? "You can't remove your own admin role." : lastAdmin ? last : undefined,
    delete: self ? "You can't delete your own account." : lastAdmin ? last : undefined,
  }
}
