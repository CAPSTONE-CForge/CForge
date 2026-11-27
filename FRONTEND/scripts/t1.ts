import { runC } from '../src/engine/c/interpreter'
const progs: Record<string,string> = {
swap: `#include <stdio.h>
void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
int main(void) { int x = 3, y = 7; swap(&x, &y); printf("%d %d\\n", x, y); return 0; }`,
bad: `#include <stdio.h>
int update(int *p) { int previous = *p; *p = 90; return previous; }
int main(void) { int score = 75; int old = update(score); printf("%d %d\\n", old, score); return 0; }`,
bad2: `#include <stdio.h>
int update(int *p) { int previous = *p; *p = 90; return previous; }
int main(void) { int score = 75; update(&score); printf("%d %d\\n", old, score); return 0; }`,
rec: `#include <stdio.h>
int fact(int n) { if (n <= 1) return 1; return n * fact(n - 1); }
int main(void) { printf("%d\\n", fact(5)); return 0; }`,
norec: `int f(int n) { return f(n - 1); }
int main(void) { return f(3); }`,
heap: `#include <stdio.h>
#include <stdlib.h>
int main(void) { int n = 4; int *a = malloc(n * sizeof(int)); for (int i = 0; i < n; i++) a[i] = i * i; int s = 0; for (int *p = a; p < a + n; p++) s += *p; printf("%d\\n", s); free(a); printf("%d\\n", a[0]); return 0; }`,
dang: `#include <stdio.h>
int *make(void) { int x = 5; return &x; }
int main(void) { int *p = make(); printf("%d\\n", *p); return 0; }`,
st: `#include <stdio.h>
#include <string.h>
typedef struct { char name[10]; int hp; } Hero;
void heal(Hero *h, int amt) { h->hp += amt; }
void healCopy(Hero h) { h.hp += 100; }
int apply(int (*op)(int,int), int a, int b) { return op(a, b); }
int add(int a, int b) { return a + b; }
int main(void) { Hero h = {"Ana", 50}; heal(&h, 20); healCopy(h); printf("%s %d %d\\n", h.name, h.hp, apply(add, 2, 3)); const int k = 3; char s[] = "hey"; s[0] = 'H'; printf("%s %lu\\n", s, sizeof(s)); return 0; }`,
proto: `#include <stdio.h>
int main(void) { printf("%d\\n", twice(2)); return 0; }
int twice(int x) { return 2 * x; }`,
scope: `#include <stdio.h>
void show(void) { printf("%d\\n", total); }
int main(void) { int total = 5; show(); return 0; }`,
cst: `void f(const int *p) { *p = 3; }
int main(void) { int x = 1; f(&x); return 0; }`,
uninit: `int main(void) { int *p; *p = 4; return 0; }`,
deref: `void set(int *p) { p = 10; }
int main(void) { int x = 1; set(&x); return 0; }`,
oob: `#include <stdio.h>
int main(void) { int a[3] = {1,2,3}; int y = 9; for (int i = 0; i <= 3; i++) printf("%d ", a[i]); return 0; }`,
}
for (const [k, src] of Object.entries(progs)) {
  const r = runC(src)
  console.log('==', k, r.ok, JSON.stringify(r.output), r.compileErrors.map(d=>d.code+':'+d.line+' '+d.msg).join(' | '), r.runtimeError ? r.runtimeError.code+' '+r.runtimeError.msg : '', r.warnings.map(w=>w.code).join(','), 'snaps', r.snapshots.length)
}
const r = runC(progs.swap)
for (const s of r.snapshots) console.log(s.line, s.kind, s.narration.join(' / '), JSON.stringify(s.frames.map(f=>f.fn+':'+f.vars.map(v=>v.name+'='+v.display+(v.ptrLabel?'->'+v.ptrLabel:'')).join(','))))
