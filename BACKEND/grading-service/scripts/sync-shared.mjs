// Keeps the grading service's copy of the shared modules identical to the frontend's (SRS FR-EXE-10: the same interpreter
// runs in the browser and in the grading service). The frontend is the source of truth.
//   node scripts/sync-shared.mjs          copy FRONTEND/src → grading-service/src
//   node scripts/sync-shared.mjs --check  exit 1 if any shared file differs (line endings ignored)
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const target = join(here, '..', 'src')
const source = join(here, '..', '..', '..', 'FRONTEND', 'src')
/** Whole folders are mirrored (files removed from the frontend are removed here); single files are copied. */
const DIRS = ['engine', 'adaptive', 'content']
const FILES = ['services/api/types.ts', 'services/assistance.ts', 'services/submissions.ts', 'services/errors.ts']

const norm = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n')
const walk = (dir, out = []) => {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx|json)$/.test(n) && !/\.test\.ts$/.test(n)) out.push(p)
  }
  return out
}
const pairs = []
for (const d of DIRS) for (const f of walk(join(source, d))) pairs.push([f, join(target, relative(source, f))])
for (const f of FILES) pairs.push([join(source, f), join(target, f)])
const wanted = new Set(pairs.map(([, t]) => t))
const extra = DIRS.flatMap((d) => (existsSync(join(target, d)) ? walk(join(target, d)) : [])).filter((t) => !wanted.has(t))

const check = process.argv.includes('--check')
const differing = pairs.filter(([s, t]) => !existsSync(t) || norm(s) !== norm(t)).map(([, t]) => relative(target, t))
if (check) {
  const problems = [...differing.map((f) => `differs or missing: ${f}`), ...extra.map((f) => `not in the frontend: ${relative(target, f)}`)]
  if (problems.length) { console.error(`Shared modules are out of sync (run node scripts/sync-shared.mjs):\n  ${problems.join('\n  ')}`); process.exit(1) }
  console.log(`Shared modules in sync: ${pairs.length} files.`)
} else {
  for (const [s, t] of pairs) { mkdirSync(dirname(t), { recursive: true }); writeFileSync(t, norm(s)) }
  for (const f of extra) rmSync(f)
  console.log(`Copied ${pairs.length} shared files${extra.length ? `, removed ${extra.length} obsolete` : ''}.`)
}
