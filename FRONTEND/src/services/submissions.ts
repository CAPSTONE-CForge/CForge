// "Repeated identical submissions are counted once" (proposal, Evaluation B). DOM-free, so the backend can use it as is.
// Two submissions are identical when they match after normalizing line endings and trailing spaces;
// any other change (a renamed variable, a comment, a reordered line) makes a new submission.
import type { EvaluationDTO, Submission } from './api/types'

const norm = (text: string) => text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '')

/** FNV-1a (32-bit), hex: a short fingerprint, not a security hash. */
function fnv1a(text: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}

export function submissionHash(s: Submission): string {
  const text =
    s.kind === 'code' ? norm(s.code)
      : s.kind === 'trace' ? norm(s.lines.join('\n'))
        : s.kind === 'build' ? s.tokens.join('\u0000')
          : JSON.stringify(Object.entries(s.cells).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
  return `${s.kind}:${text.length}:${fnv1a(text)}`
}

/** Predict activities: predictions marked correct and the prompts asked (trace: the expected output lines, i.e. the
 *  predicted lines that are not extra plus the missing ones; memory: the boxes to fill in). Undefined for other kinds. */
export function predictionCounts(e: Pick<EvaluationDTO, 'trace' | 'cells'>): { correct: number; prompts: number } | undefined {
  if (e.trace) return { correct: e.trace.lines.filter((l) => l.status === 'correct').length, prompts: e.trace.lines.filter((l) => l.status !== 'extra').length + e.trace.missingLines }
  if (e.cells) return { correct: e.cells.filter((c) => c.correct).length, prompts: e.cells.length }
  return undefined
}
