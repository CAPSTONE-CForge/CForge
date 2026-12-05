// Admin area: role from the server only, 403 ACCOUNT_DISABLED handling, and the rules the contract asks of the server
// (checked here against the in-memory test server, which follows the contract).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApiServices } from '../src/services/api/index'
import { isServiceError } from '../src/services/errors'
import { isAdmin } from '../src/state/store'
import { createMemoryServices } from './support/memoryServices'
import { blocks } from '../src/pages/admin/guards'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fetchMock = vi.fn()
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock) })
afterEach(() => vi.unstubAllGlobals())

async function code(p: Promise<unknown>) {
  try { await p } catch (e) { return isServiceError(e) ? `${e.status} ${e.code}` : String(e) }
  return 'ok'
}

/** Two accounts; `admin` is made an admin in the database (as Alvarado sets the first one) and signed in. */
async function setup() {
  const s = createMemoryServices()
  const ana = (await s.auth.register({ displayName: 'Ana Student', email: 'ana@example.com', password: 'password123' })).session.student
  const ada = (await s.auth.register({ displayName: 'Ada Admin', email: 'ada@example.com', password: 'password123' })).session.student
  s.db.saveAccounts(s.db.accounts().map((a) => (a.id === ada.id ? { ...a, role: 'admin' as const } : a)))
  return { s, ana, ada }
}

describe('role', () => {
  it('only an explicit admin role from the server counts', () => {
    const base = { id: '1', displayName: 'A', email: 'a@example.com', createdAt: '' }
    expect(isAdmin({ ...base, role: 'admin' })).toBe(true)
    expect(isAdmin({ ...base, role: 'student' })).toBe(false)
    expect(isAdmin({ ...base })).toBe(false) // an older server sends no role
    expect(isAdmin({ ...base, role: 'Admin' as never })).toBe(false)
    expect(isAdmin(null)).toBe(false)
  })
})

describe('403 ACCOUNT_DISABLED', () => {
  it('drops the token and tells the app, which signs out', async () => {
    let token: string | null = 'tok'
    const api = createApiServices('http://api.test', { get: () => token, set: (t) => { token = t } })
    // the node test environment has no window events: give the client a target to dispatch on
    const target = new EventTarget()
    vi.stubGlobal('dispatchEvent', target.dispatchEvent.bind(target))
    const heard = vi.fn()
    target.addEventListener('cforge:account-disabled', heard)
    fetchMock.mockResolvedValue(json(403, { error: { code: 'ACCOUNT_DISABLED', message: 'This account has been disabled. Contact your instructor.' } }))
    expect(await code(api.progress.events())).toBe('403 ACCOUNT_DISABLED')
    expect(token).toBeNull()
    expect(heard).toHaveBeenCalledTimes(1)
  })
  it('another 403 keeps the token', async () => {
    let token: string | null = 'tok'
    const api = createApiServices('http://api.test', { get: () => token, set: (t) => { token = t } })
    fetchMock.mockResolvedValue(json(403, { error: { code: 'FORBIDDEN', message: 'This is for CForge admins only.' } }))
    expect(await code(api.admin.summary())).toBe('403 FORBIDDEN')
    expect(token).toBe('tok')
  })
  it('test server: a disabled account cannot sign in, and its open session ends at the next request', async () => {
    const { s, ana } = await setup()
    await s.auth.login({ email: 'ana@example.com', password: 'password123' })
    s.db.saveAccounts(s.db.accounts().map((a) => (a.id === ana.id ? { ...a, disabled: true } : a)))
    expect(await code(s.progress.events())).toBe('403 ACCOUNT_DISABLED')
    expect(s.db.session()).toBeNull()
    expect(await code(s.auth.login({ email: 'ana@example.com', password: 'password123' }))).toBe('403 ACCOUNT_DISABLED')
  })
})

describe('admin endpoints', () => {
  it('use /api/v1/admin/* with the documented paths and bodies', async () => {
    const api = createApiServices('http://api.test', { get: () => 'tok', set: () => {} })
    fetchMock.mockImplementation(async () => json(200, {}))
    await api.admin.users({ q: 'ana b', role: 'student', verified: false, page: 2 })
    await api.admin.setRole('u/1', 'admin')
    await api.admin.setDisabled('u1', true)
    await api.admin.audit({ targetId: 'u1' })
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
    await api.admin.deleteUser('u1', 'ana@example.com')
    const calls = fetchMock.mock.calls.map(([url, init]) => `${init.method} ${url} ${init.body ?? ''}`.trim())
    expect(calls).toEqual([
      'GET http://api.test/api/v1/admin/users?q=ana+b&role=student&verified=false&page=2',
      'PUT http://api.test/api/v1/admin/users/u%2F1/role {"role":"admin"}',
      'PUT http://api.test/api/v1/admin/users/u1/disabled {"disabled":true}',
      'GET http://api.test/api/v1/admin/audit?targetId=u1',
      'DELETE http://api.test/api/v1/admin/users/u1 {"confirmEmail":"ana@example.com"}',
    ])
  })
  it('a 429 on a resend is a countdown, not an error', async () => {
    const api = createApiServices('http://api.test', { get: () => 'tok', set: () => {} })
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Wait.' } }), { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '42' } }))
    expect(await api.admin.sendPasswordReset('u1')).toEqual({ status: 'rate_limited', retryAfterSec: 42 })
  })
})

describe('test server follows the contract rules', () => {
  it('a student gets 403 FORBIDDEN from every admin call', async () => {
    const { s, ana } = await setup()
    await s.auth.login({ email: 'ana@example.com', password: 'password123' })
    for (const p of [s.admin.summary(), s.admin.users({}), s.admin.user(ana.id), s.admin.setRole(ana.id, 'admin'), s.admin.audit({})]) expect(await code(p)).toBe('403 FORBIDDEN')
    expect(s.db.audit()).toEqual([])
  })
  it('an admin cannot disable themselves or remove their own role; nothing is logged for a refusal', async () => {
    const { s, ada } = await setup()
    expect(await code(s.admin.setDisabled(ada.id, true))).toBe('409 SELF_ACTION')
    expect(await code(s.admin.setRole(ada.id, 'student'))).toBe('409 SELF_ACTION')
    expect(await code(s.admin.deleteUser(ada.id, 'ada@example.com'))).toBe('409 SELF_ACTION')
    expect(s.db.audit()).toEqual([])
  })
  it('role changes and disabling are logged with who, what, target, when, old and new value, and never a secret', async () => {
    const { s, ana, ada } = await setup()
    await s.admin.setRole(ana.id, 'admin')
    await s.admin.setRole(ana.id, 'student')
    await s.admin.setDisabled(ana.id, true)
    await s.admin.sendPasswordReset(ana.id)
    const log = (await s.admin.audit({})).items
    expect(log.map((e) => e.action)).toEqual(['password_reset_sent', 'account_disabled', 'role_changed', 'role_changed'])
    expect(log[2]).toMatchObject({ actor: { id: ada.id, displayName: 'Ada Admin' }, target: { type: 'user', id: ana.id, label: 'Ana Student' }, before: { role: 'admin' }, after: { role: 'student' } })
    expect(JSON.stringify(log)).not.toMatch(/password(Hash)?"|salt|token|https?:/i)
    expect((await s.admin.user(ana.id)).disabled).toBe(true)
  })
  it('hard delete needs the user\'s email typed exactly', async () => {
    const { s, ana } = await setup()
    expect(await code(s.admin.deleteUser(ana.id, 'someone@example.com'))).toBe('422 VALIDATION')
    expect(await code(s.admin.deleteUser(ana.id, 'ANA@example.com'))).toBe('ok')
    expect(await code(s.admin.user(ana.id))).toBe('404 NOT_FOUND')
  })
  it('users: search, filter and paging happen on the server; the rows carry no password or token', async () => {
    const { s } = await setup()
    const all = await s.admin.users({ pageSize: 1 })
    expect(all.total).toBe(2)
    expect(all.items).toHaveLength(1)
    expect((await s.admin.users({ q: 'ana' })).items.map((u) => u.displayName)).toEqual(['Ana Student'])
    expect((await s.admin.users({ role: 'admin' })).items.map((u) => u.displayName)).toEqual(['Ada Admin'])
    expect(Object.keys(all.items[0]).sort()).toEqual(['createdAt', 'disabled', 'displayName', 'email', 'emailVerified', 'id', 'lastActiveAt', 'role', 'statusSummary'])
  })
})

describe('which account buttons are disabled, and why', () => {
  const user = (id: string, role: 'student' | 'admin', disabled = false) => ({ id, role, disabled })
  it('an admin cannot disable, delete or demote themselves', () => {
    expect(blocks(user('me', 'admin'), 'me', 3)).toEqual({ disable: "You can't disable your own account.", role: "You can't remove your own admin role.", delete: "You can't delete your own account." })
  })
  it('the last enabled admin cannot be disabled, demoted or deleted', () => {
    expect(blocks(user('other', 'admin'), 'me', 1)).toEqual({ disable: 'CForge needs at least one admin.', role: 'CForge needs at least one admin.', delete: 'CForge needs at least one admin.' })
  })
  it('another admin, while others remain, and any student, are open to every action', () => {
    expect(blocks(user('other', 'admin'), 'me', 2)).toEqual({})
    expect(blocks(user('ana', 'student'), 'me', 1)).toEqual({})
  })
  it('enabling a disabled account is never blocked', () => {
    expect(blocks(user('other', 'admin', true), 'me', 1).disable).toBeUndefined()
  })
})
