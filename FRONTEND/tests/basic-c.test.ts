import { describe, expect, it } from 'vitest'
import { checkBasicC, findNonBasic } from '../scripts/basic-c'

const wrap = (body: string) => `int main(void) {\n    ${body}\n    return 0;\n}`
const found = (code: string) => findNonBasic(code).map((f) => f.construct)

// construct, failing code, passing code
const CASES: [string, string, string][] = [
  ['ternary ? :', wrap('int m = a > b ? a : b;'), wrap('if (a > b) { m = a; }')],
  ['comma operator', wrap('a = 1, b = 2;'), wrap('int a = 1, b = 2; f(a, b);')],
  ['comma operator', wrap('for (i = 0, j = 9; i < j; i++) {}'), wrap('for (int i = 0, j = 9; i < j; i++) {}')],
  ['bitwise operator', wrap('x = a & b;'), wrap('x = a && b;')],
  ['bitwise operator', wrap('x = a | b;'), wrap('x = a || b;')],
  ['bitwise operator', wrap('x = a ^ b;'), wrap('x = a * b;')],
  ['bitwise operator', wrap('x = ~a;'), wrap('x = !a;')],
  ['bitwise operator', wrap('x = a << 2;'), wrap('x = a < 2;')],
  ['bitwise operator', wrap('x = a >> 2;'), wrap('x = a >= 2;')],
  ['switch', wrap('switch (x) { }'), wrap('if (x == 1) {}')],
  ['goto', wrap('goto end;'), wrap('break;')],
  ['do-while', wrap('do { i++; } while (i < 3);'), wrap('while (i < 3) { i++; }')],
  ['cast', wrap('d = (double)s / n;'), wrap('d = 1.0 * s / n;')],
  ['sizeof', wrap('n = sizeof(int);'), wrap('n = 4;')],
  ['malloc/free', wrap('p = malloc(8);'), wrap('p = &x;')],
  ['malloc/free', wrap('free(p);'), wrap('p = NULL;')],
  ['struct', 'struct P { int x; };', 'int x;'],
  ['union', 'union U { int x; };', 'int x;'],
  ['typedef', 'typedef int Id;', 'int id;'],
  ['enum', 'enum C { RED };', 'int red = 0;'],
  ['pointer-to-pointer (**)', wrap('int **pp = &p;'), wrap('int *p = &x;')],
  ['function pointer', 'void run(int (*f)(int)) { }', 'void run(int *f) { }'],
]

describe('basic C rule', () => {
  it.each(CASES)('%s', (construct, bad, good) => {
    expect(found(bad)).toContain(construct)
    expect(found(good)).toEqual([])
  })

  it('does not flag address-of, dereference or multiplication', () => {
    for (const body of ['int *p = &x;', 'swap(&a, &b);', '*p = *p * 2;', 'x = a * *p;', 'if (x) *p = 1;', 'return *p + *q;', 'p = &arr[0];', 'if (p == &x && *p > 0) {}', 'int a[] = {1, 2};'])
      expect(found(wrap(body)), body).toEqual([])
  })

  it('ignores text in strings and comments, and fill-in blanks', () => {
    expect(found(wrap('printf("a ? b : c | %d\\n", x); // goto, switch'))).toEqual([])
    expect(found(wrap('retarget(?, ?);'))).toEqual([])
    expect(found(wrap("c = '?'; d = '|'; e = '~';"))).toEqual([])
  })

  it('allows a construct only in the objectives that teach it', () => {
    expect(findNonBasic(wrap('p = malloc(8);'), '3.3')).toEqual([])
    expect(findNonBasic(wrap('p = malloc(8);'), '1.2')).toHaveLength(1)
    expect(findNonBasic(wrap('d = (double)s;'), '3.3')).toHaveLength(1)
  })

  it('names the activity, line and construct', () => {
    expect(checkBasicC('1.1-X', { ref: wrap('goto end;') }, '1.1')).toEqual(['1.1-X ref line 2: goto is not basic C'])
  })
})
