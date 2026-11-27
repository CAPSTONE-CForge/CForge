// Grades one diagnostic or quick-check item. Repair and mini-task items really run the student's code.
// Feedback explains the idea behind the item; it never states the answer. DOM-free.
import type { ItemResponse } from '../../services/api/types'
import type { Item } from '../../content/items'
import { PATTERN } from '../../content/misconceptions'
import { SUBSKILL } from '../../content/subskills'
import { runC } from '../c/interpreter'
import { assembleProgram, normalizeOutput } from './harness'

export type ItemGrade = { correct: boolean; skipped: boolean; feedback: string; output?: string; response: string }

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

export function gradeItem(item: Item, res: ItemResponse): ItemGrade {
  if (res.kind === 'skip') return { correct: false, skipped: true, feedback: 'Noted as not learned yet. That is useful information, not a failure.', response: '(not learned yet)' }
  let correct = false
  let response = ''
  let output: string | undefined
  switch (item.type) {
    case 'build':
      if (res.kind !== 'build') break
      response = res.tokens.join(' ')
      correct = norm(response) === norm(item.answer.join(' '))
      break
    case 'order': {
      if (res.kind !== 'order') break
      const got = res.order.map(String)
      response = res.order.map((i) => item.steps[i]).join(' → ')
      correct = item.answers ? item.answers.some((a) => a.join(',') === got.join(',')) : got.join(',') === item.steps.map((_, i) => String(i)).join(',')
      break
    }
    case 'memory':
      if (res.kind !== 'memory') break
      response = item.cells.map((c) => `${c.name}=${res.cells[c.name] ?? ''}`).join(', ')
      correct = item.cells.every((c) => (res.cells[c.name] ?? '').trim() === c.answer)
      break
    case 'arrow':
      if (res.kind !== 'arrow') break
      response = res.target
      correct = res.target === item.answer
      break
    case 'repair': {
      if (res.kind !== 'repair') break
      response = res.line
      const lines = (item.code ?? '').split('\n')
      const src = lines.map((l, i) => (i === item.line - 1 ? res.line : l)).join('\n')
      const r = runC(src.includes('#include') ? src : '#include <stdio.h>\n' + src, { record: false })
      output = r.compileErrors[0] ? `Compile error: ${r.compileErrors[0].msg}` : r.runtimeError ? `${r.output}\nRuntime error: ${r.runtimeError.msg}` : r.output
      correct = !r.compileErrors.length && !r.runtimeError && r.output.trim() === item.expected.trim()
      break
    }
    case 'params':
      if (res.kind !== 'params') break
      response = item.slots.map((s) => `${s.name} ← ${res.assignments[s.name] ?? '?'}`).join(', ')
      correct = item.slots.every((s) => norm(res.assignments[s.name] ?? '') === norm(s.answer))
      break
    case 'minitask': {
      if (res.kind !== 'minitask') break
      response = res.code
      correct = true
      for (const main of item.tests) {
        const exp = runC(assembleProgram('function', '#include <stdio.h>\n#include <stdlib.h>\n' + item.ref, main), { record: false }).output
        const r = runC(assembleProgram('function', '#include <stdio.h>\n#include <stdlib.h>\n' + res.code, main), { record: false })
        if (r.compileErrors.length || r.runtimeError || normalizeOutput(r.output) !== normalizeOutput(exp)) {
          correct = false
          output = r.compileErrors[0] ? `Compile error: ${r.compileErrors[0].msg}` : r.runtimeError ? `Runtime error: ${r.runtimeError.msg}` : `Your function printed: ${r.output || '(nothing)'}`
          break
        }
      }
      if (correct) output = 'All checks passed.'
      break
    }
  }
  const pattern = item.mis ? PATTERN[item.mis] : undefined
  const skill = SUBSKILL[item.subSkills[0]]
  const feedback = correct
    ? 'Correct. This is one piece of evidence; your practical work will confirm it.'
    : pattern?.explain ?? skill?.explanation ?? 'CForge will start this skill with more guidance.'
  return { correct, skipped: false, feedback, output, response }
}
