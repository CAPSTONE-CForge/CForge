import type { ItemPurpose, SubSkillId } from '../services/api/types'
import type { SOId } from './objectives'

type DiagBase = { id: string; so: SOId; prompt: string; mis?: string; subSkills?: SubSkillId[]; purpose?: ItemPurpose }
export type DiagItem = DiagBase &
  (
    | { type: 'build'; tokens: string[]; answer: string[]; code?: string }
    | { type: 'order'; code?: string; steps: string[]; answers?: string[][] }
    | { type: 'memory'; code: string; cells: { name: string; owner: string; answer: string }[] }
    | { type: 'arrow'; code: string; pointer: string; boxes: { name: string; owner: string; value: string }[]; answer: string }
    | { type: 'repair'; code: string; line: number; expected: string }
    | { type: 'params'; code?: string; signature: string; slots: { name: string; type: string; answer: string }[]; args: string[] }
    | { type: 'minitask'; code?: string; signature: string; starter: string; example?: string; ref: string; tests: string[] }
  )

export const DIAG_ITEMS: DiagItem[] = [
  // ---------- Functions
  { id: 'd1.1a', so: '1.1', type: 'build', prompt: 'Build the prototype of a function named area that takes two ints (w and h) and returns an int. Tap the pieces in order.', tokens: ['int', 'area', '(', 'int w', ',', 'int h', ')', ';', 'void', '{'], answer: ['int', 'area', '(', 'int w', ',', 'int h', ')', ';'], mis: 'M_NO_PROTOTYPE' },
  { id: 'd1.1b', so: '1.1', type: 'order', prompt: 'Arrange the blocks into a file that compiles (main calls square).', steps: ['#include <stdio.h>', 'int square(int n);', 'int main(void) { printf("%d", square(3)); return 0; }', 'int square(int n) { return n * n; }'], answers: [[0, 1, 2, 3], [0, 3, 2, 1], [0, 3, 1, 2], [0, 1, 3, 2]].map((o) => o.map(String)), mis: 'M_NO_PROTOTYPE' },
  { id: 'd1.2a', so: '1.2', type: 'memory', prompt: 'After main finishes, what values are in a and b? Type them into the memory boxes.', code: `int price(int base, int extra) {
    return base + extra * 2;
}
int main(void) {
    int a = price(10, 3);
    int b = price(a, 1);
    return 0;
}`, cells: [{ name: 'a', owner: 'main', answer: '16' }, { name: 'b', owner: 'main', answer: '18' }] },
  { id: 'd1.2b', so: '1.2', type: 'repair', prompt: 'avg(3, 4) should print 3.5. Repair line 2 only, then run it.', code: `double avg(int a, int b) {
    return (a + b) / 2;
}
int main(void) {
    printf("%.1f\\n", avg(3, 4));
    return 0;
}`, line: 2, expected: '3.5', mis: 'M_INT_DIV' },
  { id: 'd1.3a', so: '1.3', type: 'order', prompt: 'Tap the printed lines in the order they appear on screen.', code: `void b(void) { printf("b\\n"); }
void a(void) { printf("a1\\n"); b(); printf("a2\\n"); }
int main(void) { printf("m1\\n"); a(); printf("m2\\n"); return 0; }`, steps: ['m1', 'a1', 'b', 'a2', 'm2'], mis: 'M_CALL_ORDER' },
  { id: 'd1.3b', so: '1.3', type: 'memory', prompt: 'Trace the nested calls. What ends up in r and s?', code: `int add(int x, int y) { return x + y; }
int twice(int x) { return add(x, x); }
int main(void) {
    int r = add(twice(3), 1);
    int s = twice(add(2, 2));
    return 0;
}`, cells: [{ name: 'r', owner: 'main', answer: '7' }, { name: 's', owner: 'main', answer: '8' }], mis: 'M_CALL_ORDER' },
  { id: 'd1.4a', so: '1.4', type: 'memory', prompt: 'show prints, giveBack returns. What is stored in r and s?', code: `int giveBack(int x) { return x + 1; }
void show(int x) { printf("%d\\n", x + 1); }
int main(void) {
    int r = giveBack(5);
    show(5);
    int s = r * 2;
    return 0;
}`, cells: [{ name: 'r', owner: 'main', answer: '6' }, { name: 's', owner: 'main', answer: '12' }], mis: 'M_PRINT_NOT_RETURN' },
  { id: 'd1.4b', so: '1.4', type: 'repair', prompt: 'The returned reading is lost. Repair line 4 so the program prints 27.', code: `int readSensor(void) { return 27; }
int main(void) {
    int reading = 0;
    readSensor();
    printf("%d\\n", reading);
    return 0;
}`, line: 4, expected: '27', mis: 'M_RET_IGNORED' },
  { id: 'd1.5a', so: '1.5', type: 'memory', prompt: 'Both functions have a variable called count. What is main’s count after bump() returns?', code: `void bump(void) {
    int count = 100;
    count++;
}
int main(void) {
    int count = 1;
    bump();
    return 0;
}`, cells: [{ name: 'count', owner: 'main', answer: '1' }], mis: 'M_SCOPE' },
  { id: 'd1.5b', so: '1.5', type: 'memory', prompt: 'visit() is called three times. What are n and r at the end?', code: `int visit(void) {
    static int n = 0;
    n++;
    return n;
}
int main(void) {
    visit();
    visit();
    int r = visit();
    return 0;
}`, cells: [{ name: 'n', owner: 'static', answer: '3' }, { name: 'r', owner: 'main', answer: '3' }], mis: 'M_SCOPE' },
  { id: 'd1.6a', so: '1.6', type: 'memory', prompt: 'Trace fact(4). What is r, and how many fact frames are on the stack at the deepest point?', code: `int fact(int n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);
}
int main(void) {
    int r = fact(4);
    return 0;
}`, cells: [{ name: 'r', owner: 'main', answer: '24' }, { name: 'frames', owner: 'deepest', answer: '4' }], mis: 'M_NO_BASE_CASE' },
  { id: 'd1.6b', so: '1.6', type: 'order', prompt: 'Tap the printed lines in order for count(2).', code: `void count(int n) {
    if (n == 0) { printf("go\\n"); return; }
    printf("%d\\n", n);
    count(n - 1);
}`, steps: ['2', '1', 'go'], mis: 'M_NO_BASE_CASE' },
  // ---------- Pointers
  { id: 'd3.1a', so: '3.1', type: 'arrow', prompt: 'After these lines run, which box does p point to? Tap it.', code: `int a = 1, b = 2, c = 3;
int *p = &a;
p = &b;`, pointer: 'p', boxes: [{ name: 'a', owner: 'main', value: '1' }, { name: 'b', owner: 'main', value: '2' }, { name: 'c', owner: 'main', value: '3' }], answer: 'b', mis: 'M_STAR_AMP' },
  { id: 'd3.1b', so: '3.1', type: 'memory', prompt: 'Set the final values in the memory boxes.', code: `int s = 40;
int *p = &s;
*p = 75;
int t = *p + 1;`, cells: [{ name: 's', owner: 'main', answer: '75' }, { name: 't', owner: 'main', answer: '76' }], mis: 'M_DEREF_MISSING' },
  { id: 'd3.2a', so: '3.2', type: 'memory', prompt: 'p moves through the array. What are x and y?', code: `int a[4] = {10, 20, 30, 40};
int *p = a;
p++;
int x = *(p + 1);
int y = p[2];`, cells: [{ name: 'x', owner: 'main', answer: '30' }, { name: 'y', owner: 'main', answer: '40' }], mis: 'M_BOUNDS' },
  { id: 'd3.2b', so: '3.2', type: 'arrow', prompt: 'Which element does p point to? Tap it.', code: `int a[3] = {5, 6, 7};
int *p = a + 2;`, pointer: 'p', boxes: [{ name: 'a[0]', owner: 'main', value: '5' }, { name: 'a[1]', owner: 'main', value: '6' }, { name: 'a[2]', owner: 'main', value: '7' }], answer: 'a[2]', mis: 'M_PTR_ARITH' },
  { id: 'd3.3a', so: '3.3', type: 'build', prompt: 'Build the line that reserves heap memory for n ints.', tokens: ['int', '*', 'arr', '=', 'malloc', '(', 'n', '*', 'sizeof(int)', ')', ';', 'free', 'n)'], answer: ['int', '*', 'arr', '=', 'malloc', '(', 'n', '*', 'sizeof(int)', ')', ';'], mis: 'M_SIZEOF_MALLOC' },
  { id: 'd3.4a', so: '3.4', type: 'memory', prompt: 'Follow two levels of arrows. What is x at the end?', code: `int x = 3;
int *p = &x;
int **pp = &p;
**pp = 8;`, cells: [{ name: 'x', owner: 'main', answer: '8' }], mis: 'M_PTR_LEVEL' },
  { id: 'd3.5a', so: '3.5', type: 'repair', prompt: 'The program crashes: p has no target. Repair line 3 so the program prints 25.', code: `int main(void) {
    int temp = 20;
    int *p;
    *p = 25;
    printf("%d\\n", temp);
    return 0;
}`, line: 3, expected: '25', mis: 'M_UNINIT_PTR' },
  // ---------- Parameter passing
  { id: 'd2.1a', so: '2.1', type: 'memory', prompt: 'addBonus changes its parameter. What is score in main after the call?', code: `void addBonus(int score) {
    score = score + 10;
}
int main(void) {
    int score = 50;
    addBonus(score);
    return 0;
}`, cells: [{ name: 'score', owner: 'main', answer: '50' }], mis: 'M_COPY' },
  { id: 'd2.1b', so: '2.1', type: 'memory', prompt: 'Caller and callee use the same names. Fill in main’s a and r.', code: `int calc(int a, int b) {
    a = a * 2;
    return a + b;
}
int main(void) {
    int a = 3, b = 4;
    int r = calc(a, b);
    return 0;
}`, cells: [{ name: 'a', owner: 'main', answer: '3' }, { name: 'r', owner: 'main', answer: '10' }], mis: 'M_COPY' },
  { id: 'd2.2a', so: '2.2', type: 'build', prompt: 'int update(int *p) changes *p and returns the old value. Build the call that changes score and keeps the old score in old.', tokens: ['int', 'old', '=', 'update', '(', '&', 'score', ')', ';', '*', 'score)'], answer: ['int', 'old', '=', 'update', '(', '&', 'score', ')', ';'], mis: 'M_ADDR_MISSING' },
  { id: 'd2.2b', so: '2.2', type: 'arrow', prompt: 'main calls swap(&x, &y). Inside swap(int *a, int *b), which box does a point to?', code: `void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
int main(void) {
    int x = 1, y = 2;
    swap(&x, &y);
}`, pointer: 'a', boxes: [{ name: 'x', owner: 'main', value: '1' }, { name: 'y', owner: 'main', value: '2' }, { name: 't', owner: 'swap', value: '?' }], answer: 'x', mis: 'M_ADDR_MISSING' },
  { id: 'd2.3a', so: '2.3', type: 'repair', prompt: 'plusOne promises not to change *p (const). Repair line 2 so it returns *p + 1 without writing through p. Expected output: 6 5', code: `int plusOne(const int *p) {
    return *p += 1;
}
int main(void) {
    int x = 5;
    int r = plusOne(&x);
    printf("%d %d\\n", r, x);
    return 0;
}`, line: 2, expected: '6 5', mis: 'M_CONST_WRITE' },
  { id: 'd2.4a', so: '2.4', type: 'memory', prompt: 'An array is passed to a function. What are nums[0] and nums[1] afterwards?', code: `void zeroFirst(int a[]) {
    a[0] = 0;
}
int main(void) {
    int nums[3] = {5, 6, 7};
    zeroFirst(nums);
    return 0;
}`, cells: [{ name: 'nums[0]', owner: 'main', answer: '0' }, { name: 'nums[1]', owner: 'main', answer: '6' }], mis: 'M_ARRAY_SIZE' },
  { id: 'd2.5a', so: '2.5', type: 'memory', prompt: 'A struct is passed by value. What is a.x in main afterwards?', code: `typedef struct { int x; int y; } Point;
void moveRight(Point p) { p.x = p.x + 5; }
int main(void) {
    Point a = {1, 2};
    moveRight(a);
    return 0;
}`, cells: [{ name: 'a.x', owner: 'main', answer: '1' }], mis: 'M_STRUCT_COPY' },
  { id: 'd2.6a', so: '2.6', type: 'build', prompt: 'int apply(int (*f)(int), int v) calls f(v). Build the call that applies square to 4.', tokens: ['apply', '(', 'square', ',', '4', ')', ';', 'square(4)', '&'], answer: ['apply', '(', 'square', ',', '4', ')', ';'], mis: 'M_FNPTR' },
]

export const DIAG_BY_SO = DIAG_ITEMS.reduce((m, it) => { (m[it.so] ||= []).push(it); return m }, {} as Record<string, DiagItem[]>)
export const DIAG_STAGES: { title: string; module: 'functions' | 'pointers' | 'params'; items: DiagItem[] }[] = [
  { title: 'Functions', module: 'functions', items: DIAG_ITEMS.filter((i) => i.so.startsWith('1.')) },
  { title: 'Pointers', module: 'pointers', items: DIAG_ITEMS.filter((i) => i.so.startsWith('3.')) },
  { title: 'Parameter Passing', module: 'params', items: DIAG_ITEMS.filter((i) => i.so.startsWith('2.')) },
]
