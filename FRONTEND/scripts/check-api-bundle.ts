// Builds the app and fails if any answer reaches the browser bundle.
//   npm run check:bundle
// Markers: lines of reference solutions and hidden-test drivers that appear nowhere in the public content
// (catalog + activity DTOs), so finding one in the built JavaScript means answers shipped.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'
import { ACTIVITIES } from '../src/content/bank/index'
import { buildCatalog, toActivityDTO } from '../src/content/catalog'
import { CHALLENGES } from '../src/content/challenges'
import { allForms } from '../src/content/formal/forms'
import { keyPatternsIn } from './no-secrets'

// the 345 activities, the integrated challenges and the formal assessment tasks (which must never reach the browser at all)
const ALL = [...ACTIVITIES, ...CHALLENGES, ...allForms().flatMap((f) => f.tasks.map((t) => t.activity))]
const publicText = JSON.stringify([buildCatalog(), ALL.map(toActivityDTO)])
const markers = new Set<string>()
for (const a of ALL) {
  const secret = [a.ref, ...a.tests.filter((t) => t.hidden).map((t) => t.main ?? '')].join('\n')
  for (const raw of secret.split('\n')) {
    const line = raw.trim()
    // plain lines only, so the minifier's string escaping cannot hide a match
    if (line.length >= 24 && !/["'`\\]/.test(line) && !publicText.includes(line)) markers.add(line)
  }
}
if (markers.size < 50) throw new Error(`Only ${markers.size} answer markers found; the check would prove nothing.`)

const dir = mkdtempSync(join(tmpdir(), 'cforge-api-bundle-'))
process.env.VITE_API_BASE_URL ??= 'https://api.example'
try {
  await build({ logLevel: 'error', build: { outDir: dir, emptyOutDir: true } })
  const files = readdirSync(join(dir, 'assets')).filter((f) => f.endsWith('.js'))
  const leaks: string[] = []
  for (const f of files) {
    const js = readFileSync(join(dir, 'assets', f), 'utf8')
    const hit = [...markers].filter((m) => js.includes(m))
    if (hit.length) leaks.push(`${f}: ${hit.length} answer lines, e.g. "${hit[0]}"`)
    // no AI, speech or runner key may ship either (names of the patterns only, never the match)
    for (const k of keyPatternsIn(js)) leaks.push(`${f}: ${k}`)
  }
  if (leaks.length) {
    console.error(`Answers or keys found in the app bundle:\n  ${leaks.join('\n  ')}`)
    process.exitCode = 1
  } else console.log(`App bundle: ${files.length} JS files, none contains any of ${markers.size} answer lines or an API key pattern.`)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
