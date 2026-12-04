// Solution variants used to validate rubric criteria (content validator and tests). Not app code.
import { chunks, type Activity } from '../src/content/dsl'
import { analyse } from '../src/engine/grading/criteria'

/** An alternative correct solution: the reference with every parameter and local variable of the functions the student
 *  writes renamed (`x` → `x_v2`). Function names, globals, struct members, strings, characters and comments are kept. */
export function renameLocals(a: Activity): string {
  const an = analyse(a.ref)
  if (!an) return a.ref
  const funcs = new Set([...an.prog.funcs.keys()])
  const globals = new Set(an.prog.globals.map((g) => g.name))
  const out: string[] = []
  for (const c of chunks(a.ref)) {
    if (c.kind !== 'fn' || c.given) { out.push(c.text); continue }
    const f = an.prog.funcs.get(c.name!)
    const names = new Set<string>(f?.params.map((p) => p.name ?? '').filter(Boolean))
    const scan = (x: unknown): void => { if (x && typeof x === 'object') { const o = x as Record<string, unknown>; if (o.k === 'decl') (o.items as { name: string }[]).forEach((d) => names.add(d.name)); Object.values(o).forEach(scan) } }
    scan(f?.body)
    for (const n of [...names]) if (funcs.has(n) || globals.has(n)) names.delete(n)
    out.push(c.text.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\n]*|(->|\.)?\s*\b([A-Za-z_]\w*)\b/g, (m, member: string | undefined, id: string | undefined) =>
      id && !member && names.has(id) ? m.replace(id, `${id}_v2`) : m))
  }
  return out.join('\n')
}
