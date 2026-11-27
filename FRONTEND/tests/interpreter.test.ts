import { describe, expect, it } from 'vitest'
import { runC } from '../src/engine/c/interpreter'

const H = '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n'

describe('C interpreter — execution and memory snapshots', () => {
  it('runs swap through pointers and records frames, params and arrows', () => {
    const r = runC(`${H}void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
int main(void) { int x = 3, y = 7; swap(&x, &y); printf("%d %d\\n", x, y); return 0; }`)
    expect(r.ok).toBe(true)
    expect(r.output).toBe('7 3\n')
    const inSwap = r.snapshots.find((s) => s.frames.length === 2)!
    const a = inSwap.frames[1].vars.find((v) => v.name === 'a')!
    expect(a.isParam).toBe(true)
    expect(a.kind).toBe('ptr')
    expect(a.ptrLabel).toBe('x')
    expect(r.snapshots.some((s) => s.narration.some((n) => /through a pointer/.test(n)))).toBe(true)
  })

  it('recursion, structs, strings, const and function pointers', () => {
    expect(runC(`${H}int fact(int n) { if (n <= 1) return 1; return n * fact(n - 1); }\nint main(void) { printf("%d\\n", fact(5)); return 0; }`).output).toBe('120\n')
    const st = runC(`${H}typedef struct { char name[10]; int hp; } Hero;
void heal(Hero *h, int amt) { h->hp += amt; }
void healCopy(Hero h) { h.hp += 100; }
int apply(int (*op)(int,int), int a, int b) { return op(a, b); }
int add(int a, int b) { return a + b; }
int main(void) { Hero h = {"Ana", 50}; heal(&h, 20); healCopy(h); printf("%s %d %d\\n", h.name, h.hp, apply(add, 2, 3)); char s[] = "hey"; s[0] = 'H'; printf("%s %lu\\n", s, sizeof(s)); return 0; }`)
    expect(st.output).toBe('Ana 70 5\nHey 4\n')
  })

  it.each([
    ['int passed to int *', `${H}int update(int *p) { int previous = *p; *p = 90; return previous; }\nint main(void) { int score = 75; int old = update(score); printf("%d %d\\n", old, score); return 0; }`, 'E_ARG_NOT_ADDRESS'],
    ['missing prototype', `${H}int main(void) { printf("%d\\n", twice(2)); return 0; }\nint twice(int x) { return 2 * x; }`, 'E_NO_PROTOTYPE'],
    ['out-of-scope variable', `${H}void show(void) { printf("%d\\n", total); }\nint main(void) { int total = 5; show(); return 0; }`, 'E_SCOPE'],
    ['write through const', `void f(const int *p) { *p = 3; }\nint main(void) { int x = 1; f(&x); return 0; }`, 'E_CONST_ASSIGN'],
    ['pointer assigned an int', `void set(int *p) { p = 10; }\nint main(void) { int x = 1; set(&x); return 0; }`, 'E_INT_TO_PTR'],
  ])('compile diagnostic: %s', (_n, src, code) => {
    const r = runC(src)
    expect(r.compileErrors[0]?.code).toBe(code)
  })

  it.each([
    ['missing base case', `int f(int n) { return f(n - 1); }\nint main(void) { return f(3); }`, 'E_STACK_OVERFLOW'],
    ['use after free', `${H}int main(void) { int *a = malloc(4 * sizeof(int)); a[0] = 1; free(a); printf("%d\\n", a[0]); return 0; }`, 'E_USE_AFTER_FREE'],
    ['dangling pointer', `${H}int *make(void) { int x = 5; return &x; }\nint main(void) { int *p = make(); printf("%d\\n", *p); return 0; }`, 'E_DANGLING'],
    ['uninitialized pointer', `int main(void) { int *p; *p = 4; return 0; }`, 'E_UNINIT_PTR'],
    ['out of bounds', `${H}int main(void) { int a[3] = {1,2,3}; for (int i = 0; i <= 3; i++) printf("%d ", a[i]); return 0; }`, 'E_OUT_OF_BOUNDS'],
    ['NULL dereference', `int main(void) { int *p = 0; return *p; }`, 'E_NULL_DEREF'],
    ['infinite loop', `int main(void) { int i = 0; while (i < 3) { } return 0; }`, 'E_STEP_LIMIT'],
  ])('runtime fault: %s', (_n, src, code) => {
    expect(runC(src, { maxSteps: 20000 }).runtimeError?.code).toBe(code)
  })

  it('warns about an ignored return value and a leak', () => {
    const r = runC(`${H}int f(void) { return 3; }\nint main(void) { int *p = malloc(8); f(); return 0; }`)
    expect(r.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['W_UNUSED_RETURN', 'W_LEAK']))
  })
})

describe('scanf and getchar read prepared standard input', () => {
  it('reads ints, doubles, chars and strings', () => {
    const r = runC(`${H}int main(void) { int a, b; double d; char c; char name[16];
  int n = scanf("%d %d", &a, &b); scanf("%lf", &d); scanf(" %c", &c); scanf("%s", name);
  printf("%d %d %d %.2f %c %s\\n", n, a + b, a * b, d, c, name); return 0; }`, { stdin: '3 4\n2.5\nx Ana\n' })
    expect(r.runtimeError).toBeUndefined()
    expect(r.output).toBe('2 7 12 2.50 x Ana\n')
    expect(r.trace.filter((e) => e.k === 'input').map((e) => (e as { target: string }).target)).toEqual(['a', 'b', 'd', 'c', 'name'])
  })
  it('returns -1 (EOF) when the input is exhausted and supports a reading loop', () => {
    const r = runC(`${H}int main(void) { int x, sum = 0; while (scanf("%d", &x) == 1) sum += x; printf("%d\\n", sum); return 0; }`, { stdin: '1 2 3 4' })
    expect(r.output).toBe('10\n')
  })
  it('reports scanf without & as an address error (gets an address with &)', () => {
    const r = runC(`${H}int main(void) { int x; scanf("%d", x); return 0; }`, { stdin: '5' })
    expect(r.compileErrors[0]?.code).toBe('E_SCANF_NOT_ADDRESS')
  })
  it('getchar returns characters and then EOF', () => {
    const r = runC(`${H}int main(void) { int c, n = 0; while ((c = getchar()) != -1) n++; printf("%d\\n", n); return 0; }`, { stdin: 'abc' })
    expect(r.output).toBe('3\n')
  })
})

describe('structured trace events (for trace-divergence diagnosis)', () => {
  it('records calls, returns, writes through pointers and output without raw addresses', () => {
    const r = runC(`${H}int update(int *p) { int previous = *p; *p = 90; return previous; }
int main(void) { int score = 75; int old = update(&score); printf("%d %d\\n", old, score); return 0; }`, { record: false })
    const call = r.trace.find((e) => e.k === 'call' && e.fn === 'update')!
    expect(call).toMatchObject({ k: 'call', args: ['&score'] })
    expect(r.trace.find((e) => e.k === 'ret' && e.fn === 'update')).toMatchObject({ value: '75' })
    expect(r.trace.find((e) => e.k === 'write' && e.target === 'score' && e.via === 'pointer')).toMatchObject({ value: '90', owner: 'main' })
    expect(r.trace.find((e) => e.k === 'write' && e.target === 'old')).toMatchObject({ value: '75', via: 'init' })
    expect(r.trace.find((e) => e.k === 'out')).toMatchObject({ text: '75 90\n' })
    expect(JSON.stringify(r.trace)).not.toMatch(/0x[0-9a-f]{4}/)
  })
  it('records heap allocation and free', () => {
    const r = runC(`${H}int main(void) { int *a = malloc(3 * sizeof(int)); free(a); return 0; }`, { record: false })
    expect(r.trace.filter((e) => e.k === 'heap').map((e) => (e as { op: string }).op)).toEqual(['malloc', 'free'])
  })
})
