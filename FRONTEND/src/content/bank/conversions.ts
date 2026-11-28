// Content changes made on top of the prototype bank (functions.ts / pointers.ts / params.ts stay as written):
//  1. build activities  — Easy activities whose answer is one declaration/line, re-kinded to `build`.
//  2. memory activities — Easy trace activities re-kinded to `memory`; the answers are COMPUTED by running
//                         an instrumented copy of the program, so they always match the code.
//  3. stdin tests       — value-based whole-program activities now read their values with scanf and get
//                         several tests. Pointer-repair programs keep one output test (a given scanf(&x)
//                         would reveal the & the task asks for), as do programs whose output is fixed by
//                         their structure (call order).
// Total stays 345 activities (15 per objective).
import { must, not, type Activity, type Check, type Test } from '../dsl'
import { runC } from '../../engine/c/interpreter'

type StdinConv = { replace: [string, string][]; stdin: string[]; task?: string; checkRe?: Record<number, string> }

const STDIN: Record<string, StdinConv> = {
  '1.1-E2': { stdin: ['7', '-3', '12'], replace: [['printf("%d\\n", square(7));', 'int n;\n    scanf("%d", &n);\n    printf("%d\\n", square(n));']] },
  '1.1-M1': { stdin: ['1 4', '2 3 10', '0'], replace: [['printf("%d\\n", fee(1));\n    printf("%d\\n", fee(4));', 'int h;\n    while (scanf("%d", &h) == 1) printf("%d\\n", fee(h));']] },
  '1.1-M2': { stdin: ['18 24\n-3 -9', '5 5', '-1 1\n100 -100'], replace: [['printf("%d %d\\n", max2(18, 24), min2(18, 24));\n    printf("%d %d\\n", max2(-3, -9), min2(-3, -9));', 'int a, b;\n    while (scanf("%d %d", &a, &b) == 2) printf("%d %d\\n", max2(a, b), min2(a, b));']] },
  '1.1-M3': {
    stdin: ['6 3', '10 10', '7 0'],
    task: 'Fix the call in main (not the function) so it matches the prototype and prints the area of the rectangle read from the input (for 6 3 it prints 18).',
    checkRe: { 0: 'area\\s*\\(\\s*\\w+\\s*,\\s*\\w+\\s*\\)' },
    replace: [['printf("%d\\n", area(6, 3));', 'int w, h;\n    scanf("%d %d", &w, &h);\n    printf("%d\\n", area(w, h));'], ['printf("%d\\n", area(6));', 'int w, h;\n    scanf("%d %d", &w, &h);\n    printf("%d\\n", area(w));']],
  },
  '1.1-M4': { stdin: ['10 7 0', '-4 13', '1'], replace: [['printf("%d %d %d\\n", isEven(10), isEven(7), isEven(0));', 'int n;\n    while (scanf("%d", &n) == 1) printf("%d\\n", isEven(n));']] },
  '1.1-M5': { stdin: ['3 4', '-2 0 10', '5'], task: 'Fix the definition (and prototype if needed) so it compiles and prints the cube of each number in the input (for 3 4 it prints 27 and 64).', replace: [['printf("%d\\n", cube(3));\n    printf("%d\\n", cube(4));', 'int x;\n    while (scanf("%d", &x) == 1) printf("%d\\n", cube(x));']] },
  '1.1-H1': { stdin: ['0 37.5', '100 -10.5', '-273.15'], replace: [['printTemp(0.0);\n    printTemp(37.5);', 'double c;\n    while (scanf("%lf", &c) == 1) printTemp(c);']] },
  '1.1-H2': { stdin: ['0 0\n3 0\n3 1\n7 1', '1 1\n10 0', '-2 1\n5 1'], replace: [['printf("%d %d %d %d\\n", fine(0, 0), fine(3, 0), fine(3, 1), fine(7, 1));', 'int d, m;\n    while (scanf("%d %d", &d, &m) == 2) printf("%d\\n", fine(d, m));']] },
  '1.1-H3': { stdin: ['120 2\n150 4', '100 5\n499 1', '1 1000'], replace: [['printf("%d\\n", total(120, 2));\n    printf("%d\\n", total(150, 4));', 'int p, q;\n    while (scanf("%d %d", &p, &q) == 2) printf("%d\\n", total(p, q));']] },
  '1.1-H4': { stdin: ['Ana 95\nBen 71\nCy 42', 'Dee 80\nEli 89', 'Fay 70\nGus 69\nHal 90'], replace: [['banner("Ana", 95);\n    banner("Ben", 71);\n    banner("Cy", 42);', 'char name[20];\n    int score;\n    while (scanf("%s %d", name, &score) == 2) banner(name, score);']] },
  '1.1-H5': { stdin: ['55 60\n82 60', '60 60\n61 60', '0 30'], replace: [['report(55, 60);\n    report(82, 60);', 'int s, l;\n    while (scanf("%d %d", &s, &l) == 2) report(s, l);']] },
  '1.4-E3': { stdin: ['27', '-3', '100'], task: 'In main, store the value returned by readSensor (it reads one reading from the input) in a variable named reading so the printf works.', replace: [['int readSensor(void) {\n    return 27;\n}', 'int readSensor(void) {\n    int v;\n    scanf("%d", &v);\n    return v;\n}']] },
  '1.4-M3': { stdin: ['1000', '50', '75'], task: 'applyFee returns the new balance. Fix main (not the function) so balance is updated (for a starting balance of 1000 the output becomes 950).', replace: [['int balance = 1000;', 'int balance;\n    scanf("%d", &balance);']] },
  '1.5-E3': { stdin: ['15', '0', '-5'], replace: [['int bonus = 15;', 'int bonus;\n    scanf("%d", &bonus);']] },
  '2.1-E5': { stdin: ['6', '-4', '0'], task: 'In main, call square(x) and store the result in y, then keep the printf. x must keep the value that was read.', replace: [['int x = 6;', 'int x;\n    scanf("%d", &x);']] },
  '2.1-M1': { stdin: ['1', '9', '-1'], replace: [['int level = 1;', 'int level;\n    scanf("%d", &level);']] },
  '2.6-E3': {
    stdin: ['5 2', '10 -3', '0 0'],
    task: 'In main, call calc twice with the two numbers that were read: once with add, once with sub (for 5 2 the output is 7 then 3).',
    replace: [['printf("%d\\n", calc(add, 5, 2));\n    printf("%d\\n", calc(sub, 5, 2));', 'int a, b;\n    scanf("%d %d", &a, &b);\n    printf("%d\\n", calc(add, a, b));\n    printf("%d\\n", calc(sub, a, b));'], ['// print calc(..., 5, 2) using add, then using sub', 'int a, b;\n    scanf("%d %d", &a, &b);\n    // print calc(..., a, b) using add, then using sub']],
  },
}

type BuildConv = { prompt: string; answer: string[]; distractors: string[]; task?: string }
const BUILD: Record<string, BuildConv> = {
  '1.1-E3': { prompt: 'Build the prototype of greet: it takes a char named section and returns nothing.', answer: ['void', 'greet', '(', 'char section', ')', ';'], distractors: ['int', '{', 'char'] },
  '1.1-E5': { prompt: 'Build the prototype of average: it takes two doubles a and b and returns a double.', answer: ['double', 'average', '(', 'double a', ',', 'double b', ')', ';'], distractors: ['int', 'void', '{'] },
  '3.1-E5': { prompt: 'Build the declaration that makes ptr point to level.', answer: ['int', '*', 'ptr', '=', '&', 'level', ';'], distractors: ['*', 'level', ','] },
  '3.3-E2': { prompt: 'Build the line makeArray must run: return a heap block big enough for n ints.', answer: ['return', 'malloc', '(', 'n', '*', 'sizeof(int)', ')', ';'], distractors: ['free', 'sizeof(n)', 'n)'] },
  '2.6-E2': { prompt: 'Build the header of apply: it receives a function f (int → int) and an int v, and returns an int.', answer: ['int', 'apply', '(', 'int (*f)(int)', ',', 'int v', ')'], distractors: ['int f(int)', 'int *f', ';'] },
}

const MEMORY: Record<string, { cells: { name: string; owner: string }[]; prompt?: string }> = {
  '1.5-E1': { cells: [{ name: 'count', owner: 'main' }] },
  '2.1-E1': { cells: [{ name: 'score', owner: 'main' }] },
  '3.1-E1': { cells: [{ name: 'score', owner: 'main' }, { name: '*p', owner: 'main' }] },
  '3.4-E1': { cells: [{ name: 'x', owner: 'main' }, { name: '*p', owner: 'main' }, { name: '**pp', owner: 'main' }] },
  '2.5-E1': { cells: [{ name: 'a.x', owner: 'main' }, { name: 'a.y', owner: 'main' }] },
  '3.2-E1': { cells: [{ name: 'a[1]', owner: 'main' }, { name: '*p', owner: 'main' }, { name: 'p[2]', owner: 'main' }] },
}

/** Concept checks for whole-program activities that keep one output test, so none is graded on output alone. */
const CHECKS: Record<string, Check[]> = {
  '1.3-M3': [must('boil\\s*\\(\\s*\\)\\s*;\\s*add\\s*\\(\\s*\\)\\s*;\\s*serve\\s*\\(\\s*\\)\\s*;', 'main calls boil, then add, then serve.', 'M_CALL_ORDER')],
  '1.3-M5': [must('countLogin\\s*\\(\\s*\\)\\s*;[\\s\\S]*countLogin\\s*\\(\\s*\\)\\s*;', 'main calls countLogin() twice, with parentheses.', 'M_REUSE_HELPER')],
  '3.1-M3': [must('int\\s*\\*\\s*p\\s*=\\s*&\\s*temp', 'p is initialized with &temp before it is used.', 'M_UNINIT_PTR')],
  '3.5-E4': [must('int\\s*\\*\\s*p\\s*=\\s*&\\s*count', 'p points at count (initialized with &count) before *p is used.', 'M_UNINIT_PTR')],
  '3.5-M2': [must('char\\s+word\\s*\\[\\s*(?:[6-9]|\\d{2,})\\s*\\]', 'word has room for the 5 letters plus the \\0 terminator.', 'M_BOUNDS')],
  '2.2-M3': [must('warmUp\\s*\\(\\s*&\\s*room', 'The call passes the address &room.', 'M_ADDR_MISSING')],
  '2.6-M3': [not('apply\\s*\\(\\s*square\\s*\\(', 'Pass square itself — apply(square, …) — not the result of square(…).', 'M_FNPTR'), must('apply\\s*\\(\\s*square\\s*,\\s*3\\s*\\)', 'The first call is apply(square, 3).', 'M_FNPTR')],
  '2.8-E1': [must('triple\\s*\\(\\s*&\\s*n\\s*\\)', 'triple receives the address &n.', 'M_ADDR_MISSING')],
  '2.8-E2': [must('square\\s*\\(\\s*n\\s*\\)', 'square receives the value n, not its address.', 'M_ADDR_EXTRA')],
  '2.8-E5': [must('split\\s*\\(\\s*47\\s*,\\s*&\\s*t\\s*,\\s*&\\s*o\\s*\\)', 'split receives the number and both addresses (&t, &o).', 'M_ARG_COUNT')],
  '2.8-M2': [{ ...must('addPoints\\s*\\(\\s*&\\s*k\\s*,', 'addPoints receives the struct’s address &k.'), skills: ['2.2.pass-address'] }],
  '2.8-H1': [
    { ...must('best\\s*=\\s*record\\s*\\(\\s*best\\s*,\\s*80\\s*,\\s*&\\s*count\\s*\\)', 'The first call stores the returned best and passes &count.'), skills: ['1.4.store-return', '2.2.pass-address'] },
    must('best\\s*=\\s*record\\s*\\(\\s*best\\s*,\\s*70', 'The third call also stores the returned best.', 'M_RET_IGNORED'),
  ],
  '2.8-H3': [must('count\\s*\\(\\s*a\\s*,\\s*4\\s*,\\s*isBig\\s*\\)', 'Pass the predicate itself: count(a, 4, isBig).', 'M_STRATEGY')],
}

/** Explicit sub-skill tags where the rule-based tagger cannot see the skill (they override inference). */
const TAGS: Record<string, { skills: string[]; testSkills?: string[][] }> = {
  // keeping an index inside 0..n-1 without a loop
  '3.7-E1': { skills: ['3.2.bounds'] },
  // a mixed problem (Scenario E): min/max come back through pointers, the average through return.
  // Test 3 prints only the pointer outputs, so the sub-skill every failed test shares can be singled out.
  '2.7-M1': {
    skills: ['2.2.write-through-param', '2.2.pointer-and-return', '2.4.pass-size'],
    testSkills: [['2.2.write-through-param', '2.2.pointer-and-return'], ['2.2.pointer-and-return', '2.2.write-through-param'], ['2.2.write-through-param']],
  },
}

/** Value of each cell expression just before main returns, by running an instrumented copy. */
export function memoryAnswers(program: string, cells: string[]): string[] {
  const idx = program.lastIndexOf('return 0;')
  if (idx < 0) throw new Error('memory program needs `return 0;` in main')
  const probe = program.slice(0, idx) + cells.map((c) => `printf("%d\\n", ${c});\n    `).join('') + program.slice(idx)
  const r = runC(probe, { record: false })
  if (r.compileErrors.length || r.runtimeError) throw new Error(`memory probe failed: ${r.compileErrors[0]?.msg ?? r.runtimeError?.msg}`)
  const lines = r.output.replace(/\n$/, '').split('\n')
  return lines.slice(lines.length - cells.length)
}

const hiddenFor = (a: Activity, i: number, n: number) => (a.diff === 'hard' ? i > 0 : a.diff === 'medium' ? i === n - 1 && n > 2 : false)

function replaceAll(src: string, pairs: [string, string][]) {
  let out = src
  for (const [from, to] of pairs) out = out.split(from).join(to)
  return out
}

export function applyConversions(list: Activity[]): Activity[] {
  for (const a of list) {
    const tag = TAGS[a.id]
    if (tag) a.explicit = { skills: tag.skills, testSkills: tag.testSkills ?? a.explicit?.testSkills }
    const extra = CHECKS[a.id]
    if (extra) a.checks = [...a.checks, ...extra.map((c, i) => ({ ...c, id: `${a.id}-C${a.checks.length + i + 1}` }))]
    const s = STDIN[a.id]
    if (s) {
      const ref = replaceAll(a.ref, s.replace)
      const starter = replaceAll(a.starter, s.replace)
      if (ref === a.ref) throw new Error(`stdin conversion for ${a.id} did not change the reference`)
      a.ref = ref
      a.starter = starter
      if (s.task) a.task = s.task
      if (s.checkRe) a.checks = a.checks.map((c, i) => (s.checkRe![i] ? { ...c, re: s.checkRe![i] } : c))
      a.tests = s.stdin.map((inp, i): Test => ({ id: `${a.id}-T${i + 1}`, name: `Test ${i + 1}`, stdin: inp, hidden: hiddenFor(a, i, s.stdin.length), isSample: i === 0, skills: [] }))
      a.requirements = [...a.requirements.filter((r) => !/exactly/.test(r)), 'The program reads its values from standard input; it must work for every input, not only the sample.']
    }
    const b = BUILD[a.id]
    if (b) {
      a.kind = 'build'
      a.build = { prompt: b.prompt, answer: b.answer, distractors: b.distractors }
      a.requirements = ['Arrange the pieces in order; some pieces are not needed.', 'No code is run — the construction itself is checked.']
      a.tests = [{ id: `${a.id}-P`, name: 'Your construction', hidden: true, isSample: false, skills: [] }]
      a.checks = []
    }
    const m = MEMORY[a.id]
    if (m) {
      const answers = memoryAnswers(a.ref, m.cells.map((c) => c.name))
      a.kind = 'memory'
      a.memory = { prompt: m.prompt ?? 'Without running the program, type the value each box holds just before main returns.', cells: m.cells.map((c, i) => ({ ...c, answer: answers[i] })) }
      a.task = 'Predict the final values in memory.'
      a.requirements = ['Read the program without running it.', 'Type the value of each box just before main returns.', 'The visualizer opens after you check, so you can confirm your prediction.']
      a.tests = [{ id: `${a.id}-P`, name: 'Your memory boxes', hidden: true, isSample: false, skills: [] }]
    }
  }
  return list
}
