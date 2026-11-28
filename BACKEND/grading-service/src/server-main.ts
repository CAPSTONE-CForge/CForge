import { createServer } from 'node:http'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import * as s from './content/server'
import { activityAccess, buildModel, indexContent } from './adaptive'
import { computeAssistance } from './services/assistance'
import { hintFor, answerFor } from './services/mock/tutorRules'

const secret = process.env.CFORGE_GRADING_SECRET
if (!secret || secret.length < 32) throw new Error('Set CFORGE_GRADING_SECRET (at least 32 characters)')
const catalog = s.buildCatalog()
const index = indexContent(catalog)
class Failure extends Error {
  constructor(public status: number, public code: string, message: string, public details?: object) { super(message) }
}
const fail = (status: number, code: string, message: string, details?: object): never => { throw new Failure(status, code, message, details) }
const invalid = (message: string): never => fail(422, 'VALIDATION', message)
const getActivity = (id: string) => s.ACT[id] ?? fail(404, 'NOT_FOUND', 'Unknown activity.')
const getItem = (id: string) => s.ITEM[id] ?? fail(404, 'NOT_FOUND', 'Unknown item.')
const contexts = ['practice', 'verification', 'remediation', 'integration', 'resume']
const submissions: Record<string,string> = { code: 'code', fix: 'code', trace: 'trace', build: 'build', memory: 'memory' }
function strings(v: unknown): boolean { return Array.isArray(v) && v.every(x => typeof x === 'string') }
function stringMap(v: unknown): boolean { return !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(x => typeof x === 'string') }
function dispatch(path: string, body: any): any {
  if (path === '/catalog') return catalog
  if (path === '/activity') return s.toActivityDTO(getActivity(body.id))
  const req = body.request
  if (!req || typeof req !== 'object') invalid('Missing request.')
  if (path === '/evaluate') {
    const a = getActivity(req.activityId)
    const sub = req.submission
    if (!sub || submissions[a.kind] !== sub.kind || !contexts.includes(req.context)) invalid('Invalid submission kind or context.')
    if ((sub.kind === 'code' && (typeof sub.code !== 'string' || sub.code.length > 50000)) ||
        (sub.kind === 'trace' && !strings(sub.lines)) ||
        (sub.kind === 'build' && !strings(sub.tokens)) ||
        (sub.kind === 'memory' && !stringMap(sub.cells))) invalid('Invalid submission.')
    const events = body.events
    const access = activityAccess(buildModel(events, index, body.settings.thresholds), index, a.id)
    if (!access.allowed || access.readOnly) fail(403, 'FORBIDDEN', access.reason || 'This activity is locked.', { reason: 'ACTIVITY_LOCKED', activityId: a.id })
    const submissionNo = events.filter((e: any) => e.type === 'attempt' && e.payload.activityId === a.id).length + 1
    const evaluation = s.grade({ activity: a, submission: sub, context: req.context, submissionNo, id: randomUUID(), now: new Date().toISOString() })
    const payload = {
      evaluationId: evaluation.id, activityId: a.id, objective: a.so, difficulty: a.diff, kind: a.kind,
      context: req.context, ...(req.remediationId ? { remediationId: req.remediationId } : {}),
      submissionNo, passed: evaluation.passed, compiled: evaluation.compiled,
      testsPassed: evaluation.tests.filter(t => t.passed).length, testsTotal: evaluation.tests.length,
      checksPassed: evaluation.checks.filter(c => c.passed).length, checksTotal: evaluation.checks.length,
      passedSkills: evaluation.bySubSkill.filter(x => x.failed === 0).map(x => x.subSkill),
      failedSkills: evaluation.bySubSkill.filter(x => x.failed > 0).map(x => x.subSkill),
      diagnosis: evaluation.diagnosis, ...(evaluation.trace ? { traceAccuracy: evaluation.trace.accuracy } : {}),
      ...(sub.kind === 'code' ? { code: sub.code } : {}), assistance: computeAssistance(events, a.id, a.kind)
    }
    return { evaluation, type: 'attempt', payload }
  }
  if (path === '/item') {
    const item = getItem(req.itemId), response = req.response
    if (!response || (response.kind !== 'skip' && response.kind !== item.type)) invalid('Invalid item response.')
    if (req.remediationId && response.kind === 'skip') invalid('The quick check cannot be skipped.')
    const valid = ({ skip: () => true, build: () => strings(response.tokens), order: () => Array.isArray(response.order) && response.order.every(Number.isInteger),
      memory: () => stringMap(response.cells), arrow: () => typeof response.target === 'string', repair: () => typeof response.line === 'string',
      params: () => stringMap(response.assignments), minitask: () => typeof response.code === 'string' && response.code.length <= 50000 } as Record<string, () => boolean>)[response.kind]
    if (!valid?.()) invalid('Malformed item response.')
    const g = s.gradeItem(item, response)
    const payload = req.remediationId
      ? { remediationId: req.remediationId, itemId: item.id, subSkill: item.subSkills[0], correct: g.correct, response: g.response }
      : { itemId: item.id, objective: item.so, subSkills: item.subSkills, correct: g.correct, skipped: g.skipped, response: g.response }
    return { correct: g.correct, skipped: g.skipped, feedback: g.feedback, output: g.output,
      type: req.remediationId ? 'quickcheck_response' : 'diagnostic_response', payload }
  }
  if (path === '/hint' || path === '/ask') {
    const a = getActivity(req.activityId)
    const ev = body.evaluation
    if (path === '/hint') {
      const max = a.diff === 'easy' ? 3 : a.diff === 'medium' ? 2 : 0
      if (!Number.isInteger(req.level) || req.level < 1 || req.level > max) fail(403, 'FORBIDDEN', 'This hint level is not available.')
      return { hint: hintFor(s, a, req.level, ev, req.line), type: 'assist', payload: { activityId: a.id, kind: 'hint', level: req.level, source: 'student' } }
    }
    if (a.diff === 'hard') fail(403, 'FORBIDDEN', 'Tutor questions are switched off for Hard activities.')
    if (!['now', 'why', 'revisit', 'connect'].includes(req.question)) invalid('Unknown tutor question.')
    if (req.step && (!strings(req.step.narration) || typeof req.step.fn !== 'string')) invalid('Invalid visualizer step.')
    return { text: answerFor(s, a, req, ev), simulated: true }
  }
  return fail(404, 'NOT_FOUND', 'Unknown internal endpoint.')
}
createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json')
  const supplied = Buffer.from(String(req.headers['x-grading-secret'] ?? ''))
  const expected = Buffer.from(secret)
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    res.writeHead(401).end(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Invalid service credentials.' } })); return
  }
  try {
    if (req.method !== 'POST') fail(400, 'BAD_REQUEST', 'POST required.')
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      if (size > 16 * 1024 * 1024) fail(422, 'VALIDATION', 'Request is too large.')
      chunks.push(chunk)
    }
    let body: any
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { fail(400, 'BAD_REQUEST', 'Invalid JSON.') }
    const result = dispatch(req.url ?? '', body)
    res.end(JSON.stringify(result))
  } catch (e) {
    const f = e instanceof Failure ? e : new Failure(500, 'INTERNAL', 'Grading service could not complete the request.')
    res.writeHead(f.status).end(JSON.stringify({ error: { code: f.code, message: f.message, details: f.details } }))
  }
}).listen(Number(process.env.CFORGE_GRADING_PORT ?? 8081), '127.0.0.1', () => console.log('CForge grading service ready on loopback'))
