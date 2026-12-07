// The grading service's HTTP listener: loopback only, every request authenticated with the shared secret.
// The endpoints themselves are in dispatch.ts.
import { createServer } from 'node:http'
import { timingSafeEqual } from 'node:crypto'
import { dispatch, Failure } from './dispatch'

const secret = process.env.CFORGE_GRADING_SECRET
if (!secret || secret.length < 32) throw new Error('Set CFORGE_GRADING_SECRET (at least 32 characters)')
const fail = (status: number, code: string, message: string): never => { throw new Failure(status, code, message) }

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
    res.end(JSON.stringify(dispatch(req.url ?? '', body)))
  } catch (e) {
    const f = e instanceof Failure ? e : new Failure(500, 'INTERNAL', 'Grading service could not complete the request.')
    res.writeHead(f.status).end(JSON.stringify({ error: { code: f.code, message: f.message, details: f.details } }))
  }
}).listen(Number(process.env.PORT ?? process.env.CFORGE_GRADING_PORT ?? 8081), process.env.CFORGE_GRADING_HOST ?? '127.0.0.1', () => console.log('CForge grading service ready'))
