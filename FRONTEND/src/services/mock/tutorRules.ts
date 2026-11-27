// "AI tutor (simulated, rule-based)". Hints and answers are built by rules from the activity, the last
// evaluation and the current visualizer step. They never include corrected code or expected output.
import type { EvaluationDTO, HintDTO, TutorAskRequest } from '../api/types'

type Server = typeof import('../../content/server')
type Act = Server['ACT'][string]

export function hintFor(s: Server, a: Act, level: 1 | 2 | 3, ev?: EvaluationDTO, line?: number): HintDTO {
  const o = s.OBJ[a.so]
  const base = a.hints ?? o.hints
  const d = ev?.diagnosis
  const skill = d?.subSkill ? s.SUBSKILL[d.subSkill] : undefined
  const failed = ev?.tests.find((t) => !t.passed && !t.hidden)
  const errLine = d?.evidence.line ?? ev?.diagnostics.find((x) => x.location === 'student' && x.severity !== 'warning')?.line ?? line
  if (level === 1) {
    const where = errLine ? `Look closely at line ${errLine}. ` : failed ? `Look at what your code does for “${failed.name}”. ` : ''
    return { level, title: 'Level 1 · Where to look', text: `${where}${base[0]}${skill ? ` This relates to the sub-skill “${skill.label}”.` : ''}` }
  }
  if (level === 2) {
    let text = skill ? skill.explanation : base[1]
    const diag = ev?.diagnostics.find((x) => x.severity !== 'warning') ?? ev?.diagnostics[0]
    if (diag) text += ` The ${diag.severity === 'runtime' ? 'program stopped with' : diag.severity === 'warning' ? 'simulator warned' : 'compiler reported'}: “${diag.message.split(' — ')[0]}”.`
    else if (failed?.firstMismatch) text += ` For “${failed.name}”, your output first differs from the expected output at line ${failed.firstMismatch.line}.`
    else if (ev?.trace) {
      const wrong = ev.trace.lines.find((l) => l.status !== 'correct')
      if (wrong) text += ` Your prediction first goes wrong at line ${wrong.index + 1}.`
    }
    return { level, title: 'Level 2 · Possible cause and its effect', text }
  }
  const q = skill?.guidingQuestion ?? (d?.errorPattern ? s.PATTERN[d.errorPattern]?.question : undefined) ?? base[2]
  return { level, title: 'Level 3 · Guiding question', text: `${q} (The tutor will not write the corrected code for you.)` }
}

export function answerFor(s: Server, a: Act, req: TutorAskRequest, ev?: EvaluationDTO): string {
  const st = req.step
  switch (req.question) {
    case 'now':
      if (!st) return 'Run your code first, then step through it — I will explain each step.'
      return `We are on line ${st.line} inside ${st.fn}(). ${st.narration.join(' ') || 'This line has no visible effect on memory.'} There ${st.frames === 1 ? 'is 1 frame' : `are ${st.frames} frames`} on the stack${st.liveHeapBlocks ? ` and ${st.liveHeapBlocks} live heap block(s)` : ''}.`
    case 'why': {
      if (!st) return 'Run your code first.'
      const changes = st.narration.filter((n) => /changed|Wrote|receive|returns|reserved|Released/.test(n))
      if (!changes.length) return 'Nothing in memory changed on this step. Step forward to the next assignment.'
      return changes
        .map((c) =>
          /through a pointer/.test(c)
            ? `${c}. This happened because the code wrote to *pointer — the arrow leads to a box owned by another function, so the original changes.`
            : /receive copies/.test(c)
              ? `${c}. In C each parameter is a new box holding a copy of the argument.`
              : /returns/.test(c)
                ? `${c}. A return value only survives if the caller stores or uses it.`
                : `${c}.`,
        )
        .join(' ')
    }
    case 'revisit': {
      const d = ev?.diagnosis
      if (!ev) return 'Submit once and I can point you to the underlying skill.'
      if (!d || d.status === 'none') return 'Your last submission passed — no skill needs revisiting right now.'
      if (d.status === 'unidentified' || !d.subSkill) return 'CForge could not identify one specific sub-skill from your last submission. Step through the visualizer to find the first step where a value is not what you expect.'
      const sk = s.SUBSKILL[d.subSkill]
      return `Your last submission points to the sub-skill “${sk.label}” (SO ${sk.objective}: ${s.OBJ[sk.objective].title}).${sk.objective !== a.so ? ' That is an earlier skill this activity builds on.' : ''} ${sk.guidingQuestion}`
    }
    case 'connect': {
      const o = s.OBJ[a.so]
      return o.prereqs.length ? `SO ${a.so} builds on ${o.prereqs.map((p) => `SO ${p} (${s.OBJ[p].title})`).join(', ')}. ${o.next}` : `This is a starting skill. ${o.next}`
    }
  }
}
