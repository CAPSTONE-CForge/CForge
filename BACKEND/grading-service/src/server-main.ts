import { createServer } from 'node:http'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import * as s from './content/server'
import { activityAccess, buildModel, hintCap, reinforcementCheck, verificationActivity, indexContent } from './adaptive'
import { THRESHOLDS } from './services/api/types'
import { submissionHash } from './services/submissions'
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
// Send only curated curriculum text and bounded categories, not raw code or narration.
function safeEvaluation(ev: any): any {
  if (!ev) return undefined
  const d = ev.diagnosis
  const skill = typeof d?.subSkill === 'string' && Object.prototype.hasOwnProperty.call(s.SUBSKILL, d.subSkill) ? d.subSkill : undefined
  const pattern = typeof d?.errorPattern === 'string' && Object.prototype.hasOwnProperty.call(s.PATTERN, d.errorPattern) ? d.errorPattern : undefined
  const line = Number.isInteger(d?.evidence?.line) && d.evidence.line > 0 && d.evidence.line < 100000 ? d.evidence.line : undefined
  return { tests: [], diagnostics: [], diagnosis: { status: d?.status === 'none' ? 'none' : skill ? 'identified' : 'unidentified', subSkill: skill, errorPattern: pattern, evidence: { line } } }
}
function safeStep(step: any): string {
  if (!step) return 'The learner has not run the visualizer. Ask them to run it and inspect a step.'
  const line = Number.isInteger(step.line) && step.line > 0 && step.line < 100000 ? step.line : undefined
  const n = Array.isArray(step.narration) ? step.narration.filter((v: unknown) => typeof v === 'string').slice(0, 30).join(' ') : ''
  const categories = [
    [/through a pointer/i, 'A write through a pointer can affect the original memory location.'],
    [/receive copies/i, 'C parameters receive copies of arguments.'],
    [/returns/i, 'A return value must be used or stored by the caller to affect later work.'],
    [/reserved/i, 'The visualizer reports a memory reservation.'],
    [/released/i, 'The visualizer reports released memory.'],
    [/changed|wrote/i, 'The visualizer reports a memory change.'],
  ] as const
  return [line ? 'Current line ' + line + '.' : '', ...categories.filter(([r]) => r.test(n)).map(([, text]) => text),
    'Ask the learner to inspect memory and compare the previous step. Do not infer a specific value or variable.'].filter(Boolean).join(' ')
}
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
    const access = activityAccess(buildModel(events, index, THRESHOLDS), index, a.id)
    if (!access.allowed || access.readOnly) fail(403, 'FORBIDDEN', access.reason || 'This activity is locked.', { reason: 'ACTIVITY_LOCKED', activityId: a.id })
    const submissionNo = events.filter((e: any) => e.type === 'attempt' && e.payload.activityId === a.id).length + 1
    const evaluation = s.grade({ activity: a, submission: sub, context: req.context, submissionNo, id: randomUUID(), now: new Date().toISOString() })
    const hash = submissionHash(sub)
    const same = events.find((e: any) => e.type === 'attempt' && e.payload.activityId === a.id && e.payload.submissionHash === hash)
    const payload = {
      submissionHash: hash, ...(same ? { duplicateOf: same.id } : {}),
      ...(req.clientRequestId ? { clientRequestId: req.clientRequestId } : {}),
      ...(req.clientSubmittedAt ? { clientSubmittedAt: req.clientSubmittedAt } : {}),
      ...(typeof req.activeMs === 'number' && Number.isFinite(req.activeMs) && req.activeMs >= 0 ? { responseMs: Math.min(Math.round(req.activeMs), 864e5) } : {}),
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
    const model = buildModel(body.events, index, THRESHOLDS)
    const access = activityAccess(model, index, a.id)
    if (!access.allowed || access.readOnly) fail(403, 'FORBIDDEN', access.reason || 'This activity is locked.', { reason: 'ACTIVITY_LOCKED', activityId: a.id })
    const verifying = verificationActivity(model, index, a.id) || reinforcementCheck(model, index, a.id)
    if (path === '/hint') {
      const max = hintCap(model, index, a.id)
      if (!Number.isInteger(req.level) || req.level < 1 || req.level > max) fail(403, 'FORBIDDEN', 'This hint level is not available.')
      const line = Number.isInteger(req.line) && req.line > 0 && req.line < 100000 ? req.line : undefined
      const safe = hintFor(s, a, req.level, safeEvaluation(ev), line)
      return { hint: hintFor(s, a, req.level, ev, req.line), aiContext: 'Hint level ' + req.level + ': ' + safe.text, type: 'assist', payload: { activityId: a.id, kind: 'hint', level: req.level, source: 'student' } }
    }
    if (verifying || a.diff === 'hard') fail(403, 'FORBIDDEN', 'Tutor questions are off during verification, reinforcement checks and Hard activities.')
    if (!['now', 'why', 'revisit', 'connect'].includes(req.question)) invalid('Unknown tutor question.')
    if (req.step && (!strings(req.step.narration) || typeof req.step.fn !== 'string')) invalid('Invalid visualizer step.')
    const aiContext = req.question === 'now' || req.question === 'why'
      ? (req.question === 'now' ? 'Explain the current visualizer step. ' : 'Explain the possible cause of a change. ') + safeStep(req.step)
      : answerFor(s, a, { activityId: a.id, question: req.question }, safeEvaluation(ev))
    return { text: answerFor(s, a, req, ev), simulated: true, aiContext, payload: { activityId: a.id, kind: 'tutor', source: 'student' } }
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
