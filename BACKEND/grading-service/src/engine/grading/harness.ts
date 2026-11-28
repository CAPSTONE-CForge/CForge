// Builds the program that is actually executed: the student's code, plus (function mode) the test's main().
// Shared by grading (mock or server) and by "Run & Visualize" in the browser. DOM-free.
import type { GradingMode } from '../../services/api/types'

export function assembleProgram(mode: GradingMode, studentCode: string, main?: string): string {
  if (mode === 'program' || !main) return studentCode
  const body = main
    .split('\n')
    .map((l) => '    ' + l.trim())
    .join('\n')
  return `${studentCode}\n\nint main(void) {\n${body}\n    return 0;\n}\n`
}

/** Number of lines that belong to the student; anything after them is harness code. */
export const studentLineCount = (code: string) => code.split('\n').length

export function normalizeOutput(s: string) {
  return s
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '')
}

/** First differing line between two outputs (1-based), or null when equal. */
export function firstMismatch(expected: string, actual: string): { line: number; expected: string; actual: string } | null {
  const e = normalizeOutput(expected).split('\n')
  const a = normalizeOutput(actual).split('\n')
  const n = Math.max(e.length, a.length)
  for (let i = 0; i < n; i++) {
    if ((e[i] ?? '') !== (a[i] ?? '')) return { line: i + 1, expected: e[i] ?? '(no more lines)', actual: a[i] ?? '(no more lines)' }
  }
  return null
}

export function stripComments(src: string) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
}
