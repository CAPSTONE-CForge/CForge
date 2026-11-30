// Interactive items: (1) diagnostic items added so every technical sub-topic has at least two, and
// (2) one dedicated quick-check item per sub-skill that can be suspected cross-module (sub-skills of
// objectives that other objectives build on). Answers are verified by scripts/validate.ts, which runs
// repair/minitask items and probes memory/arrow items with the interpreter.
import type { SubSkillId } from '../services/api/types'
import type { DiagItem } from './diagnostic'

// ---------------------------------------------------------------- extra diagnostic items
export const EXTRA_DIAGNOSTIC: DiagItem[] = [
  {
    id: 'd3.3b', so: '3.3', type: 'minitask', subSkills: ['3.3.alloc-size'], prompt: 'Write makeZeros so it returns a heap block of n ints that are all 0.',
    signature: 'int *makeZeros(int n)', starter: 'int *makeZeros(int n) {\n    \n}', example: 'int *z = makeZeros(3); printf("%d %d %d\\n", z[0], z[1], z[2]); free(z);',
    ref: 'int *makeZeros(int n) {\n    int *a = malloc(n * sizeof(int));\n    for (int i = 0; i < n; i++) a[i] = 0;\n    return a;\n}',
    tests: ['int *z = makeZeros(3); printf("%d %d %d\\n", z[0], z[1], z[2]); free(z);', 'int *z = makeZeros(6); z[5] = 1; printf("%d %d\\n", z[0], z[5]); free(z);'],
  },
  {
    id: 'd3.4b', so: '3.4', type: 'params', subSkills: ['3.4.change-callers-pointer'], code: 'int a = 1, b = 2;\nint *p = &a;\nretarget(?, ?);   // afterwards p must point to b',
    prompt: 'retarget sets *pp = q. Drop the right arguments on its parameters so that p ends up pointing to b.',
    signature: 'void retarget(int **pp, int *q)', slots: [{ name: 'pp', type: 'int **', answer: '&p' }, { name: 'q', type: 'int *', answer: '&b' }], args: ['&p', 'p', '&b', 'b', '*p'],
  },
  {
    id: 'd3.5b', so: '3.5', type: 'repair', subSkills: ['3.5.null-guard'], line: 5, expected: '-1',
    prompt: 'find returns NULL when the key is missing. Repair line 5 so the program prints -1 instead of crashing.',
    code: 'int *find(int *a, int n, int key) { for (int i = 0; i < n; i++) if (a[i] == key) return &a[i]; return NULL; }\nint main(void) {\n    int a[3] = {4, 8, 15};\n    int *p = find(a, 3, 16);\n    printf("%d\\n", *p);\n    return 0;\n}',
  },
  { id: 'd2.3b', so: '2.3', type: 'build', subSkills: ['2.3.const-readonly'], prompt: 'maxOf only reads n ints from a and returns the largest. Build its header so it promises not to change them.', tokens: ['int', 'maxOf', '(', 'const int *a', ',', 'int n', ')', 'int *a', 'const int a', ';'], answer: ['int', 'maxOf', '(', 'const int *a', ',', 'int n', ')'] },
  {
    id: 'd2.4b', so: '2.4', type: 'minitask', subSkills: ['2.4.string-terminator'], prompt: 'Write countChar: count how many times c appears in s, stopping at the \\0.',
    signature: 'int countChar(const char *s, char c)', starter: 'int countChar(const char *s, char c) {\n    \n}', example: 'printf("%d\\n", countChar("banana", \'a\'));',
    ref: 'int countChar(const char *s, char c) {\n    int n = 0;\n    for (int i = 0; s[i] != \'\\0\'; i++) if (s[i] == c) n++;\n    return n;\n}',
    tests: ['printf("%d\\n", countChar("banana", \'a\'));', 'printf("%d\\n", countChar("", \'x\'));', 'printf("%d\\n", countChar("xyz", \'z\'));'],
  },
  {
    id: 'd2.5b', so: '2.5', type: 'params', subSkills: ['2.5.struct-pointer'], code: 'typedef struct { int w; int h; } Rect;\nRect box = {2, 3};\ngrow(?, ?);   // box itself must grow by 1',
    prompt: 'grow adds d to r->w and r->h. Drop the right arguments on its parameters so the caller’s box grows by 1.',
    signature: 'void grow(Rect *r, int d)', slots: [{ name: 'r', type: 'Rect *', answer: '&box' }, { name: 'd', type: 'int', answer: '1' }], args: ['box', '&box', '1', '*box'],
  },
  {
    id: 'd2.6b', so: '2.6', type: 'memory', subSkills: ['2.6.call-callback'], prompt: 'apply calls the function it receives. What are a and b at the end?',
    code: 'int twice(int x) { return 2 * x; }\nint inc(int x) { return x + 1; }\nint apply(int (*f)(int), int v) { return f(v); }\nint main(void) {\n    int a = apply(twice, 5);\n    int b = apply(inc, apply(twice, 2));\n    return 0;\n}',
    cells: [{ name: 'a', owner: 'main', answer: '10' }, { name: 'b', owner: 'main', answer: '5' }],
  },
]

/** Better sub-skill tags for prototype diagnostic items whose misconception pointed at another objective's sub-skill. */
export const DIAG_SKILLS: Record<string, SubSkillId[]> = {
  'd1.2a': ['1.2.use-params'],
  'd1.3b': ['1.3.nested-calls'],
  'd1.5b': ['1.5.lifetime'],
  'd1.6a': ['1.6.base-case', '1.6.smaller-call'],
  'd1.6b': ['1.6.base-case'],
  'd3.2a': ['3.2.ptr-arith'],
  'd3.5a': ['3.5.read-fault'],
  'd2.2a': ['2.2.pass-address'],
  'd2.2b': ['2.2.pass-address'],
  'd2.4a': ['2.4.array-is-pointer'],
}

// ---------------------------------------------------------------- quick checks (one per suspectable sub-skill)
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
const Q = (subSkill: SubSkillId, item: DistributiveOmit<DiagItem, 'id' | 'so' | 'subSkills' | 'purpose'>): DiagItem =>
  ({ ...item, id: `q-${subSkill}`, so: subSkill.split('.').slice(0, 2).join('.'), subSkills: [subSkill], purpose: 'quickcheck' }) as DiagItem

export const QUICK_CHECKS: DiagItem[] = [
  Q('1.1.prototype', { type: 'build', prompt: 'half is defined after main. Build its prototype: it takes an int n and returns a double.', tokens: ['double', 'half', '(', 'int n', ')', ';', '{', 'int', 'void'], answer: ['double', 'half', '(', 'int n', ')', ';'] }),
  Q('1.1.signature-match', { type: 'repair', line: 3, expected: '20', prompt: 'Repair line 3 so the call matches the prototype and prints 20 (a 4 by 5 area).', code: 'int area(int w, int h);\nint main(void) {\n    printf("%d\\n", area(4));\n    return 0;\n}\nint area(int w, int h) { return w * h; }' }),
  Q('1.1.declaration-parts', { type: 'order', prompt: 'Tap the lines in this order: the prototype, then the call, then the definition.', steps: ['int sq(int n);', 'int r = sq(3);', 'int sq(int n) { return n * n; }'] }),
  Q('1.2.use-params', { type: 'memory', prompt: 'What values end up in a and b?', code: 'int price(int base, int qty) {\n    return base * qty + 5;\n}\nint main(void) {\n    int a = price(3, 4);\n    int b = price(a, 2);\n    return 0;\n}', cells: [{ name: 'a', owner: 'main', answer: '17' }, { name: 'b', owner: 'main', answer: '39' }] }),
  Q('1.2.numeric-types', { type: 'repair', line: 2, expected: '6.5', prompt: 'avgOf(5, 8) should print 6.5. Repair line 2 only.', code: 'double avgOf(int a, int b) {\n    return (a + b) / 2;\n}\nint main(void) {\n    printf("%.1f\\n", avgOf(5, 8));\n    return 0;\n}' }),
  Q('1.2.loop-progress', { type: 'repair', line: 4, expected: '6', prompt: 'The loop never ends. Repair line 4 so the program prints 6 (0 + 1 + 2 + 3).', code: 'int main(void) {\n    int i = 0, sum = 0;\n    while (i < 4) {\n        sum += i;\n    }\n    printf("%d\\n", sum);\n    return 0;\n}' }),
  Q('1.3.call-order', { type: 'order', prompt: 'Tap the printed lines in the order they appear on screen.', code: 'void b(void) { printf("B\\n"); }\nvoid a(void) { printf("A1\\n"); b(); printf("A2\\n"); }\nint main(void) { a(); printf("M\\n"); b(); return 0; }', steps: ['A1', 'B', 'A2', 'M', 'B'], answers: [['0', '1', '2', '3', '4'], ['0', '4', '2', '3', '1']] }),
  Q('1.3.nested-calls', { type: 'memory', prompt: 'Evaluate the nested calls. What are r and s?', code: 'int inc(int x) { return x + 1; }\nint dbl(int x) { return 2 * x; }\nint main(void) {\n    int r = dbl(inc(3));\n    int s = inc(dbl(inc(1)));\n    return 0;\n}', cells: [{ name: 'r', owner: 'main', answer: '8' }, { name: 's', owner: 'main', answer: '5' }] }),
  Q('1.3.reuse-helpers', { type: 'memory', prompt: 'sum3 reuses add. What are t and u?', code: 'int add(int a, int b) { return a + b; }\nint sum3(int a, int b, int c) { return add(add(a, b), c); }\nint main(void) {\n    int t = sum3(1, 2, 3);\n    int u = add(sum3(1, 1, 1), 4);\n    return 0;\n}', cells: [{ name: 't', owner: 'main', answer: '6' }, { name: 'u', owner: 'main', answer: '7' }] }),
  Q('1.4.store-return', { type: 'repair', line: 4, expected: '60', prompt: 'bonus returns the new score, but it is lost. Repair line 4 so the program prints 60.', code: 'int bonus(int s) { return s + 10; }\nint main(void) {\n    int score = 50;\n    bonus(score);\n    printf("%d\\n", score);\n    return 0;\n}' }),
  Q('1.4.return-not-print', { type: 'memory', prompt: 'half returns, show only prints. What are a and b?', code: 'int half(int x) { return x / 2; }\nvoid show(int x) { printf("%d\\n", x / 2); }\nint main(void) {\n    int a = half(10);\n    show(10);\n    int b = a + half(4);\n    return 0;\n}', cells: [{ name: 'a', owner: 'main', answer: '5' }, { name: 'b', owner: 'main', answer: '7' }] }),
  Q('1.4.all-paths-return', { type: 'repair', line: 4, expected: '0', prompt: 'sign(0) has no return. Repair line 4 so the program prints 0.', code: 'int sign(int x) {\n    if (x > 0) return 1;\n    if (x < 0) return -1;\n}\nint main(void) {\n    printf("%d\\n", sign(0));\n    return 0;\n}' }),
  Q('1.4.void-result', { type: 'repair', line: 3, expected: 'hi\ndone', prompt: 'greet returns nothing. Repair line 3 so the program prints hi then done.', code: 'void greet(void) { printf("hi\\n"); }\nint main(void) {\n    int r = greet();\n    printf("done\\n");\n    return 0;\n}' }),
  Q('1.5.local-scope', { type: 'memory', prompt: 'add5 has its own local total. What is t?', code: 'int total = 100;\nvoid add5(void) { int total = 0; total += 5; }\nint main(void) {\n    add5();\n    int t = total;\n    return 0;\n}', cells: [{ name: 't', owner: 'main', answer: '100' }] }),
  Q('1.5.init-before-use', { type: 'repair', line: 2, expected: '6', prompt: 'sum starts with garbage. Repair line 2 so the program prints 6.', code: 'int main(void) {\n    int sum;\n    for (int i = 1; i <= 3; i++) sum += i;\n    printf("%d\\n", sum);\n    return 0;\n}' }),
  Q('1.5.lifetime', { type: 'memory', prompt: 'n is a static local. What are a and b?', code: 'int next(void) {\n    static int n = 10;\n    n++;\n    return n;\n}\nint main(void) {\n    next();\n    int a = next();\n    int b = next();\n    return 0;\n}', cells: [{ name: 'a', owner: 'main', answer: '12' }, { name: 'b', owner: 'main', answer: '13' }] }),
  Q('3.1.address-of', { type: 'build', prompt: 'setZero(int *p) sets *p to 0. Build the call that makes it change level.', tokens: ['setZero', '(', '&', 'level', ')', ';', '*', 'level)', 'int'], answer: ['setZero', '(', '&', 'level', ')', ';'] }),
  Q('3.1.deref-write', { type: 'memory', prompt: 'Follow the arrow. What are a and b at the end?', code: 'int main(void) {\n    int a = 5;\n    int *p = &a;\n    *p = *p + 2;\n    int b = *p * 10;\n    return 0;\n}', cells: [{ name: 'a', owner: 'main', answer: '7' }, { name: 'b', owner: 'main', answer: '70' }] }),
  Q('3.1.init-pointer', { type: 'repair', line: 3, expected: '9', prompt: 'p has no target. Repair line 3 so the program prints 9.', code: 'int main(void) {\n    int value = 3;\n    int *p;\n    *p = 9;\n    printf("%d\\n", value);\n    return 0;\n}' }),
  Q('3.1.value-vs-address', { type: 'arrow', prompt: 'After these lines, which box does p point to?', code: 'int a = 1, b = 2;\nint *p = &a;\nint *q = p;\nq = &b;', pointer: 'p', boxes: [{ name: 'a', owner: 'main', value: '1' }, { name: 'b', owner: 'main', value: '2' }], answer: 'a' }),
  Q('3.2.ptr-arith', { type: 'arrow', prompt: 'Which element does p point to at the end?', code: 'int a[4] = {3, 6, 9, 12};\nint *p = a + 1;\np = p + 2;', pointer: 'p', boxes: [{ name: 'a[0]', owner: 'main', value: '3' }, { name: 'a[1]', owner: 'main', value: '6' }, { name: 'a[2]', owner: 'main', value: '9' }, { name: 'a[3]', owner: 'main', value: '12' }], answer: 'a[3]' }),
  Q('3.2.bounds', { type: 'repair', line: 4, expected: '12', prompt: 'The loop reads one element too far. Repair line 4 so the program prints 12.', code: 'int main(void) {\n    int a[3] = {2, 4, 6};\n    int s = 0;\n    for (int i = 0; i <= 3; i++) s += a[i];\n    printf("%d\\n", s);\n    return 0;\n}' }),
  Q('3.3.alloc-size', { type: 'build', prompt: 'Build the line that reserves heap room for n doubles.', tokens: ['double', '*', 'd', '=', 'malloc', '(', 'n', '*', 'sizeof(double)', ')', ';', 'sizeof(n)', 'free', 'int'], answer: ['double', '*', 'd', '=', 'malloc', '(', 'n', '*', 'sizeof(double)', ')', ';'] }),
  Q('3.3.free-once', { type: 'repair', line: 5, expected: '3', prompt: 'The block is released twice. Repair line 5 so the program prints 3 and frees the block exactly once.', code: 'int main(void) {\n    int *a = malloc(2 * sizeof(int));\n    a[0] = 1; a[1] = 2;\n    printf("%d\\n", a[0] + a[1]);\n    free(a); free(a);\n    return 0;\n}' }),
  Q('3.3.no-use-after-free', { type: 'repair', line: 4, expected: '42', prompt: 'The value is read after free. Repair line 4 so the program prints 42 and still frees the block.', code: 'int main(void) {\n    int *v = malloc(sizeof(int));\n    *v = 42;\n    free(v); printf("%d\\n", *v);\n    return 0;\n}' }),
  Q('3.5.null-guard', { type: 'repair', line: 2, expected: '0', prompt: 'len(NULL) crashes. Repair line 2 so len returns 0 for NULL and the program prints 0.', code: 'int len(const char *s) {\n    int n = 0;\n    while (s[n] != \'\\0\') n++;\n    return n;\n}\nint main(void) {\n    printf("%d\\n", len(NULL));\n    return 0;\n}' }),
  Q('3.5.no-dangling', { type: 'repair', line: 2, expected: '7', prompt: 'make returns the address of a local that dies. Repair line 2 so x still exists after make returns and the program prints 7.', code: 'int *make(void) {\n    int x = 7;\n    return &x;\n}\nint main(void) {\n    int *p = make();\n    printf("%d\\n", *p);\n    return 0;\n}' }),
  Q('3.5.read-fault', { type: 'repair', line: 5, expected: '4', prompt: 'p stepped past the end of the array. Repair line 5 so the program prints the last element (4).', code: 'int main(void) {\n    int a[4] = {1, 2, 3, 4};\n    int *p = a;\n    for (int i = 0; i < 4; i++) p++;\n    printf("%d\\n", *p);\n    return 0;\n}' }),
  Q('2.1.copy-semantics', { type: 'memory', prompt: 'reset changes its parameter. What are a and b?', code: 'void reset(int v) { v = 0; }\nint main(void) {\n    int a = 9;\n    reset(a);\n    int b = a + 1;\n    return 0;\n}', cells: [{ name: 'a', owner: 'main', answer: '9' }, { name: 'b', owner: 'main', answer: '10' }] }),
  Q('2.1.return-new-value', { type: 'repair', line: 4, expected: '8', prompt: 'doubleIt returns the new value. Repair line 4 so n becomes 8.', code: 'int doubleIt(int x) { return x * 2; }\nint main(void) {\n    int n = 4;\n    doubleIt(n);\n    printf("%d\\n", n);\n    return 0;\n}' }),
  Q('2.1.value-or-address', { type: 'build', prompt: 'addTen must change the caller’s int by adding 10. Build its prototype.', tokens: ['void', 'addTen', '(', 'int *s', ')', ';', 'int s', 'int', '&s'], answer: ['void', 'addTen', '(', 'int *s', ')', ';'] }),
  Q('2.2.pass-address', { type: 'params', prompt: 'update(int *p) changes *p and returns the old value. Drop the right argument on p so score changes.', code: 'int score = 75;\nint old = update(?);', signature: 'int update(int *p)', slots: [{ name: 'p', type: 'int *', answer: '&score' }], args: ['score', '&score', '*score', 'old'] }),
  Q('2.2.write-through-param', { type: 'repair', line: 2, expected: '10', prompt: 'setTo10 should change the caller’s x. Repair line 2.', code: 'void setTo10(int *p) {\n    p = 10;\n}\nint main(void) {\n    int x = 1;\n    setTo10(&x);\n    printf("%d\\n", x);\n    return 0;\n}' }),
  Q('2.2.pointer-and-return', { type: 'memory', prompt: 'take changes the stock through the pointer and returns the old amount. What are s and old?', code: 'int take(int *stock, int n) {\n    int before = *stock;\n    *stock = *stock - n;\n    return before;\n}\nint main(void) {\n    int s = 20;\n    int old = take(&s, 5);\n    return 0;\n}', cells: [{ name: 's', owner: 'main', answer: '15' }, { name: 'old', owner: 'main', answer: '20' }] }),
  Q('2.4.pass-size', { type: 'memory', prompt: 'fill receives the array and how many elements to fill. What are v[2] and v[3]?', code: 'void fill(int a[], int n) { for (int i = 0; i < n; i++) a[i] = i * 3; }\nint main(void) {\n    int v[4] = {0, 0, 0, 0};\n    fill(v, 3);\n    return 0;\n}', cells: [{ name: 'v[2]', owner: 'main', answer: '6' }, { name: 'v[3]', owner: 'main', answer: '0' }] }),
  Q('2.4.string-terminator', { type: 'memory', prompt: 'The loop stops at the terminator. What are n and s[3] (as a number)?', code: 'int main(void) {\n    char s[6] = "hey";\n    int n = 0;\n    while (s[n] != \'\\0\') n++;\n    return 0;\n}', cells: [{ name: 'n', owner: 'main', answer: '3' }, { name: 's[3]', owner: 'main', answer: '0' }] }),
  Q('2.4.array-is-pointer', { type: 'memory', prompt: 'zeroFirst receives an address inside m. What is in m afterwards?', code: 'void zeroFirst(int *a) { a[0] = 0; }\nint main(void) {\n    int m[3] = {7, 8, 9};\n    zeroFirst(m);\n    zeroFirst(m + 2);\n    return 0;\n}', cells: [{ name: 'm[0]', owner: 'main', answer: '0' }, { name: 'm[1]', owner: 'main', answer: '8' }, { name: 'm[2]', owner: 'main', answer: '0' }] }),
  Q('2.5.struct-pointer', { type: 'memory', prompt: 'hit receives a copy, heal receives the address. What is a.hp?', code: 'typedef struct { int hp; } Hero;\nvoid hit(Hero h) { h.hp -= 10; }\nvoid heal(Hero *h) { h->hp += 5; }\nint main(void) {\n    Hero a = {50};\n    hit(a);\n    heal(&a);\n    return 0;\n}', cells: [{ name: 'a.hp', owner: 'main', answer: '55' }] }),
  Q('2.5.arrow-dot', { type: 'repair', line: 3, expected: '12', prompt: 'r is a pointer to a struct. Repair line 3 so the program prints 12.', code: 'typedef struct { int w; int h; } Rect;\nint area(Rect *r) {\n    return r.w * r.h;\n}\nint main(void) {\n    Rect box = {3, 4};\n    printf("%d\\n", area(&box));\n    return 0;\n}' }),
]
