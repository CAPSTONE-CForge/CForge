import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { activityAccess, buildModel, indexContent } from './adaptive'
import type { Submission } from './services/api/types'

const frontend = process.argv[2]
if (!frontend) throw new Error('Pass the path to the detached FRONTEND folder.')
const base = 'http://localhost:8080'
const origin = 'http://localhost:5173'
const health = await fetch(base + '/api/v1/health')
assert.equal(health.status, 200, 'Both backend dependencies must be ready')
assert.equal((await health.json()).status, 'UP')

const preflight = await fetch(base + '/api/v1/auth/register', {
  method: 'OPTIONS',
  headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization' },
})
assert.ok(preflight.ok, 'CORS preflight failed')
assert.equal(preflight.headers.get('access-control-allow-origin'), origin)
console.log('PASS: browser CORS preflight')

// Import the real client from the unchanged teammate worktree.
const { createApiServices } = await import(pathToFileURL(resolve(frontend, 'src/services/api/index.ts')).href)
let token: string | null = null
const api = createApiServices(base, { get: () => token, set: (value: string | null) => { token = value } })
const email = 'integration-' + randomUUID() + '@example.invalid'
const password = 'Test-' + randomUUID()
const session = await api.auth.register({ email, password, displayName: 'API integration test', demo: { scenario: 'A', title: 'API integration test' } })
assert.equal(session.student.email, email)
assert.equal((await api.auth.current())?.id, session.student.id)
console.log('PASS: registration and session restoration')

try {
  // Match the real React store's startup calls.
  const [catalog, events, drafts, settings, labs] = await Promise.all([
    api.content.catalog(), api.progress.events(), api.progress.drafts(), api.progress.settings(), api.content.labs(),
  ])
  assert.equal(catalog.objectives.length, 23)
  assert.ok(catalog.activities.length > 0)
  assert.equal(events.length, 0)
  assert.equal(drafts.length, 0)
  assert.ok(labs)
  console.log('PASS: frontend startup data')

  const index = indexContent(catalog)
  const model = buildModel(events, index, settings.thresholds)
  const candidate = catalog.activities.find((a: any) =>
    a.difficulty === 'easy' && ['code', 'fix'].includes(a.kind)
    && activityAccess(model, index, a.id).allowed && !activityAccess(model, index, a.id).readOnly)
  assert.ok(candidate, 'Expected an unlocked easy code activity')
  const activity = await api.content.activity(candidate.id)
  assert.equal(activity.id, candidate.id)
  for (const test of activity.tests) {
    if (test.hidden) {
      assert.equal(test.main, undefined)
      assert.equal(test.stdin, undefined)
      assert.equal(test.expectedOutput, undefined)
    }
  }
  console.log('PASS: activity retrieval without hidden test answers')

  const saved = await api.progress.saveDraft(activity.id, activity.starter)
  assert.equal(saved.activityId, activity.id)
  assert.equal((await api.progress.drafts()).find((d: any) => d.activityId === activity.id)?.code, activity.starter)
  const changed = await api.progress.saveSettings({ ...settings, theme: settings.theme === 'light' ? 'dark' : 'light' })
  assert.equal((await api.progress.settings()).theme, changed.theme)
  console.log('PASS: saved drafts and settings')

  const access = activityAccess(model, index, activity.id)
  const submission: Submission = { kind: 'code', code: activity.starter }
  const result = await api.evaluation.evaluate({ activityId: activity.id, submission, context: access.context })
  assert.equal(result.event.type, 'attempt')
  assert.equal(result.evaluation.activityId, activity.id)
  assert.equal(result.evaluation.submissionNo, 1)
  for (const test of result.evaluation.tests) {
    if (test.hidden) {
      assert.equal(test.actualOutput, undefined)
      assert.equal(test.expectedOutput, undefined)
      assert.equal(test.error, undefined)
      assert.equal(test.firstMismatch, undefined)
    }
  }
  console.log('PASS: C grading and attempt persistence (starter code need not pass)')

  const hint = await api.tutor.hint({ activityId: activity.id, level: 1, evaluationId: result.evaluation.id })
  assert.equal(hint.event.type, 'assist')
  assert.equal(hint.hint.level, 1)
  const answer = await api.tutor.ask({ activityId: activity.id, question: 'connect', evaluationId: result.evaluation.id })
  assert.equal(answer.simulated, true)
  assert.ok(answer.text)
  console.log('PASS: tutor hints and questions')

  const diagnostic = catalog.items.find((item: any) => item.purpose === 'diagnostic')
  assert.ok(diagnostic)
  const item = await api.evaluation.evaluateItem({ itemId: diagnostic.id, response: { kind: 'skip' } })
  assert.equal(item.event.type, 'diagnostic_response')
  assert.equal(item.skipped, true)
  await api.progress.append([{ type: 'diagnostic_completed', payload: {} }])
  const history = await api.progress.events()
  assert.ok(history.length >= 4)
  for (let i = 1; i < history.length; i++) assert.ok(Date.parse(history[i].ts) > Date.parse(history[i - 1].ts))
  await assert.rejects(api.progress.append([{ type: 'attempt', payload: {} }]), (error: any) => error.status === 422 || error.code === 'VALIDATION')
  console.log('PASS: diagnostic, ordered events and rejection of client-written attempts')

  await api.progress.reset()
  assert.equal((await api.progress.events()).length, 0)
  assert.equal((await api.progress.drafts()).length, 0)
  assert.equal((await api.progress.settings()).theme, changed.theme)
  console.log('PASS: reset preserves settings')
} finally {
  await api.auth.logout()
}

const login = await api.auth.login({ email, password })
assert.equal(login.student.id, session.student.id)
await api.auth.logout()
assert.equal(await api.auth.current(), null)
console.log('PASS: login and logout')
console.log('All frontend-client integration checks passed. The synthetic account remains in Supabase.')
