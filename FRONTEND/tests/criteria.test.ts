// Structural rubric rules (engine/grading/criteria.ts): each rule is decided on the parsed program, so alternative
// correct implementations (other names, other equivalent constructs) satisfy it and look-alike bypasses do not.
import { describe, expect, it } from 'vitest'
import { analyse, decide, describe as say, type Rule } from '../src/engine/grading/criteria'

const H = '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n'
const ok = (rule: Rule, src: string, ref?: string) => {
  const a = analyse(H + src, ref ? H + ref : undefined)
  if (!a) throw new Error('does not parse:\n' + src)
  return decide(rule, a)
}

type Case = { rule: Rule; yes: Record<string, string>; no: Record<string, string>; ref?: string }
const CASES: Case[] = [
  {
    rule: { r: 'prototype', fn: 'sq' },
    yes: {
      correct: 'int sq(int x);\nint main(void) { printf("%d", sq(2)); return 0; }\nint sq(int x) { return x * x; }',
      'other parameter name in the prototype': 'int sq(int n);\nint main(void) { return sq(2); }\nint sq(int x) { return x * x; }',
      'no parameter name': 'int sq(int);\nint main(void) { return sq(2); }\nint sq(int x) { return x * x; }',
    },
    no: {
      'definition moved above main (no prototype)': 'int sq(int x) { return x * x; }\nint main(void) { return sq(2); }',
      'prototype after the call': 'int main(void) { return sq(2); }\nint sq(int x);\nint sq(int x) { return x * x; }',
      'prototype type differs from the definition': 'double sq(int x);\nint main(void) { return 0; }\nint sq(int x) { return x * x; }',
    },
  },
  {
    rule: { r: 'signature', fn: 'f' },
    ref: 'int f(const int *a, int n) { return n; }',
    yes: { 'same types, other names': 'int f(const int *xs, int len) { return len; }', 'array notation is a pointer': 'int f(const int xs[], int len) { return len; }' },
    no: { 'const dropped': 'int f(int *a, int n) { return n; }', 'by value': 'int f(int a, int n) { return n; }' },
  },
  {
    rule: { r: 'calls', fn: 'perimeter', callee: 'add' },
    yes: {
      direct: 'int add(int a, int b) { return a + b; }\nint perimeter(int w, int h) { return add(add(w, h), add(w, h)); }',
      'through a helper of its own': 'int add(int a, int b) { return a + b; }\nint twice(int x) { return add(x, x); }\nint perimeter(int w, int h) { return twice(add(w, h)); }',
    },
    no: { 'passes the tests with + (requirement not met)': 'int add(int a, int b) { return a + b; }\nint perimeter(int w, int h) { return 2 * (w + h); }' },
  },
  {
    rule: { r: 'recursive', fn: 'fact' },
    yes: { direct: 'int fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }', 'mutual recursion through a helper': 'int fact(int n);\nint step(int n) { return n * fact(n - 1); }\nint fact(int n) { if (n <= 1) return 1; return step(n); }' },
    no: { 'loop instead (passes the tests)': 'int fact(int n) { int r = 1; for (int i = 2; i <= n; i++) r *= i; return r; }' },
  },
  {
    rule: { r: 'no-loop', fn: 'sum' },
    yes: { recursion: 'int sum(int n) { return n == 0 ? 0 : n + sum(n - 1); }' },
    no: { 'while loop': 'int sum(int n) { int s = 0; while (n) s += n--; return s; }', 'loop hidden in a helper': 'int h(int n) { int s = 0; for (; n; n--) s += n; return s; }\nint sum(int n) { return h(n); }' },
  },
  {
    rule: { r: 'all-paths-return', fn: 'sign' },
    yes: { 'if/else': 'int sign(int x) { if (x < 0) return -1; else if (x > 0) return 1; else return 0; }', 'final return': 'int sign(int x) { if (x < 0) return -1; if (x > 0) return 1; return 0; }' },
    no: { 'a path falls off the end': 'int sign(int x) { if (x < 0) return -1; if (x > 0) return 1; }' },
  },
  {
    rule: { r: 'no-output', fn: 'twice' },
    yes: { 'returns the value': 'int twice(int x) { return 2 * x; }' },
    no: { 'prints it': 'int twice(int x) { printf("%d", 2 * x); return 2 * x; }', 'a helper prints it': 'void show(int v) { printf("%d", v); }\nint twice(int x) { show(2 * x); return 2 * x; }' },
  },
  {
    rule: { r: 'uses-params', fn: 'area' },
    yes: { 'uses both': 'int area(int w, int h) { return w * h; }', 'other names': 'int area(int a, int b) { int r = a; r *= b; return r; }' },
    no: { 'hard-coded value (bypass)': 'int area(int w, int h) { return 18; }' },
  },
  {
    rule: { r: 'static-local', fn: 'next' },
    yes: { static: 'int next(void) { static int n = 0; return ++n; }' },
    no: { 'plain local resets every call': 'int next(void) { int n = 0; return ++n; }', 'global instead': 'int n = 0;\nint next(void) { return ++n; }' },
  },
  {
    rule: { r: 'no-globals', fn: 'next' },
    yes: { static: 'int next(void) { static int n = 0; return ++n; }' },
    no: { global: 'int n = 0;\nint next(void) { return ++n; }' },
  },
  {
    rule: { r: 'writes-through', fn: 'reset' },
    yes: { deref: 'void reset(int *p) { *p = 0; }', index: 'void reset(int *p) { p[0] = 0; }', 'helper does it': 'void zero(int *q) { *q = 0; }\nvoid reset(int *p) { zero(p); }' },
    no: { 'changes the local pointer only': 'void reset(int *p) { int x = 0; p = &x; }' },
  },
  {
    rule: { r: 'const-readonly', fn: 'total' },
    yes: { 'const pointer': 'int total(const int *a, int n) { int s = 0; for (int i = 0; i < n; i++) s += a[i]; return s; }' },
    no: { 'read-only pointer without const': 'int total(int *a, int n) { int s = 0; for (int i = 0; i < n; i++) s += a[i]; return s; }' },
  },
  {
    rule: { r: 'pointer-arith', fn: 'sum' },
    yes: { 'moving pointer': 'int sum(int *p, int n) { int s = 0; for (int *e = p + n; p < e; p++) s += *p; return s; }', 'offset': 'int sum(int *p, int n) { int s = 0; for (int i = 0; i < n; i++) s += *(p + i); return s; }' },
    no: { 'indexing only': 'int sum(int *p, int n) { int s = 0; for (int i = 0; i < n; i++) s += p[i]; return s; }' },
  },
  {
    rule: { r: 'null-guard', fn: 'get' },
    yes: { '== NULL': 'int get(int *p) { if (p == NULL) return -1; return *p; }', '!p': 'int get(int *p) { if (!p) return -1; return *p; }', 'p ? :': 'int get(int *p) { return p ? *p : -1; }' },
    no: { 'no check': 'int get(int *p) { return *p; }' },
  },
  {
    rule: { r: 'alloc-sizeof', fn: 'make' },
    yes: { 'sizeof type': 'int *make(int n) { return malloc(n * sizeof(int)); }', 'sizeof *p': 'int *make(int n) { int *p = malloc(n * sizeof *p); return p; }', calloc: 'int *make(int n) { return calloc(n, sizeof(int)); }' },
    no: { 'magic number': 'int *make(int n) { return malloc(n * 4); }', 'element count only': 'int *make(int n) { return malloc(n); }' },
  },
  {
    rule: { r: 'size-param', fn: 'fill' },
    yes: { 'bounds the loop': 'void fill(int *a, int n) { for (int i = 0; i < n; i++) a[i] = 1; }' },
    no: { 'fixed length': 'void fill(int *a, int n) { for (int i = 0; i < 5; i++) a[i] = 1; }' },
  },
  {
    rule: { r: 'no-sizeof-param', fn: 'count' },
    yes: { 'uses n': 'int count(int *a, int n) { return n; }' },
    no: { 'sizeof on the pointer': 'int count(int *a, int n) { return sizeof(a) / sizeof(a[0]); }' },
  },
  {
    rule: { r: 'struct-pointer', fn: 'bump' },
    yes: { arrow: 'struct P { int x; };\nvoid bump(struct P *p) { p->x++; }', 'deref then dot': 'struct P { int x; };\nvoid bump(struct P *p) { (*p).x++; }' },
    no: { 'by value (copy)': 'struct P { int x; };\nvoid bump(struct P p) { p.x++; }' },
  },
  {
    rule: { r: 'callback', fn: 'apply' },
    yes: { 'calls f': 'int apply(int (*f)(int), int x) { return f(x); }', '(*f)(x)': 'int apply(int (*op)(int), int x) { return (*op)(x); }' },
    no: { 'ignores the callback': 'int sq(int x) { return x * x; }\nint apply(int (*f)(int), int x) { return sq(x); }' },
  },
  {
    rule: { r: 'pass-address', caller: 'main', callee: 'inc' },
    yes: { '&x': 'void inc(int *p) { (*p)++; }\nint main(void) { int x = 1; inc(&x); return x; }', 'pointer variable': 'void inc(int *p) { (*p)++; }\nint main(void) { int x = 1; int *q = &x; inc(q); return x; }' },
    no: { 'passes the value': 'void inc(int p) { p++; }\nint main(void) { int x = 1; inc(x); return x; }' },
  },
  {
    rule: { r: 'uses-result', caller: 'main', callee: 'read' },
    yes: { stored: 'int read(void) { return 7; }\nint main(void) { int r = read(); printf("%d", r); return 0; }', 'used directly': 'int read(void) { return 7; }\nint main(void) { printf("%d", read()); return 0; }' },
    no: { discarded: 'int read(void) { return 7; }\nint main(void) { int r = 0; read(); printf("%d", r); return 0; }' },
  },
  {
    rule: { r: 'double-pointer', fn: 'make' },
    yes: { 'writes *pp': 'void make(int **pp) { *pp = malloc(sizeof(int)); }' },
    no: { 'single pointer (caller never sees it)': 'void make(int *p) { p = malloc(sizeof(int)); }' },
  },
  {
    rule: { r: 'terminator', fn: 'len' },
    yes: { "'\\0' loop": "int len(const char *s) { int n = 0; while (s[n] != '\\0') n++; return n; }", '*s loop': 'int len(const char *s) { int n = 0; while (*s++) n++; return n; }', strlen: 'int len(const char *s) { return (int)strlen(s); }' },
    no: { 'fixed length': 'int len(const char *s) { int n = 0; for (int i = 0; i < 10; i++) n++; return n; }' },
  },
  {
    rule: { r: 'terminator', fn: 'zero' },
    yes: { 's[n] = 0 on a char string': 'void zero(char *s, int n) { for (int i = 0; i < n; i++) s[i] = \'a\'; s[n] = 0; }' },
    no: { '0 written into an int array is not a terminator': 'void zero(int *a, int n) { for (int i = 0; i < n; i++) a[i] = 0; }' },
  },
  {
    rule: { r: 'no-local-address', fn: 'make' },
    yes: { heap: 'int *make(void) { int *p = malloc(sizeof(int)); *p = 1; return p; }', static: 'int *make(void) { static int x = 1; return &x; }' },
    no: { 'address of a local': 'int *make(void) { int x = 1; return &x; }', 'local array': 'int *make(void) { int a[3] = {1, 2, 3}; return a; }' },
  },
  {
    rule: { r: 'free-all', fn: 'avg' },
    yes: { 'frees the block': 'int avg(int n) { int *p = malloc(n * sizeof(int)); int s = 0; for (int i = 0; i < n; i++) { p[i] = i; s += p[i]; } free(p); return s; }' },
    no: { leaks: 'int avg(int n) { int *p = malloc(n * sizeof(int)); int s = 0; for (int i = 0; i < n; i++) { p[i] = i; s += p[i]; } return s; }' },
  },
  {
    rule: { r: 'no-shadow', fn: 'total' },
    yes: { 'one running total': 'int total(int *a, int n) { int s = 0; for (int i = 0; i < n; i++) { int v = a[i]; s += v; } return s; }' },
    no: { 'inner declaration hides the total': 'int total(int *a, int n) { int s = 0; for (int i = 0; i < n; i++) { int s = 0; s += a[i]; } return s; }', 'local hides a parameter': 'int total(int *a, int n) { int n = 3; return n; }' },
  },
  {
    rule: { r: 'no-empty-if', fn: 'pay' },
    yes: { 'guarded statement': 'int pay(int a) { if (a >= 1000) a -= 100; return a; }', braces: 'int pay(int a) { if (a >= 1000) { a -= 100; } return a; }' },
    no: { 'stray semicolon': 'int pay(int a) { if (a >= 1000); a -= 100; return a; }' },
  },
  {
    rule: { r: 'no-dead-code', fn: 'sum3' },
    yes: { 'return last': 'int sum3(int a, int b, int c) { int s = a; s += b; s += c; return s; }', 'switch with breaks': 'int sum3(int a, int b, int c) { switch (a) { case 1: b++; break; default: c++; break; } return a + b + c; }' },
    no: { 'statements after return': 'int sum3(int a, int b, int c) { int s = a; return s; s += b; s += c; }' },
  },
  {
    rule: { r: 'no-useless-expr', fn: 'curve' },
    yes: { assigned: 'int curve(int s) { s = s + 5; return s; }', compound: 'int curve(int s) { s += 5; return s; }', returned: 'int curve(int s) { return s + 5; }' },
    no: { 'value thrown away': 'int curve(int s) { s + 5; return s; }' },
  },
  {
    rule: { r: 'loop-progress', fn: 'steps' },
    yes: { 'n-- in the body': 'int steps(int n) { int k = 0; while (n > 0) { k++; n--; } return k; }', 'for step': 'int steps(int n) { int k = 0; for (; n > 0; n -= 1) k++; return k; }', 'in the condition': 'int steps(int n) { int k = 0; while (n-- > 0) k++; return k; }' },
    no: { 'never changes n': 'int steps(int n) { int k = 0; while (n > 0) { k++; } return k; }' },
  },
  {
    rule: { r: 'allocates', fn: 'dup' },
    yes: { malloc: 'char *dup(const char *s) { char *d = malloc(strlen(s) + 1); strcpy(d, s); return d; }' },
    no: { 'static buffer': 'char *dup(const char *s) { static char d[64]; strcpy(d, s); return d; }' },
  },
  {
    rule: { r: 'pass-value', caller: 'main', callee: 'sq' },
    yes: { value: 'int sq(int x) { return x * x; }\nint main(void) { int n = 3; printf("%d", sq(n)); return 0; }', expression: 'int sq(int x) { return x * x; }\nint main(void) { int n = 3; printf("%d", sq(n + 0)); return 0; }' },
    no: { address: 'int sq(int *x) { return *x * *x; }\nint main(void) { int n = 3; printf("%d", sq(&n)); return 0; }' },
  },
  {
    rule: { r: 'buffer-fits', fn: 'main' },
    yes: { 'size 6': 'int main(void) { char w[6]; strcpy(w, "hello"); return 0; }', 'size from the initializer': 'int main(void) { char w[] = "hello"; strcpy(w, "hey"); return 0; }', larger: 'int main(void) { char w[32]; strcpy(w, "hello"); return 0; }' },
    no: { 'no room for the terminator': 'int main(void) { char w[5]; strcpy(w, "hello"); return 0; }', 'strcat overflows': 'int main(void) { char w[8]; strcpy(w, "hello"); strcat(w, "!!!"); return 0; }' },
  },
  {
    rule: { r: 'pointer-init', fn: 'main' },
    yes: { 'at the declaration': 'int main(void) { int t = 5; int *p = &t; return *p; }', 'assigned before use': 'int main(void) { int t = 5; int *p; p = &t; return *p; }', 'NULL then checked': 'int main(void) { int *p = NULL; return p ? 1 : 0; }' },
    no: { 'used before it is set': 'int main(void) { int t = 5; int *p; *p = t; p = &t; return t; }' },
  },
]

describe('structural rubric rules', () => {
  for (const c of CASES) {
    describe(`${c.rule.r}: ${say(c.rule)}`, () => {
      for (const [name, src] of Object.entries(c.yes)) it(`satisfied: ${name}`, () => expect(ok(c.rule, src, c.ref)).toBe(true))
      for (const [name, src] of Object.entries(c.no)) it(`not satisfied: ${name}`, () => expect(ok(c.rule, src, c.ref)).toBe(false))
    })
  }

  it('a rule naming a function the program lacks is not satisfied', () => {
    expect(ok({ r: 'no-output', fn: 'missing' }, 'int other(void) { return 1; }')).toBe(false)
  })
  it('comments and string contents never satisfy a rule (no string matching)', () => {
    // a recursion rule is not met by the word in a comment, nor a call by its name inside a string
    expect(ok({ r: 'recursive', fn: 'f' }, '// f(n - 1) recursion\nint f(int n) { int r = 1; while (n) r *= n--; return r; }')).toBe(false)
    expect(ok({ r: 'calls', fn: 'g', callee: 'add' }, 'int add(int a, int b) { return a + b; }\nint g(int x) { printf("add(x, x)"); return x + x; }')).toBe(false)
  })
  it('every rule kind has a test case and a description', () => {
    const kinds = new Set(CASES.map((c) => c.rule.r))
    for (const k of ['prototype', 'signature', 'calls', 'recursive', 'no-loop', 'all-paths-return', 'no-output', 'uses-params', 'static-local', 'no-globals', 'writes-through', 'const-readonly', 'pointer-arith', 'null-guard', 'alloc-sizeof', 'size-param', 'no-sizeof-param', 'struct-pointer', 'callback', 'pass-address', 'uses-result', 'double-pointer', 'terminator', 'no-local-address', 'free-all', 'no-shadow', 'no-empty-if', 'no-dead-code', 'no-useless-expr', 'loop-progress', 'allocates', 'pass-value', 'buffer-fits', 'pointer-init'] as Rule['r'][]) {
      expect(kinds.has(k), k).toBe(true)
    }
    for (const c of CASES) expect(say(c.rule).length).toBeGreaterThan(10)
  })
})
