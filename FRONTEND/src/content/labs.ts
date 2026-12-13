import type { ModuleId, SOId } from './objectives'

export type Control =
  | { key: string; label: string; type: 'number'; min: number; max: number; def: number }
  | { key: string; label: string; type: 'select'; options: { value: string; label: string }[]; def: string }
  | { key: string; label: string; type: 'toggle'; def: boolean }
export type Vals = Record<string, string | number | boolean>
// predict: one formative question per experiment. Its answer is shown only after the student runs the experiment; it is never graded or counted.
export type Experiment = { id: string; title: string; so: SOId[]; intro: string; observe: string; predict: { q: string; a: string }; controls: Control[]; code: (v: Vals) => string }

const H = '#include <stdio.h>\n\n'
const HM = '#include <stdio.h>\n#include <stdlib.h>\n\n' // only for programs that call malloc or free

export const LABS: Record<ModuleId, { title: string; intro: string; experiments: Experiment[] }> = {
  functions: {
    title: 'Functions Laboratory',
    intro: 'Change arguments, switch between return and printf, toggle the base case — then step through and watch frames appear and disappear.',
    experiments: [
      {
        id: 'proto', title: 'Declare before you call', so: ['1.1'], intro: 'main() calls area(). Choose how area() is announced to the compiler, and how many arguments the call passes.', observe: 'The compiler reads the file from top to bottom. A call needs a declaration above it, either the prototype or the whole definition, and it must pass the arguments that declaration lists.', predict: { q: 'The body of area() is below main, and a prototype above main announces it. Does the program compile, and what does it print?', a: 'It compiles and prints 12. The prototype tells the compiler, before main, that area takes two ints and returns an int. Choose “no prototype” to see the compiler stop at the call, or pass one argument to see it reject the call.' },
        controls: [
          { key: 'place', label: 'How `area()` is announced', type: 'select', options: [{ value: 'proto', label: 'a prototype above main (body below)' }, { value: 'above', label: 'its whole definition above main' }, { value: 'none', label: 'nothing (no prototype, body below)' }], def: 'proto' },
          { key: 'call', label: 'Call in `main`', type: 'select', options: [{ value: 'two', label: 'area(3, 4)' }, { value: 'one', label: 'area(3)' }], def: 'two' },
        ],
        code: (v) => {
          const body = `int area(int w, int h) {
    return w * h;
}
`
          const main = `int main(void) {
    int a = ${v.call === 'one' ? 'area(3)' : 'area(3, 4)'};
    printf("%d\\n", a);
    return 0;
}
`
          if (v.place === 'above') return `${H}${body}\n${main}`
          return `${H}${v.place === 'proto' ? 'int area(int w, int h);\n\n' : ''}${main}\n${body}`
        },
      },
      {
        // Decision D1: a dedicated SO 1.2 playground (Appendix C lists "Arguments in, value out" for SO 1.2 and 1.3; that
        // experiment now serves SO 1.3 only). Predefined bodies only: the student chooses one, never types code (FR-PG-02).
        id: 'body', title: 'Fill in the function body', so: ['1.2'], intro: 'The header int bigger(int a, int b) is fixed. Choose the body that fills it in, change the arguments, and run.', observe: 'The header promises an int. The body computes it from the parameters a and b only, and every path through it must reach a return. If a path ends without one, main receives an undefined value.', predict: { q: 'With bigger(3, 8) and the if / else body, which return statement runs, and what does main print?', a: 'return b; runs, because 3 > 8 is false, and main prints 8. Now choose “return only when a > b”: no return runs for these arguments, CForge warns that control reaches the end of bigger(), and main receives a meaningless value.' },
        controls: [
          { key: 'body', label: 'Body of `bigger()`', type: 'select', options: [{ value: 'ifelse', label: 'if / else, a return in each branch' }, { value: 'local', label: 'keep the bigger value in a local, then return it' }, { value: 'missing', label: 'return only when a > b (learn by breaking)' }], def: 'ifelse' },
          { key: 'x', label: 'First argument', type: 'number', min: -20, max: 20, def: 3 },
          { key: 'y', label: 'Second argument', type: 'number', min: -20, max: 20, def: 8 },
        ],
        code: (v) => {
          const body = v.body === 'local'
            ? `    int m = a;
    if (b > m) {
        m = b;
    }
    return m;
`
            : v.body === 'missing'
              ? `    if (a > b) {
        return a;
    }
`
              : `    if (a > b) {
        return a;
    } else {
        return b;
    }
`
          return `${H}int bigger(int a, int b) {
${body}}

int main(void) {
    int m = bigger(${v.x}, ${v.y});
    printf("%d\\n", m);
    return 0;
}`
        },
      },
      {
        id: 'args', title: 'Arguments in, value out', so: ['1.3'], intro: 'Change the arguments and watch them get copied into the parameters of add().', observe: 'A new frame for add() appears with its own a and b. When it returns, the frame disappears and r receives the value.', predict: { q: 'Before you run: which variables does add() get, and what happens to them when add() returns?', a: 'add() gets its own copies a and b (and its own s). When it returns, that frame disappears and main\'s r receives the returned value.' },
        controls: [{ key: 'x', label: 'First argument', type: 'number', min: -20, max: 20, def: 4 }, { key: 'y', label: 'Second argument', type: 'number', min: -20, max: 20, def: 5 }],
        code: (v) => `${H}int add(int a, int b) {
    int s = a + b;
    return s;
}

int main(void) {
    int r = add(${v.x}, ${v.y});
    printf("%d\\n", r);
    return 0;
}`,
      },
      {
        id: 'retprint', title: 'return versus printf', so: ['1.4'], intro: 'Switch the helper between returning its result and only printing it.', observe: 'When the helper only prints, main has nothing to store — r stays 0. When it returns, the value travels back into r.', predict: { q: 'With the default setting the helper only prints 14. What will r hold when main prints “r = …”?', a: 'r stays 0. The helper printed the value but did not return it, so main has nothing to store. Switch to “returns the value” to watch it travel back into r.' },
        controls: [{ key: 'mode', label: 'Helper style', type: 'select', options: [{ value: 'return', label: 'returns the value' }, { value: 'print', label: 'only prints the value' }], def: 'print' }, { key: 'n', label: 'Argument to `twice()`', type: 'number', min: 0, max: 50, def: 7 }],
        code: (v) => v.mode === 'return' ? `${H}int twice(int x) {
    return x * 2;
}

int main(void) {
    int r = 0;
    r = twice(${v.n});
    printf("r = %d\\n", r);
    return 0;
}` : `${H}void twice(int x) {
    printf("%d\\n", x * 2);
}

int main(void) {
    int r = 0;
    twice(${v.n});
    printf("r = %d\\n", r);
    return 0;
}`,
      },
      {
        id: 'scope', title: 'Same names, separate frames', so: ['1.5'], intro: 'Both functions have a variable named count. Choose whether bump() uses its own local, a static local, or a global.', observe: 'Locals live in their own frame and vanish on return. A static or global keeps its value across calls.', predict: { q: 'Both functions have a variable named count. After the two bump() calls, what do count and last print in main?', a: '100 1. main\'s count is a separate variable, and each bump() call starts a fresh local count at 0, so the second call also returns 1. Try “static local” to see the second call return 2.' },
        controls: [{ key: 'kind', label: 'Count inside `bump()`', type: 'select', options: [{ value: 'local', label: 'local variable' }, { value: 'static', label: 'static local' }, { value: 'global', label: 'global variable' }], def: 'local' }],
        code: (v) => v.kind === 'global' ? `${H}int count = 0;

void bump(void) {
    count++;
}

int main(void) {
    bump();
    bump();
    printf("%d\\n", count);
    return 0;
}` : `${H}int bump(void) {
    ${v.kind === 'static' ? 'static ' : ''}int count = 0;
    count++;
    return count;
}

int main(void) {
    int count = 100;
    bump();
    int last = bump();
    printf("%d %d\\n", count, last);
    return 0;
}`,
      },
      {
        id: 'rec', title: 'Recursion and the base case', so: ['1.6'], intro: 'Change n and switch the base case off to see what happens without it (learn by breaking).', observe: 'Each call adds a frame. With the base case, frames return one by one. Without it, frames pile up until a stack overflow.', predict: { q: 'With n = 3, how many fact() frames are on the stack at the deepest point?', a: 'Three: fact(3), fact(2) and fact(1). fact(1) reaches the base case and returns, then the frames return one by one and the program prints 6.' },
        controls: [{ key: 'n', label: 'Value of `n`', type: 'number', min: 1, max: 6, def: 3 }, { key: 'base', label: 'Keep the base case', type: 'toggle', def: true }],
        code: (v) => `${H}int fact(int n) {
${v.base ? '    if (n <= 1) return 1;\n' : ''}    return n * fact(n - 1);
}

int main(void) {
    printf("%d\\n", fact(${v.n}));
    return 0;
}`,
      },
      {
        id: 'order', title: 'Trace the call order', so: ['1.3'], intro: 'Choose how deep the calls nest.', observe: 'The caller pauses at the call and continues after the callee returns — output order follows the stack, not the file order.', predict: { q: 'With two nested levels (a calls b), in what order are the four lines printed?', a: 'a start, b start, b end, a end. a pauses at the call to b and continues only after b returns, so the order follows the stack.' },
        controls: [{ key: 'deep', label: 'Nested levels', type: 'number', min: 1, max: 3, def: 2 }],
        code: (v) => `${H}void c(void) {
    printf("  in c\\n");
}

void b(void) {
    printf(" b start\\n");
${+v.deep >= 3 ? '    c();\n' : ''}    printf(" b end\\n");
}

void a(void) {
    printf("a start\\n");
${+v.deep >= 2 ? '    b();\n' : ''}    printf("a end\\n");
}

int main(void) {
    a();
    return 0;
}`,
      },
    ],
  },
  pointers: {
    title: 'Pointers Laboratory',
    intro: 'Aim pointers, move them through arrays, allocate and release heap blocks — and break things on purpose to see invalid memory access.',
    experiments: [
      {
        id: 'aim', title: 'Aim a pointer', so: ['3.1'], intro: 'Choose which variable p points to and what value to write through it.', observe: 'The arrow starts at p and ends at the chosen box. *p = value changes that box, not p.', predict: { q: 'p points to b and *p = 42 runs. Which variable changes, p or b? What does the first printf show?', a: 'b changes, not p: *p writes into the box p points to. The first printf shows 1 42 3.' },
        controls: [{ key: 't', label: '`p` points to', type: 'select', options: ['a', 'b', 'c'].map((x) => ({ value: x, label: x })), def: 'b' }, { key: 'val', label: 'Value written through `*p`', type: 'number', min: -99, max: 99, def: 42 }],
        code: (v) => `${H}int main(void) {
    int a = 1, b = 2, c = 3;
    int *p = &${v.t};
    *p = ${v.val};
    printf("%d %d %d\\n", a, b, c);
    printf("p holds %p, *p is %d\\n", p, *p);
    return 0;
}`,
      },
      {
        id: 'arith', title: 'Pointer arithmetic', so: ['3.2'], intro: 'Move p by k elements. The array has 4 elements: try k = 4 to step outside it.', observe: 'p + k jumps k × sizeof(int) = 4k bytes. The last valid element is a + 3.', predict: { q: 'With k = 2, which array element does q point to, and how many bytes did p + 2 move?', a: 'q points to a[2], which holds 30. p + 2 moves 2 × sizeof(int) = 8 bytes.' },
        controls: [{ key: 'k', label: 'Offset `k`', type: 'number', min: 0, max: 5, def: 2 }],
        code: (v) => `${H}int main(void) {
    int a[4] = {10, 20, 30, 40};
    int *p = a;
    int *q = p + ${v.k};
    printf("a[%d] via pointer = %d\\n", ${v.k}, *q);
    return 0;
}`,
      },
      {
        id: 'heap', title: 'Allocate and free', so: ['3.3'], intro: 'Choose how many ints to allocate, whether to free them, and whether to (wrongly) use the block after free.', observe: 'malloc creates a block in the heap that outlives the line. free releases it; using it afterwards is an error; forgetting free is a leak.', predict: { q: 'After malloc, does the heap block go away when the line finishes? What does free(a) do to it?', a: 'No. The block stays in the heap until it is freed. free(a) releases it, and the block is then shown as freed. Using it afterwards is an error, and forgetting free is a leak.' },
        controls: [{ key: 'n', label: 'Number of ints', type: 'number', min: 1, max: 6, def: 3 }, { key: 'free', label: 'Call `free()`', type: 'toggle', def: true }, { key: 'uaf', label: 'Read after free (bug)', type: 'toggle', def: false }],
        code: (v) => `${HM}int main(void) {
    int n = ${v.n};
    int *a = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) a[i] = (i + 1) * 10;
    printf("last = %d\\n", a[n - 1]);
${v.free ? '    free(a);\n' : ''}${v.uaf ? '    printf("after free: %d\\n", a[0]);\n' : ''}    return 0;
}`,
      },
      {
        id: 'dbl', title: 'Pointer to a pointer', so: ['3.4'], intro: 'Choose whether retarget() receives the pointer (int *) or its address (int **).', observe: 'With int *, the function only changes its own copy of the pointer. With int **, *pp is the caller’s pointer, so it really moves.', predict: { q: 'retarget(p) sets p = &y inside the function. After it returns, does main\'s p point to x or to y?', a: 'Still to x, so main prints 1. With int *p the function only changes its own copy of the pointer. With int **pp, *pp = &y moves main\'s pointer and main prints 99.' },
        controls: [{ key: 'mode', label: 'Parameter type', type: 'select', options: [{ value: 'single', label: 'int *p (copy of pointer)' }, { value: 'double', label: 'int **pp (address of pointer)' }], def: 'single' }],
        code: (v) => v.mode === 'double' ? `${H}int y = 99;

void retarget(int **pp) {
    *pp = &y;
}

int main(void) {
    int x = 1;
    int *p = &x;
    retarget(&p);
    printf("%d\\n", *p);
    return 0;
}` : `${H}int y = 99;

void retarget(int *p) {
    p = &y;
}

int main(void) {
    int x = 1;
    int *p = &x;
    retarget(p);
    printf("%d\\n", *p);
    return 0;
}`,
      },
      {
        id: 'break', title: 'Break it: pointer faults', so: ['3.5'], intro: 'Pick a fault and watch how CForge detects it.', observe: 'Each fault has a different cause: no address yet, NULL, a dead frame, or a block released twice.', predict: { q: 'The pointer p is declared but never given an address, and then *p = 8 runs. What do you expect to happen?', a: 'CForge stops the program: p has no address yet, so writing through it is invalid. Try NULL, dangling and double free to see that each cause is detected differently.' },
        controls: [{ key: 'f', label: 'Fault to try', type: 'select', options: [{ value: 'none', label: 'no fault' }, { value: 'uninit', label: 'uninitialized pointer' }, { value: 'null', label: 'NULL dereference' }, { value: 'dangling', label: 'dangling pointer (dead frame)' }, { value: 'double', label: 'double free' }], def: 'uninit' }],
        code: (v) => {
          if (v.f === 'dangling') return `${H}int *make(void) {
    int local = 5;
    return &local;
}

int main(void) {
    int *p = make();
    printf("%d\\n", *p);
    return 0;
}`
          if (v.f === 'double') return `${HM}int main(void) {
    int *p = malloc(sizeof(int));
    *p = 3;
    free(p);
    free(p);
    return 0;
}`
          return `${H}int main(void) {
    int value = 7;
    int *p${v.f === 'uninit' ? '' : v.f === 'null' ? ' = NULL' : ' = &value'};
    *p = 8;
    printf("%d\\n", value);
    return 0;
}`
        },
      },
    ],
  },
  params: {
    title: 'Parameter Passing Laboratory',
    intro: 'Compare copies with addresses, pass arrays, structs and callbacks, and see exactly which box a function can change.',
    experiments: [
      {
        id: 'value', title: 'Copies stay in the function', so: ['2.1'], intro: 'doubleIt() doubles its parameter. Choose whether it only changes its copy or returns the new value, and whether the parameter has the same name as main’s variable.', observe: 'The call copies main’s value into a new box in doubleIt’s frame. Changing that box never reaches main, even when the names match. To give main a new value, return it and store it.', predict: { q: 'doubleIt() doubles its parameter, which even has the same name as main’s score, and prints “inside: 14”. What does main print after the call?', a: 'main: 7. The parameter is a separate box in doubleIt’s frame, a copy of main’s score, even with the same name. Doubling it changes only the copy, which disappears when doubleIt returns. Choose “returns the new value” to see main store 14.' },
        controls: [
          { key: 'mode', label: 'What `doubleIt()` does', type: 'select', options: [{ value: 'copy', label: 'changes its copy' }, { value: 'return', label: 'returns the new value' }], def: 'copy' },
          { key: 'same', label: 'Parameter named `score`, like `main`’s variable', type: 'toggle', def: true },
          { key: 'v', label: 'Starting score', type: 'number', min: 0, max: 100, def: 7 },
        ],
        code: (v) => {
          const p = v.same ? 'score' : 'x'
          return v.mode === 'return' ? `${H}int doubleIt(int ${p}) {
    ${p} = ${p} * 2;
    printf("inside: %d\\n", ${p});
    return ${p};
}

int main(void) {
    int score = ${v.v};
    score = doubleIt(score);
    printf("main: %d\\n", score);
    return 0;
}` : `${H}void doubleIt(int ${p}) {
    ${p} = ${p} * 2;
    printf("inside: %d\\n", ${p});
}

int main(void) {
    int score = ${v.v};
    doubleIt(score);
    printf("main: %d\\n", score);
    return 0;
}`
        },
      },
      {
        id: 'copy', title: 'Copy or address?', so: ['2.2'], intro: 'Switch addTen between receiving a copy (int) and an address (int *).', observe: 'With int, the parameter is a separate box: score in main stays the same. With int *, the arrow reaches main’s box and *p changes it.', predict: { q: 'addTen receives a copy of score. What does main print?', a: '50. The parameter x is a separate box, so changing it does not change score. With int *p the arrow reaches main\'s box and main prints 60.' },
        controls: [{ key: 'mode', label: 'Parameter type', type: 'select', options: [{ value: 'value', label: 'int x (copy)' }, { value: 'addr', label: 'int *p (address)' }], def: 'value' }, { key: 'v', label: 'Starting score', type: 'number', min: 0, max: 100, def: 50 }],
        code: (v) => v.mode === 'addr' ? `${H}void addTen(int *p) {
    *p = *p + 10;
}

int main(void) {
    int score = ${v.v};
    addTen(&score);
    printf("%d\\n", score);
    return 0;
}` : `${H}void addTen(int x) {
    x = x + 10;
}

int main(void) {
    int score = ${v.v};
    addTen(score);
    printf("%d\\n", score);
    return 0;
}`,
      },
      {
        id: 'arr', title: 'Arrays travel as addresses', so: ['2.4'], intro: 'Choose whether the function changes an element, and compare sizeof inside and outside.', observe: 'The parameter is a pointer to nums[0]. Changes stay, and sizeof(a) inside is the pointer size (8).', predict: { q: 'Inside use(), what does sizeof(a) print: the size of the whole array, or something else? And does nums[0] change?', a: 'It prints 8, the size of a pointer, because an array parameter is a pointer to nums[0]. Since it is an address, a[0] = 0 changes the caller\'s array and main prints 0 6 7.' },
        controls: [{ key: 'w', label: 'Function writes `a[0]`', type: 'toggle', def: true }],
        code: (v) => `${H}void use(int a[], int n) {
    int size = sizeof(a);
    printf("inside: sizeof(a) = %d, n = %d\\n", size, n);
${v.w ? '    a[0] = 0;\n' : ''}}

int main(void) {
    int nums[3] = {5, 6, 7};
    int size = sizeof(nums);
    printf("outside: sizeof(nums) = %d\\n", size);
    use(nums, 3);
    printf("%d %d %d\\n", nums[0], nums[1], nums[2]);
    return 0;
}`,
      },
      {
        id: 'struct', title: 'Struct copy or struct pointer', so: ['2.5'], intro: 'Pass the struct itself or its address.', observe: 'By value, the whole struct is copied into the new frame. With a pointer, p->x reaches the caller’s struct.', predict: { q: 'moveRight receives Point p by value and adds 5 to p.x. What do a.x and a.y show in main?', a: '1 2. The whole struct was copied into the new frame, so main\'s a is unchanged. With Point *p, p->x reaches a and main prints 6 2.' },
        controls: [{ key: 'mode', label: 'Pass the struct as', type: 'select', options: [{ value: 'value', label: 'Point p (copy)' }, { value: 'ptr', label: 'Point *p (address)' }], def: 'value' }],
        code: (v) => `${H}typedef struct {
    int x;
    int y;
} Point;

${v.mode === 'ptr' ? 'void moveRight(Point *p) {\n    p->x = p->x + 5;\n}' : 'void moveRight(Point p) {\n    p.x = p.x + 5;\n}'}

int main(void) {
    Point a = {1, 2};
    moveRight(${v.mode === 'ptr' ? '&a' : 'a'});
    printf("%d %d\\n", a.x, a.y);
    return 0;
}`,
      },
      {
        id: 'const', title: 'const keeps data read-only', so: ['2.3'], intro: 'Mark the parameter const and try writing through it.', observe: 'const int *p allows reading *p but turns writes into compile errors — the caller’s data is protected.', predict: { q: 'The parameter is const int * and the function writes *p = 0. What will happen when you run it?', a: 'A compile error. const int *p allows reading *p but turns writes into compile errors, so the caller\'s data is protected. Turn off “function writes *p” to see the program run.' },
        controls: [{ key: 'c', label: 'Parameter is `const`', type: 'toggle', def: true }, { key: 'w', label: 'Function writes `*p`', type: 'toggle', def: true }],
        code: (v) => `${H}int peek(${v.c ? 'const ' : ''}int *p) {
${v.w ? '    *p = 0;\n' : ''}    return *p + 1;
}

int main(void) {
    int secret = 41;
    printf("%d\\n", peek(&secret));
    printf("%d\\n", secret);
    return 0;
}`,
      },
      {
        id: 'cb', title: 'Callbacks', so: ['2.6'], intro: 'Choose which function to pass to apply().', observe: 'apply receives the address of a function and calls it. The same apply works with any matching function.', predict: { q: 'apply(square, 3): what does f hold inside apply, and what does main print?', a: 'f holds the address of square, and apply calls it, so main prints 9. The same apply works with negate (-3) or twice (6).' },
        controls: [{ key: 'f', label: 'Function passed to `apply()`', type: 'select', options: [{ value: 'square', label: 'square' }, { value: 'negate', label: 'negate' }, { value: 'twice', label: 'twice' }], def: 'square' }, { key: 'v', label: 'Value passed to `apply()`', type: 'number', min: -9, max: 9, def: 3 }],
        code: (v) => `${H}int square(int x) {
    return x * x;
}

int negate(int x) {
    return -x;
}

int twice(int x) {
    return 2 * x;
}

int apply(int (*f)(int), int v) {
    return f(v);
}

int main(void) {
    printf("%d\\n", apply(${v.f}, ${v.v}));
    return 0;
}`,
      },
    ],
  },
}
