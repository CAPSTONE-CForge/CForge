import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { activityAccess, buildModel, indexContent } from './adaptive'
import { THRESHOLDS, type Submission } from './services/api/types'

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
const prompt = createInterface({ input: process.stdin, output: process.stdout })
const email = (await prompt.question('Enter a NEW test email address you control (test account will be reset): ')).trim().toLowerCase()
const password = 'Test-' + randomUUID()
const registration = await api.auth.register({ email, password, displayName: 'API integration test', demo: { scenario: 'A', title: 'API integration test' } })
const session = registration.session
assert.equal(registration.status, 'pending_verification')
assert.equal(session.student.email, email)
assert.equal(session.student.emailVerified, false)
assert.equal((await api.auth.current())?.id, session.student.id)
console.log('PASS: registration and session restoration')

try {
  assert.equal((await api.auth.getVerificationStatus()).verified, false)
  await assert.rejects(api.progress.events(), (error: any) => error.code === 'EMAIL_NOT_VERIFIED')
  await prompt.question('Open the email link in a fresh private browser window on this computer. Confirm the dashboard opens without entering credentials, then press Enter: ')
  prompt.close()
  assert.equal((await api.auth.getVerificationStatus()).verified, true)
  assert.equal((await api.auth.current())?.emailVerified, true)
  console.log('PASS: original session sees verified status; confirm automatic dashboard login separately in browser')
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
  const model = buildModel(events, index, THRESHOLDS)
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
  assert.ok(answer.source === 'ai' || answer.source === 'rules')
  assert.equal(answer.simulated, answer.source === 'rules')
  assert.equal(answer.event?.payload.kind, 'tutor')
  assert.ok(hint.hint.source === 'ai' || hint.hint.source === 'rules')
  console.log('Tutor sources:', hint.hint.source, answer.source)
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
  assert.ok((await api.progress.events()).every((e: any) => e.type === 'progress_reset'))
  assert.equal((await api.progress.drafts()).length, 0)
  assert.equal((await api.progress.settings()).theme, changed.theme)
  console.log('PASS: reset preserves settings')
} finally {
  prompt.close()
  await api.auth.logout()
}

const login = await api.auth.login({ email, password })
assert.equal(login.student.id, session.student.id)
await api.auth.logout()
assert.equal(await api.auth.current(), null)
console.log('PASS: login and logout')
console.log('All frontend-client integration checks passed. The test account remains in Supabase.')
