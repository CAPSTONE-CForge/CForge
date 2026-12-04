import { build, must, not, noLeak, type Spec } from '../dsl'

const P31: Spec[] = [
  { d: 'e', k: 'trace', t: 'Address and Value', s: 'A pointer is aimed at a score and used to change it.', task: 'Predict the output.', ref: `
#include <stdio.h>

int main(void) {
    int score = 40;
    int *p = &score;
    *p = 75;
    printf("%d\\n", score);
    printf("%d\\n", *p + 1);
    return 0;
}` },
  { d: 'e', k: 'trace', t: 'Moving the Arrow', s: 'One pointer is re-aimed between two variables.', task: 'Predict the output.', ref: `
#include <stdio.h>

int main(void) {
    int a = 1, b = 2;
    int *p = &a;
    *p = 10;
    p = &b;
    *p = 20;
    printf("%d %d\\n", a, b);
    return 0;
}` },
  { d: 'e', t: 'Set to Zero Through a Pointer', s: 'A reset button clears a counter through its address.', task: 'Complete reset so the value p points to becomes 0.', ref: `
void reset(int *p) {
    *p = 0;
}`, tests: ['int c = 99;\nreset(&c);\nprintf("%d\\n", c);', 'int d = -4;\nreset(&d);\nprintf("%d\\n", d);'], checks: [must('\\*\\s*p\\s*=', 'Assign to *p (the value), not to p (the address).', 'M_DEREF_MISSING')] },
  { d: 'e', t: 'Read Through a Pointer', s: 'A dashboard reads a sensor value through its address.', task: 'Complete readValue so it returns the value p points to.', ref: `
int readValue(int *p) {
    return *p;
}`, tests: ['int t = 31;\nprintf("%d\\n", readValue(&t));', 'int u = -2;\nprintf("%d\\n", readValue(&u) * 2);'] },
  { d: 'e', t: 'Declare and Aim a Pointer', s: 'Practise declaring a pointer in main.', task: 'In main: declare int *ptr that points to level, use ptr (not level) to set the value to 5, then keep the printf.', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    int level = 1;
    // declare ptr here and change level through it

    printf("%d\\n", level);
    return 0;
}`, ref: `
#include <stdio.h>
int main(void) {
    int level = 1;
    int *ptr = &level;
    *ptr = 5;
    printf("%d\\n", level);
    return 0;
}`, checks: [must('int\\s*\\*\\s*ptr\\s*=\\s*&\\s*level', 'Declare ptr and initialize it with &level.', 'M_ADDR_MISSING'), must('\\*\\s*ptr\\s*=\\s*5', 'Change the value through ptr: *ptr = 5;', 'M_DEREF_MISSING')] },
  { d: 'm', t: 'Add Through a Pointer', s: 'A wallet adds money to a balance held elsewhere.', task: 'Write addTo so the value p points to increases by amount.', ref: `
void addTo(int *p, int amount) {
    *p = *p + amount;
}`, tests: ['int w = 100;\naddTo(&w, 25);\nprintf("%d\\n", w);', 'int w = 0;\naddTo(&w, -5);\naddTo(&w, 10);\nprintf("%d\\n", w);', 'int w = 7;\naddTo(&w, 0);\nprintf("%d\\n", w);'] },
  { d: 'm', k: 'fix', t: 'Pointer or Value?', s: 'setMax should put the larger number into *out, but it does not compile.', task: 'Fix the assignment inside setMax.', starter: `void setMax(int *out, int a, int b) {
    if (a > b) out = a;
    else out = b;
}`, ref: `
void setMax(int *out, int a, int b) {
    if (a > b) *out = a;
    else *out = b;
}`, tests: ['int m = 0;\nsetMax(&m, 3, 8);\nprintf("%d\\n", m);', 'int m = 0;\nsetMax(&m, -1, -9);\nprintf("%d\\n", m);', 'int m = 5;\nsetMax(&m, 2, 2);\nprintf("%d\\n", m);'] },
  { d: 'm', k: 'fix', t: 'Uninitialized Pointer', s: 'A thermometer program crashes on the first line that uses the pointer.', task: 'Make p point at temp before it is used.', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    int temp = 20;
    int *p;
    *p = 25;
    printf("%d\\n", temp);
    return 0;
}`, ref: `
#include <stdio.h>
int main(void) {
    int temp = 20;
    int *p = &temp;
    *p = 25;
    printf("%d\\n", temp);
    return 0;
}` },
  { d: 'm', t: 'Safe Read with NULL', s: 'A profile may have no age set (NULL).', task: 'Write safeRead: return -1 if p is NULL, otherwise the value it points to.', ref: `
int safeRead(int *p) {
    if (p == NULL) return -1;
    return *p;
}`, tests: ['int a = 21;\nprintf("%d\\n", safeRead(&a));', 'printf("%d\\n", safeRead(NULL));', 'int z = 0;\nprintf("%d\\n", safeRead(&z));'], checks: [must('NULL|!\\s*p|p\\s*==\\s*0', 'Check for NULL before dereferencing.', 'M_NULL_DEREF')] },
  { d: 'm', t: 'Double the Pointed Value', s: 'A bonus doubles a stored score and returns the old one.', task: 'Write int doubleIt(int *p): doubles *p and returns the value before doubling.', ref: `
int doubleIt(int *p) {
    int old = *p;
    *p = old * 2;
    return old;
}`, tests: ['int s = 6;\nint o = doubleIt(&s);\nprintf("%d %d\\n", o, s);', 'int s = -3;\nprintf("%d\\n", doubleIt(&s));\nprintf("%d\\n", s);', 'int s = 0;\ndoubleIt(&s);\nprintf("%d\\n", s);'] },
  { d: 'h', t: 'Pointer to the Larger', s: 'A comparison tool returns which variable is larger — not its value.', task: 'Write int *larger(int *a, int *b) returning the pointer to the larger value (a if equal).', ref: `
int *larger(int *a, int *b) {
    if (*b > *a) return b;
    return a;
}`, tests: ['int x = 3, y = 9;\n*larger(&x, &y) = 0;\nprintf("%d %d\\n", x, y);', 'int x = 5, y = 5;\nint *p = larger(&x, &y);\nprintf("%d\\n", p == &x);', 'int x = 10, y = -1;\nprintf("%d\\n", *larger(&x, &y));'] },
  { d: 'h', t: 'Increment Three Counters', s: 'A turnstile system updates three counters at once.', task: 'Write void incAll(int *a, int *b, int *c) that adds 1 to each pointed value. Skip any pointer that is NULL.', ref: `
void incAll(int *a, int *b, int *c) {
    if (a) (*a)++;
    if (b) (*b)++;
    if (c) (*c)++;
}`, tests: ['int x = 1, y = 2, z = 3;\nincAll(&x, &y, &z);\nprintf("%d %d %d\\n", x, y, z);', 'int x = 0;\nincAll(&x, NULL, &x);\nprintf("%d\\n", x);', 'incAll(NULL, NULL, NULL);\nprintf("ok\\n");'] },
  { d: 'h', t: 'Count Valid Pointers', s: 'A form checks how many fields were filled in (non-NULL).', task: 'Write int countSet(int *a, int *b, int *c) returning how many are not NULL.', ref: `
int countSet(int *a, int *b, int *c) {
    int n = 0;
    if (a != NULL) n++;
    if (b != NULL) n++;
    if (c != NULL) n++;
    return n;
}`, tests: ['int x = 1;\nprintf("%d\\n", countSet(&x, NULL, &x));', 'printf("%d\\n", countSet(NULL, NULL, NULL));', 'int a = 0, b = 0, c = 0;\nprintf("%d\\n", countSet(&a, &b, &c));'] },
  { d: 'h', t: 'Capitalize Through a char Pointer', s: 'A name editor capitalizes one letter in place.', task: "Write void capitalize(char *c): if *c is a lowercase letter, change it to uppercase.", ref: `
void capitalize(char *c) {
    if (*c >= 'a' && *c <= 'z') *c = *c - 32;
}`, tests: ["char ch = 'k';\ncapitalize(&ch);\nprintf(\"%c\\n\", ch);", "char name[] = \"ana\";\ncapitalize(&name[0]);\nprintf(\"%s\\n\", name);", "char d = '7';\ncapitalize(&d);\nprintf(\"%c\\n\", d);"] },
  { d: 'h', t: 'Pick Through a Flag', s: 'A settings menu returns a pointer to one of two prices.', task: 'Write double *pick(double *x, double *y, int first) returning x when first is non-zero, else y.', ref: `
double *pick(double *x, double *y, int first) {
    if (first) return x;
    return y;
}`, tests: ['double a = 1.5, b = 2.5;\n*pick(&a, &b, 0) += 1.0;\nprintf("%.1f %.1f\\n", a, b);', 'double a = 9.0, b = 0.0;\nprintf("%.1f\\n", *pick(&a, &b, 1));', 'double a = 1.0, b = 2.0;\nprintf("%d\\n", pick(&a, &b, 0) == &b);'] },
]

const P32: Spec[] = [
  { d: 'e', k: 'trace', t: 'Array Through a Pointer', s: 'A pointer walks a small array.', task: 'Predict the output.', ref: `
#include <stdio.h>

int main(void) {
    int a[4] = {10, 20, 30, 40};
    int *p = a;
    printf("%d\\n", *(p + 2));
    p++;
    printf("%d\\n", *p);
    printf("%d\\n", p[2]);
    return 0;
}` },
  { d: 'e', k: 'trace', t: 'Pointer Steps', s: 'A loop moves a pointer instead of using an index.', task: 'Predict the output.', ref: `
#include <stdio.h>

int main(void) {
    int a[3] = {5, 6, 7};
    int sum = 0;
    for (int *p = a; p < a + 3; p++) {
        sum += *p;
    }
    printf("%d\\n", sum);
    return 0;
}` },
  { d: 'e', t: 'Sum with a Pointer', s: 'A sales tracker totals a week of sales.', task: 'Complete sumPtr using pointer arithmetic (*(a + i) or a moving pointer).', ref: `
int sumPtr(int *a, int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += *(a + i);
    return s;
}`, tests: ['int a[] = {1, 2, 3};\nprintf("%d\\n", sumPtr(a, 3));', 'int b[] = {100};\nprintf("%d\\n", sumPtr(b, 1));'], checks: [must('\\*\\s*\\(|\\*\\s*\\w+\\s*\\+\\+|\\*\\s*p\\b', 'Use pointer arithmetic such as *(a + i).', 'M_PTR_ARITH')] },
  { d: 'e', t: 'Last Element', s: 'A queue shows its last item.', task: 'Complete last so it returns the last element using *(a + n - 1).', ref: `
int last(int *a, int n) {
    return *(a + n - 1);
}`, tests: ['int a[] = {4, 8, 15};\nprintf("%d\\n", last(a, 3));', 'int b[] = {42};\nprintf("%d\\n", last(b, 1));'] },
  { d: 'e', t: 'Count Zeros', s: 'A quality checker counts zero readings.', task: 'Complete countZeros by moving a pointer through the array.', ref: `
int countZeros(int *a, int n) {
    int c = 0;
    for (int *p = a; p < a + n; p++) {
        if (*p == 0) c++;
    }
    return c;
}`, tests: ['int a[] = {0, 3, 0, 0, 1};\nprintf("%d\\n", countZeros(a, 5));', 'int b[] = {1, 2};\nprintf("%d\\n", countZeros(b, 2));'] },
  { d: 'm', t: 'Maximum by Pointer', s: 'A heat map finds the hottest reading.', task: 'Write int maxPtr(int *a, int n) using pointer arithmetic.', ref: `
int maxPtr(int *a, int n) {
    int m = *a;
    for (int *p = a + 1; p < a + n; p++) {
        if (*p > m) m = *p;
    }
    return m;
}`, tests: ['int a[] = {3, 11, 7};\nprintf("%d\\n", maxPtr(a, 3));', 'int b[] = {-5, -2, -9};\nprintf("%d\\n", maxPtr(b, 3));', 'int c[] = {8};\nprintf("%d\\n", maxPtr(c, 1));'] },
  { d: 'm', t: 'Fill an Array', s: 'A game board resets every cell.', task: 'Write void fill(int *a, int n, int v) setting every element to v using a pointer.', ref: `
void fill(int *a, int n, int v) {
    for (int *p = a; p < a + n; p++) *p = v;
}`, tests: ['int a[4];\nfill(a, 4, 7);\nprintf("%d %d\\n", a[0], a[3]);', 'int b[3] = {1, 2, 3};\nfill(b, 2, 0);\nprintf("%d %d %d\\n", b[0], b[1], b[2]);', 'int c[1];\nfill(c, 1, -1);\nprintf("%d\\n", c[0]);'] },
  { d: 'm', k: 'fix', t: 'One Step Too Far', s: 'A printer loop reads past the end of the array.', task: 'Fix the loop condition.', starter: `int sumAll(int *a, int n) {
    int s = 0;
    for (int *p = a; p <= a + n; p++) s += *p;
    return s;
}`, ref: `
int sumAll(int *a, int n) {
    int s = 0;
    for (int *p = a; p < a + n; p++) s += *p;
    return s;
}`, tests: ['int a[] = {1, 2, 3};\nprintf("%d\\n", sumAll(a, 3));', 'int b[] = {9};\nprintf("%d\\n", sumAll(b, 1));', 'int c[] = {5, 5};\nprintf("%d\\n", sumAll(c, 2));'] },
  { d: 'm', t: 'Count a Character', s: 'A chat filter counts how many times a character appears.', task: 'Write int countChar(const char *s, char c) walking the string with a pointer until \\0.', ref: `
int countChar(const char *s, char c) {
    int n = 0;
    for (const char *p = s; *p != '\\0'; p++) {
        if (*p == c) n++;
    }
    return n;
}`, tests: ["printf(\"%d\\n\", countChar(\"banana\", 'a'));", "printf(\"%d\\n\", countChar(\"\", 'x'));", "printf(\"%d\\n\", countChar(\"hello\", 'l'));"] },
  { d: 'm', k: 'fix', t: 'Value Plus One, or Next Element?', s: 'A function should return the element after the first one.', task: 'Fix the expression so it returns the second element.', starter: `int second(int *a) {
    return *a + 1;
}`, ref: `
int second(int *a) {
    return *(a + 1);
}`, tests: ['int a[] = {10, 20, 30};\nprintf("%d\\n", second(a));', 'int b[] = {5, 5};\nprintf("%d\\n", second(b));', 'int c[] = {0, -7};\nprintf("%d\\n", second(c));'] },
  { d: 'h', t: 'Reverse in Place', s: 'A playlist is reversed without a second array.', task: 'Write void reverse(int *a, int n) using two pointers moving toward each other.', ref: `
void reverse(int *a, int n) {
    int *lo = a;
    int *hi = a + n - 1;
    while (lo < hi) {
        int t = *lo;
        *lo = *hi;
        *hi = t;
        lo++;
        hi--;
    }
}`, tests: ['int a[] = {1, 2, 3, 4};\nreverse(a, 4);\nprintf("%d %d %d %d\\n", a[0], a[1], a[2], a[3]);', 'int b[] = {7};\nreverse(b, 1);\nprintf("%d\\n", b[0]);', 'int c[] = {1, 2, 3};\nreverse(c, 3);\nprintf("%d %d %d\\n", c[0], c[1], c[2]);'] },
  { d: 'h', t: 'Find the First Match', s: 'A search returns where a value is, or NULL.', task: 'Write int *findFirst(int *a, int n, int target) returning a pointer to the first match or NULL.', ref: `
int *findFirst(int *a, int n, int target) {
    for (int *p = a; p < a + n; p++) {
        if (*p == target) return p;
    }
    return NULL;
}`, tests: ['int a[] = {4, 9, 9};\nint *p = findFirst(a, 3, 9);\nint at = p - a;\nprintf("%d\\n", at);', 'int b[] = {1, 2};\nprintf("%d\\n", findFirst(b, 2, 5) == NULL);', 'int c[] = {3, 3};\n*findFirst(c, 2, 3) = 0;\nprintf("%d %d\\n", c[0], c[1]);'] },
  { d: 'h', t: 'String Length by Pointer Difference', s: 'Re-implement strlen.', task: 'Write int myStrlen(const char *s) using a moving pointer and pointer subtraction (no strlen).', ref: `
int myStrlen(const char *s) {
    const char *p = s;
    while (*p) p++;
    return p - s;
}`, tests: ['printf("%d\\n", myStrlen("hello"));', 'printf("%d\\n", myStrlen(""));', 'printf("%d\\n", myStrlen("pointer arithmetic"));'], checks: [not('strlen\\s*\\(', 'Do not call strlen.')] },
  { d: 'h', t: 'Copy an Array', s: 'A backup copies sensor data.', task: 'Write void copyArr(int *dst, const int *src, int n) using pointers.', ref: `
void copyArr(int *dst, const int *src, int n) {
    for (int i = 0; i < n; i++) *(dst + i) = *(src + i);
}`, tests: ['int a[] = {1, 2, 3};\nint b[3];\ncopyArr(b, a, 3);\nprintf("%d %d %d\\n", b[0], b[1], b[2]);', 'int a[] = {9, 8};\nint b[2] = {0, 0};\ncopyArr(b, a, 1);\nprintf("%d %d\\n", b[0], b[1]);'] },
  { d: 'h', t: 'Is It Sorted?', s: 'A leaderboard checks if scores are in non-decreasing order.', task: 'Write int isSorted(int *a, int n) comparing neighbours with pointers.', ref: `
int isSorted(int *a, int n) {
    for (int *p = a; p < a + n - 1; p++) {
        if (*p > *(p + 1)) return 0;
    }
    return 1;
}`, tests: ['int a[] = {1, 2, 2, 5};\nprintf("%d\\n", isSorted(a, 4));', 'int b[] = {3, 1};\nprintf("%d\\n", isSorted(b, 2));', 'int c[] = {7};\nprintf("%d\\n", isSorted(c, 1));'] },
]

const P33: Spec[] = [
  { d: 'e', k: 'trace', t: 'Heap Block Life Cycle', s: 'Memory is reserved, used and released.', task: 'Predict the output.', ref: `
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *a = malloc(3 * sizeof(int));
    a[0] = 4;
    a[1] = a[0] * 2;
    a[2] = a[1] + 1;
    printf("%d %d %d\\n", a[0], a[1], a[2]);
    free(a);
    printf("freed\\n");
    return 0;
}` },
  { d: 'e', t: 'Allocate n Integers', s: 'A survey stores n answers on the heap.', task: 'Complete makeArray so it returns a block big enough for n ints (use sizeof).', ref: `
int *makeArray(int n) {
    return malloc(n * sizeof(int));
}`, tests: ['int *a = makeArray(3);\na[0] = 1; a[1] = 2; a[2] = 3;\nprintf("%d\\n", a[0] + a[1] + a[2]);\nfree(a);', 'int *a = makeArray(5);\nfor (int i = 0; i < 5; i++) a[i] = i;\nprintf("%d\\n", a[4]);\nfree(a);'], checks: [must('sizeof', 'Multiply by sizeof(int): malloc counts bytes.', 'M_SIZEOF_MALLOC')] },
  { d: 'e', t: 'Do Not Forget free', s: 'A report builder leaks memory.', task: 'Add the missing free so the program has no leak.', mode: 'program', starter: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *marks = malloc(2 * sizeof(int));
    marks[0] = 90;
    marks[1] = 80;
    printf("%d\\n", marks[0] + marks[1]);
    return 0;
}`, ref: `
#include <stdio.h>
#include <stdlib.h>
int main(void) {
    int *marks = malloc(2 * sizeof(int));
    marks[0] = 90;
    marks[1] = 80;
    printf("%d\\n", marks[0] + marks[1]);
    free(marks);
    return 0;
}`, checks: [noLeak()] },
  { d: 'e', k: 'trace', t: 'calloc Starts at Zero', s: 'calloc and malloc differ in one important way.', task: 'Predict the output.', ref: `
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *c = calloc(3, sizeof(int));
    c[1] = 5;
    printf("%d %d %d\\n", c[0], c[1], c[2]);
    free(c);
    return 0;
}` },
  { d: 'e', t: 'Check for NULL', s: 'A large allocation may fail.', task: 'Complete tryAlloc: allocate n ints; if malloc returns NULL return 0, otherwise free the block and return 1.', ref: `
int tryAlloc(int n) {
    int *p = malloc(n * sizeof(int));
    if (p == NULL) return 0;
    free(p);
    return 1;
}`, tests: ['printf("%d\\n", tryAlloc(10));', 'printf("%d\\n", tryAlloc(100000));'], checks: [must('NULL|!\\s*p', 'Check if malloc returned NULL.', 'M_NULL_DEREF'), noLeak()] },
  { d: 'm', t: 'Range on the Heap', s: 'A calendar builds the list of days between two dates.', task: 'Write int *range(int a, int b) returning a heap array holding a, a+1, ..., b (b ≥ a).', ref: `
int *range(int a, int b) {
    int n = b - a + 1;
    int *r = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) r[i] = a + i;
    return r;
}`, tests: ['int *r = range(3, 6);\nprintf("%d %d\\n", r[0], r[3]);\nfree(r);', 'int *r = range(5, 5);\nprintf("%d\\n", r[0]);\nfree(r);', 'int *r = range(-2, 2);\nint s = 0;\nfor (int i = 0; i < 5; i++) s += r[i];\nprintf("%d\\n", s);\nfree(r);'], checks: [must('sizeof', 'Use sizeof(int) in the malloc size.', 'M_SIZEOF_MALLOC')] },
  { d: 'm', t: 'Duplicate a String', s: 'A note app copies a title into its own memory.', task: 'Write char *dupStr(const char *s) returning a heap copy (remember the \\0).', ref: `
char *dupStr(const char *s) {
    int n = strlen(s);
    char *d = malloc(n + 1);
    strcpy(d, s);
    return d;
}`, tests: ['char *d = dupStr("hi");\nprintf("%s\\n", d);\nfree(d);', 'char *d = dupStr("");\nprintf("[%s]\\n", d);\nfree(d);', 'char *d = dupStr("memory");\nd[0] = \'M\';\nprintf("%s\\n", d);\nfree(d);'] },
  { d: 'm', k: 'fix', t: 'Bytes, Not Elements', s: 'A score table crashes when writing the second score.', task: 'Fix the malloc size.', starter: `int *scores(int n) {
    int *s = malloc(n);
    for (int i = 0; i < n; i++) s[i] = 0;
    return s;
}`, ref: `
int *scores(int n) {
    int *s = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) s[i] = 0;
    return s;
}`, tests: ['int *s = scores(4);\ns[3] = 7;\nprintf("%d %d\\n", s[0], s[3]);\nfree(s);', 'int *s = scores(1);\nprintf("%d\\n", s[0]);\nfree(s);', 'int *s = scores(10);\nprintf("%d\\n", s[9]);\nfree(s);'] },
  { d: 'm', k: 'fix', t: 'Used After free', s: 'A cleanup step frees the buffer too early.', task: 'Move the free so the value is read first and the function still frees the block.', starter: `int sumAndFree(int *a, int n) {
    free(a);
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    return s;
}`, ref: `
int sumAndFree(int *a, int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    free(a);
    return s;
}`, tests: ['int *a = malloc(3 * sizeof(int));\na[0] = 1; a[1] = 2; a[2] = 3;\nprintf("%d\\n", sumAndFree(a, 3));', 'int *a = malloc(sizeof(int));\na[0] = 9;\nprintf("%d\\n", sumAndFree(a, 1));'], checks: [noLeak()] },
  { d: 'm', t: 'Grow an Array', s: 'A shopping list needs more slots.', task: 'Write int *grow(int *a, int oldN, int newN) using realloc; new slots must be set to 0.', ref: `
int *grow(int *a, int oldN, int newN) {
    int *b = realloc(a, newN * sizeof(int));
    for (int i = oldN; i < newN; i++) b[i] = 0;
    return b;
}`, tests: ['int *a = malloc(2 * sizeof(int));\na[0] = 5; a[1] = 6;\na = grow(a, 2, 4);\nprintf("%d %d %d %d\\n", a[0], a[1], a[2], a[3]);\nfree(a);', 'int *a = malloc(sizeof(int));\na[0] = 1;\na = grow(a, 1, 1);\nprintf("%d\\n", a[0]);\nfree(a);'] },
  { d: 'h', t: 'Average Pipeline', s: 'A lab instrument copies readings to the heap, averages them and cleans up.', task: 'Write double heapAverage(const int *src, int n): copy src into a new heap block, compute the average from the copy, free it, and return the average.', ref: `
double heapAverage(const int *src, int n) {
    int *copy = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) copy[i] = src[i];
    int s = 0;
    for (int i = 0; i < n; i++) s += copy[i];
    free(copy);
    return 1.0 * s / n;
}`, tests: ['int a[] = {2, 4, 9};\nprintf("%.2f\\n", heapAverage(a, 3));', 'int b[] = {7};\nprintf("%.2f\\n", heapAverage(b, 1));', 'int c[] = {1, 2, 3, 4};\nprintf("%.2f\\n", heapAverage(c, 4));'], checks: [must('malloc|calloc', 'Copy the data into a heap block first.'), noLeak()] },
  { d: 'h', t: 'Filter Even Numbers', s: 'A filter returns only the even numbers in a new array.', task: 'Write int *filterEven(const int *a, int n, int *outCount): returns a heap array with the even values in order and stores how many in *outCount.', ref: `
int *filterEven(const int *a, int n, int *outCount) {
    int c = 0;
    for (int i = 0; i < n; i++) if (a[i] % 2 == 0) c++;
    int size = c;
    if (size < 1) size = 1;
    int *r = malloc(size * sizeof(int));
    int k = 0;
    for (int i = 0; i < n; i++) if (a[i] % 2 == 0) r[k++] = a[i];
    *outCount = c;
    return r;
}`, tests: ['int a[] = {1, 2, 3, 4, 6};\nint c;\nint *e = filterEven(a, 5, &c);\nprintf("%d: %d %d %d\\n", c, e[0], e[1], e[2]);\nfree(e);', 'int a[] = {1, 3};\nint c = 99;\nint *e = filterEven(a, 2, &c);\nprintf("%d\\n", c);\nfree(e);', 'int a[] = {8};\nint c;\nint *e = filterEven(a, 1, &c);\nprintf("%d %d\\n", c, e[0]);\nfree(e);'] },
  { d: 'h', t: 'Repeat a Character', s: 'A text banner builds a line of repeated characters.', task: "Write char *repeatChar(char c, int n) returning a heap string of n copies of c.", ref: `
char *repeatChar(char c, int n) {
    char *s = malloc(n + 1);
    for (int i = 0; i < n; i++) s[i] = c;
    s[n] = '\\0';
    return s;
}`, tests: ["char *s = repeatChar('*', 5);\nprintf(\"%s\\n\", s);\nfree(s);", "char *s = repeatChar('a', 0);\nprintf(\"[%s]\\n\", s);\nfree(s);", "char *s = repeatChar('-', 3);\nint len = strlen(s);\nprintf(\"%s|%d\\n\", s, len);\nfree(s);"] },
  { d: 'h', t: 'Join Two Arrays', s: 'A merger joins two class lists.', task: 'Write int *concat(const int *a, int na, const int *b, int nb) returning a new heap array with a followed by b.', ref: `
int *concat(const int *a, int na, const int *b, int nb) {
    int *r = malloc((na + nb) * sizeof(int));
    for (int i = 0; i < na; i++) r[i] = a[i];
    for (int i = 0; i < nb; i++) r[na + i] = b[i];
    return r;
}`, tests: ['int a[] = {1, 2};\nint b[] = {3};\nint *r = concat(a, 2, b, 1);\nprintf("%d %d %d\\n", r[0], r[1], r[2]);\nfree(r);', 'int a[] = {5};\nint b[] = {6, 7, 8};\nint *r = concat(a, 1, b, 3);\nprintf("%d\\n", r[3]);\nfree(r);'] },
  { d: 'h', t: 'Count Unique with a Scratch Buffer', s: 'An attendance tool counts unique IDs using a temporary heap buffer.', task: 'Write int countUnique(const int *a, int n): use a heap buffer to store values seen so far, count unique values, free the buffer, return the count.', ref: `
int countUnique(const int *a, int n) {
    int size = n;
    if (size < 1) size = 1;
    int *seen = malloc(size * sizeof(int));
    int k = 0;
    for (int i = 0; i < n; i++) {
        int found = 0;
        for (int j = 0; j < k; j++) if (seen[j] == a[i]) found = 1;
        if (!found) seen[k++] = a[i];
    }
    free(seen);
    return k;
}`, tests: ['int a[] = {3, 1, 3, 2, 1};\nprintf("%d\\n", countUnique(a, 5));', 'int b[] = {7, 7, 7};\nprintf("%d\\n", countUnique(b, 3));', 'int c[] = {1};\nprintf("%d\\n", countUnique(c, 1));'], checks: [noLeak()] },
]

const P34: Spec[] = [
  { d: 'e', k: 'trace', t: 'Two Levels of Arrows', s: 'A pointer to a pointer reaches a value in two steps.', task: 'Predict the output.', ref: `
#include <stdio.h>

int main(void) {
    int x = 3;
    int *p = &x;
    int **pp = &p;
    **pp = 8;
    printf("%d %d\\n", x, *p);
    return 0;
}` },
  { d: 'e', k: 'trace', t: 'Re-aiming Through pp', s: 'Changing *pp changes which variable p points to.', task: 'Predict the output.', ref: `
#include <stdio.h>

int main(void) {
    int a = 1, b = 2;
    int *p = &a;
    int **pp = &p;
    *pp = &b;
    *p = 50;
    printf("%d %d\\n", a, b);
    return 0;
}` },
  { d: 'e', t: 'Aim the Caller’s Pointer', s: 'A selector points the caller’s pointer at a chosen variable.', task: 'Complete aim so the caller’s pointer (*pp) points at target.', ref: `
void aim(int **pp, int *target) {
    *pp = target;
}`, tests: ['int x = 4;\nint *p = NULL;\naim(&p, &x);\nprintf("%d\\n", *p);', 'int a = 1, b = 2;\nint *p = &a;\naim(&p, &b);\nprintf("%d\\n", p == &b);'], checks: [must('\\*\\s*pp\\s*=', 'Assign to *pp to change the caller’s pointer.', 'M_DOUBLE_PTR')] },
  { d: 'e', t: 'Read Two Levels Down', s: 'A config reads a value two pointers away.', task: 'Complete readDeep so it returns **pp.', ref: `
int readDeep(int **pp) {
    return **pp;
}`, tests: ['int v = 12;\nint *p = &v;\nprintf("%d\\n", readDeep(&p));', 'int v = -1;\nint *p = &v;\nint **pp = &p;\nprintf("%d\\n", readDeep(pp));'] },
  { d: 'e', t: 'Change x Through pp', s: 'Practise ** in main.', task: 'In main, set x to 30 using only pp.', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    int x = 0;
    int *p = &x;
    int **pp = &p;
    // change x using pp

    printf("%d\\n", x);
    return 0;
}`, ref: `
#include <stdio.h>
int main(void) {
    int x = 0;
    int *p = &x;
    int **pp = &p;
    **pp = 30;
    printf("%d\\n", x);
    return 0;
}`, checks: [must('\\*\\s*\\*\\s*pp\\s*=', 'Use **pp = 30;', 'M_DOUBLE_PTR')] },
  { d: 'm', t: 'Allocate for the Caller', s: 'A factory function creates an int on the heap and gives it to the caller.', task: 'Write void makeInt(int **out, int v): allocate one int, store v in it, and set *out to the new block.', ref: `
void makeInt(int **out, int v) {
    int *p = malloc(sizeof(int));
    *p = v;
    *out = p;
}`, tests: ['int *n = NULL;\nmakeInt(&n, 42);\nprintf("%d\\n", *n);\nfree(n);', 'int *n;\nmakeInt(&n, -7);\nprintf("%d\\n", *n + 1);\nfree(n);', 'int *a, *b;\nmakeInt(&a, 1);\nmakeInt(&b, 2);\nprintf("%d\\n", *a + *b);\nfree(a);\nfree(b);'] },
  { d: 'm', k: 'fix', t: 'Clearing the Wrong Pointer', s: 'clear should set the caller’s pointer to NULL, but the caller’s pointer does not change.', task: 'Change the parameter to a double pointer and update the body. (Tests call clear(&p).)', starter: `void clear(int *p) {
    p = NULL;
}`, ref: `
void clear(int **pp) {
    *pp = NULL;
}`, tests: ['int x = 1;\nint *p = &x;\nclear(&p);\nprintf("%d\\n", p == NULL);', 'int y = 2;\nint *q = &y;\nclear(&q);\nprintf("%d %d\\n", q == NULL, y);', 'int *r = NULL;\nclear(&r);\nprintf("%d\\n", r == NULL);'], checks: [must('\\*\\s*\\*|int\\s*\\*\\s*\\*', 'The parameter must be int ** to change the caller’s pointer.', 'M_DOUBLE_PTR')] },
  { d: 'm', t: 'Swap Two Pointers', s: 'A layout tool swaps which item is “left” and “right”.', task: 'Write void swapPtrs(int **a, int **b) swapping the caller’s pointers (not the values).', ref: `
void swapPtrs(int **a, int **b) {
    int *t = *a;
    *a = *b;
    *b = t;
}`, tests: ['int x = 1, y = 2;\nint *p = &x, *q = &y;\nswapPtrs(&p, &q);\nprintf("%d %d %d %d\\n", *p, *q, x, y);', 'int x = 5;\nint *p = &x, *q = &x;\nswapPtrs(&p, &q);\nprintf("%d\\n", *p);', 'int a = 9, b = 8;\nint *p = &a, *q = &b;\nswapPtrs(&p, &q);\nswapPtrs(&p, &q);\nprintf("%d\\n", *p);'] },
  { d: 'm', t: 'Advance a Cursor', s: 'A text cursor moves forward one character.', task: 'Write void advance(char **cur) that moves the caller’s pointer to the next character.', ref: `
void advance(char **cur) {
    (*cur)++;
}`, tests: ['char s[] = "abc";\nchar *c = s;\nadvance(&c);\nprintf("%c\\n", *c);', 'char s[] = "xyz";\nchar *c = s;\nadvance(&c);\nadvance(&c);\nprintf("%s\\n", c);', 'char s[] = "hi";\nchar *c = s;\nadvance(&c);\nint at = c - s;\nprintf("%d\\n", at);'] },
  { d: 'm', k: 'fix', t: 'malloc Into the Local Copy', s: 'create returns, but the caller still has NULL.', task: 'Fix the assignment so the caller receives the block.', starter: `void create(int **out, int n) {
    out = malloc(n * sizeof(int));
}`, ref: `
void create(int **out, int n) {
    *out = malloc(n * sizeof(int));
}`, tests: ['int *a = NULL;\ncreate(&a, 3);\na[2] = 5;\nprintf("%d\\n", a[2]);\nfree(a);', 'int *a = NULL;\ncreate(&a, 1);\nprintf("%d\\n", a != NULL);\nfree(a);'] },
  { d: 'h', t: 'Create an Array, Report Success', s: 'A loader creates an array for the caller and reports success.', task: 'Write int createArray(int **out, int n, int value): if n ≤ 0 set *out to NULL and return 0; otherwise allocate n ints, fill with value, store in *out and return 1.', ref: `
int createArray(int **out, int n, int value) {
    if (n <= 0) {
        *out = NULL;
        return 0;
    }
    int *a = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) a[i] = value;
    *out = a;
    return 1;
}`, tests: ['int *a;\nint ok = createArray(&a, 3, 7);\nprintf("%d %d %d\\n", ok, a[0], a[2]);\nfree(a);', 'int old = 1;\nint *a = &old;\nint ok = createArray(&a, 0, 9);\nprintf("%d %d\\n", ok, a == NULL);', 'int *a;\ncreateArray(&a, 1, -1);\nprintf("%d\\n", a[0]);\nfree(a);'] },
  { d: 'h', t: 'Free and Null', s: 'A safe cleanup frees memory and clears the caller’s pointer.', task: 'Write void freeAndNull(int **pp): free the block (if any) and set the caller’s pointer to NULL.', ref: `
void freeAndNull(int **pp) {
    if (*pp != NULL) free(*pp);
    *pp = NULL;
}`, tests: ['int *a = malloc(sizeof(int));\nfreeAndNull(&a);\nprintf("%d\\n", a == NULL);', 'int *a = NULL;\nfreeAndNull(&a);\nfreeAndNull(&a);\nprintf("%d\\n", a == NULL);'], checks: [noLeak()] },
  { d: 'h', t: 'Point at the Best', s: 'A tournament keeps a pointer to the current best score.', task: 'Write void keepBest(int **best, int *candidate): if *best is NULL or *candidate is larger than **best, make *best point to candidate.', ref: `
void keepBest(int **best, int *candidate) {
    if (*best == NULL || *candidate > **best) *best = candidate;
}`, tests: ['int a = 5, b = 9, c = 7;\nint *best = NULL;\nkeepBest(&best, &a);\nkeepBest(&best, &b);\nkeepBest(&best, &c);\nprintf("%d\\n", *best);', 'int a = 3;\nint *best = NULL;\nkeepBest(&best, &a);\nprintf("%d\\n", best == &a);', 'int a = 4, b = 4;\nint *best = &a;\nkeepBest(&best, &b);\nprintf("%d\\n", best == &a);'] },
  { d: 'h', t: 'Move to the End', s: 'A reader skips to the end of a string.', task: 'Write int toEnd(char **cur): move the caller’s pointer to the \\0 at the end and return how many characters were skipped.', ref: `
int toEnd(char **cur) {
    int n = 0;
    while (**cur != '\\0') {
        (*cur)++;
        n++;
    }
    return n;
}`, tests: ['char s[] = "hello";\nchar *c = s;\nint n = toEnd(&c);\nprintf("%d %d\\n", n, *c == 0);', 'char s[] = "";\nchar *c = s;\nprintf("%d\\n", toEnd(&c));', 'char s[] = "abc";\nchar *c = s + 1;\nprintf("%d\\n", toEnd(&c));'] },
  { d: 'h', t: 'Resize Through the Caller', s: 'A buffer grows and the caller must get the new address.', task: 'Write void resize(int **arr, int oldN, int newN): realloc *arr to newN ints, set new slots to -1, and update the caller’s pointer.', ref: `
void resize(int **arr, int oldN, int newN) {
    int *b = realloc(*arr, newN * sizeof(int));
    for (int i = oldN; i < newN; i++) b[i] = -1;
    *arr = b;
}`, tests: ['int *a = malloc(2 * sizeof(int));\na[0] = 1; a[1] = 2;\nresize(&a, 2, 3);\nprintf("%d %d %d\\n", a[0], a[1], a[2]);\nfree(a);', 'int *a = malloc(sizeof(int));\na[0] = 7;\nresize(&a, 1, 4);\nprintf("%d %d\\n", a[0], a[3]);\nfree(a);'] },
]

const P35: Spec[] = [
  { d: 'e', k: 'trace', t: 'Where Does It Crash?', s: 'A program prints, then dereferences NULL.', task: 'Predict what is printed before the program stops (type only the lines that appear).', ref: `
#include <stdio.h>

int main(void) {
    int *p = NULL;
    printf("before\\n");
    printf("%d\\n", *p);
    printf("after\\n");
    return 0;
}` },
  { d: 'e', k: 'trace', t: 'A Value After free', s: 'Reading a freed block is an error — when does the program stop?', task: 'Predict the printed lines before the error.', ref: `
#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *p = malloc(sizeof(int));
    *p = 6;
    printf("%d\\n", *p);
    free(p);
    printf("%d\\n", *p);
    return 0;
}` },
  { d: 'e', k: 'fix', t: 'Missing NULL Check', s: 'A lookup returns NULL when nothing is found, and the caller crashes.', task: 'Fix showValue so it prints "none" when p is NULL, otherwise the value.', starter: `void showValue(int *p) {
    printf("%d\\n", *p);
}`, ref: `
void showValue(int *p) {
    if (p == NULL) {
        printf("none\\n");
        return;
    }
    printf("%d\\n", *p);
}`, tests: ['int x = 3;\nshowValue(&x);', 'showValue(NULL);'] },
  { d: 'e', k: 'fix', t: 'Pointer With No Target', s: 'A counter pointer was declared but never aimed.', task: 'Fix main so p points at count before it is used.', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    int count = 0;
    int *p;
    *p = *p + 1;
    printf("%d\\n", count);
    return 0;
}`, ref: `
#include <stdio.h>
int main(void) {
    int count = 0;
    int *p = &count;
    *p = *p + 1;
    printf("%d\\n", count);
    return 0;
}` },
  { d: 'e', k: 'fix', t: 'Freed Twice', s: 'A cleanup routine frees the same block twice.', task: 'Remove the double free while keeping no leak.', mode: 'program', starter: `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int *buf = malloc(4 * sizeof(int));
    buf[0] = 1;
    printf("%d\\n", buf[0]);
    free(buf);
    free(buf);
    return 0;
}`, ref: `
#include <stdio.h>
#include <stdlib.h>
int main(void) {
    int *buf = malloc(4 * sizeof(int));
    buf[0] = 1;
    printf("%d\\n", buf[0]);
    free(buf);
    return 0;
}`, checks: [noLeak()] },
  { d: 'm', k: 'fix', t: 'Returning a Local Address', s: 'makeCounter returns the address of a local variable that dies.', task: 'Fix makeCounter so it returns heap memory holding start. (The tests free it.)', starter: `int *makeCounter(int start) {
    int c = start;
    return &c;
}`, ref: `
int *makeCounter(int start) {
    int *c = malloc(sizeof(int));
    *c = start;
    return c;
}`, tests: ['int *c = makeCounter(5);\nprintf("%d\\n", *c);\nfree(c);', 'int *a = makeCounter(1);\nint *b = makeCounter(2);\nprintf("%d %d\\n", *a, *b);\nfree(a);\nfree(b);', 'int *c = makeCounter(0);\n(*c)++;\nprintf("%d\\n", *c);\nfree(c);'] },
  { d: 'm', k: 'fix', t: 'Writing Past the End', s: 'A string copy writes one character too many.', task: 'Fix the buffer size so "hello" plus its \\0 fits.', mode: 'program', starter: `#include <stdio.h>
#include <string.h>

int main(void) {
    char word[5];
    strcpy(word, "hello");
    printf("%s\\n", word);
    return 0;
}`, ref: `
#include <stdio.h>
#include <string.h>
int main(void) {
    char word[6];
    strcpy(word, "hello");
    printf("%s\\n", word);
    return 0;
}` },
  { d: 'm', k: 'fix', t: 'Leak in a Loop', s: 'A loop allocates a block every iteration and never frees it.', task: 'Fix sumSquares so it has no leak and returns the same sum.', starter: `int sumSquares(int n) {
    int s = 0;
    for (int i = 1; i <= n; i++) {
        int *tmp = malloc(sizeof(int));
        *tmp = i * i;
        s += *tmp;
    }
    return s;
}`, ref: `
int sumSquares(int n) {
    int s = 0;
    for (int i = 1; i <= n; i++) {
        int *tmp = malloc(sizeof(int));
        *tmp = i * i;
        s += *tmp;
        free(tmp);
    }
    return s;
}`, tests: ['printf("%d\\n", sumSquares(3));', 'printf("%d\\n", sumSquares(1));', 'printf("%d\\n", sumSquares(5));'], checks: [noLeak()] },
  { d: 'm', k: 'fix', t: 'Index Out of Range', s: 'A seat map writes to seat number 3 in a 3-seat row.', task: 'Fix the loop so it only uses valid indexes 0..n-1.', starter: `void markAll(int seats[], int n) {
    for (int i = 1; i <= n; i++) seats[i] = 1;
}`, ref: `
void markAll(int seats[], int n) {
    for (int i = 0; i < n; i++) seats[i] = 1;
}`, tests: ['int s[3] = {0, 0, 0};\nmarkAll(s, 3);\nprintf("%d %d %d\\n", s[0], s[1], s[2]);', 'int s[1] = {0};\nmarkAll(s, 1);\nprintf("%d\\n", s[0]);'] },
  { d: 'm', k: 'fix', t: 'Dangling After free', s: 'A function frees a node and then reads it.', task: 'Fix popValue so it reads the value before freeing.', starter: `int popValue(int *node) {
    free(node);
    return *node;
}`, ref: `
int popValue(int *node) {
    int v = *node;
    free(node);
    return v;
}`, tests: ['int *n = malloc(sizeof(int));\n*n = 11;\nprintf("%d\\n", popValue(n));', 'int *n = malloc(sizeof(int));\n*n = -4;\nprintf("%d\\n", popValue(n));'], checks: [noLeak()] },
  { d: 'h', k: 'fix', t: 'Three Faults in One Function', s: 'A report helper has an uninitialized pointer, an off-by-one and a leak.', task: 'Fix bestScore so it returns the max of n scores, copies them into a heap buffer first, and frees it.', starter: `int bestScore(const int *s, int n) {
    int *buf;
    for (int i = 0; i <= n; i++) buf[i] = s[i];
    int best = buf[0];
    for (int i = 1; i < n; i++) if (buf[i] > best) best = buf[i];
    return best;
}`, ref: `
int bestScore(const int *s, int n) {
    int *buf = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) buf[i] = s[i];
    int best = buf[0];
    for (int i = 1; i < n; i++) if (buf[i] > best) best = buf[i];
    free(buf);
    return best;
}`, tests: ['int a[] = {3, 8, 2};\nprintf("%d\\n", bestScore(a, 3));', 'int b[] = {-1};\nprintf("%d\\n", bestScore(b, 1));', 'int c[] = {5, 5, 6, 1};\nprintf("%d\\n", bestScore(c, 4));'], checks: [noLeak()] },
  { d: 'h', t: 'Safe String Copy', s: 'A form copies user input into a fixed buffer without overflowing.', task: 'Write void safeCopy(char *dst, int size, const char *src): copy at most size - 1 characters and always end with \\0.', ref: `
void safeCopy(char *dst, int size, const char *src) {
    int i = 0;
    while (i < size - 1 && src[i] != '\\0') {
        dst[i] = src[i];
        i++;
    }
    dst[i] = '\\0';
}`, tests: ['char b[4];\nsafeCopy(b, 4, "hello");\nprintf("%s\\n", b);', 'char b[10];\nsafeCopy(b, 10, "hi");\nprintf("%s\\n", b);', 'char b[1];\nsafeCopy(b, 1, "x");\nprintf("[%s]\\n", b);'] },
  { d: 'h', k: 'fix', t: 'Owner Confusion', s: 'Two pointers share one block and both get freed.', task: 'Fix the function so the block is freed exactly once and the result is returned.', starter: `int shareAndSum(int n) {
    int *a = malloc(n * sizeof(int));
    int *b = a;
    for (int i = 0; i < n; i++) a[i] = i + 1;
    int s = 0;
    for (int i = 0; i < n; i++) s += b[i];
    free(a);
    free(b);
    return s;
}`, ref: `
int shareAndSum(int n) {
    int *a = malloc(n * sizeof(int));
    int *b = a;
    for (int i = 0; i < n; i++) a[i] = i + 1;
    int s = 0;
    for (int i = 0; i < n; i++) s += b[i];
    free(a);
    return s;
}`, tests: ['printf("%d\\n", shareAndSum(4));', 'printf("%d\\n", shareAndSum(1));'], checks: [noLeak()] },
  { d: 'h', k: 'fix', t: 'Stack Array Returned', s: 'A function returns a local array to its caller.', task: 'Fix makeSquares so it returns heap memory with n squares (1, 4, 9, ...). The tests free it.', starter: `int *makeSquares(int n) {
    int sq[10];
    for (int i = 0; i < n; i++) sq[i] = (i + 1) * (i + 1);
    return sq;
}`, ref: `
int *makeSquares(int n) {
    int *sq = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) sq[i] = (i + 1) * (i + 1);
    return sq;
}`, tests: ['int *s = makeSquares(3);\nprintf("%d %d %d\\n", s[0], s[1], s[2]);\nfree(s);', 'int *s = makeSquares(1);\nprintf("%d\\n", s[0]);\nfree(s);'] },
  { d: 'h', t: 'Guarded Average', s: 'A stats routine must survive NULL input and empty arrays.', task: 'Write double safeAvg(const int *a, int n): return 0.0 if a is NULL or n ≤ 0; otherwise the average.', ref: `
double safeAvg(const int *a, int n) {
    if (a == NULL || n <= 0) return 0.0;
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    return 1.0 * s / n;
}`, tests: ['int a[] = {1, 2};\nprintf("%.2f\\n", safeAvg(a, 2));', 'printf("%.2f\\n", safeAvg(NULL, 3));', 'int a[] = {9};\nprintf("%.2f\\n", safeAvg(a, 0));'] },
]

const P36: Spec[] = [
  { d: 'e', t: 'Heap Copy and Sum', s: 'Combine malloc, pointer walking and free.', task: 'Write int sumCopy(const int *a, int n): copy into a heap block, sum it with a moving pointer, free it, return the sum.', ref: `
int sumCopy(const int *a, int n) {
    int *c = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) c[i] = a[i];
    int s = 0;
    for (int *p = c; p < c + n; p++) s += *p;
    free(c);
    return s;
}`, tests: ['int a[] = {1, 2, 3};\nprintf("%d\\n", sumCopy(a, 3));', 'int b[] = {10};\nprintf("%d\\n", sumCopy(b, 1));'], checks: [noLeak()] },
  { d: 'e', t: 'Doubled Copy', s: 'Make a new array with every value doubled.', task: 'Write int *doubled(const int *a, int n) returning a heap array.', ref: `
int *doubled(const int *a, int n) {
    int *r = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) r[i] = a[i] * 2;
    return r;
}`, tests: ['int a[] = {1, 5};\nint *d = doubled(a, 2);\nprintf("%d %d\\n", d[0], d[1]);\nfree(d);', 'int a[] = {0};\nint *d = doubled(a, 1);\nprintf("%d\\n", d[0]);\nfree(d);'] },
  { d: 'e', t: 'Fill with a Counter Pointer', s: 'Number the seats with a pointer.', task: 'Write int *numbered(int n) returning a heap array 1..n filled by moving a pointer.', ref: `
int *numbered(int n) {
    int *a = malloc(n * sizeof(int));
    int v = 1;
    for (int *p = a; p < a + n; p++) *p = v++;
    return a;
}`, tests: ['int *a = numbered(3);\nprintf("%d %d %d\\n", a[0], a[1], a[2]);\nfree(a);', 'int *a = numbered(1);\nprintf("%d\\n", a[0]);\nfree(a);'] },
  { d: 'e', t: 'Heap String Upper', s: 'Make an uppercase copy of a word.', task: 'Write char *upperCopy(const char *s) returning a new heap string in uppercase.', ref: `
char *upperCopy(const char *s) {
    int n = strlen(s);
    char *r = malloc(n + 1);
    for (int i = 0; i <= n; i++) r[i] = toupper(s[i]);
    return r;
}`, tests: ['char *u = upperCopy("abc");\nprintf("%s\\n", u);\nfree(u);', 'char *u = upperCopy("C99!");\nprintf("%s\\n", u);\nfree(u);'] },
  { d: 'e', t: 'Last of a Heap Array', s: 'Return the last value of a freshly built array.', task: 'Write int lastSquare(int n): build a heap array of squares 1..n, read the last with pointer arithmetic, free, return it.', ref: `
int lastSquare(int n) {
    int *a = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) a[i] = (i + 1) * (i + 1);
    int v = *(a + n - 1);
    free(a);
    return v;
}`, tests: ['printf("%d\\n", lastSquare(4));', 'printf("%d\\n", lastSquare(1));'], checks: [noLeak()] },
  { d: 'm', t: 'Prefix Sums', s: 'A finance chart needs running totals.', task: 'Write int *prefixSums(const int *a, int n) returning a heap array where r[i] = a[0] + ... + a[i].', ref: `
int *prefixSums(const int *a, int n) {
    int *r = malloc(n * sizeof(int));
    int s = 0;
    for (int i = 0; i < n; i++) {
        s += a[i];
        r[i] = s;
    }
    return r;
}`, tests: ['int a[] = {1, 2, 3};\nint *r = prefixSums(a, 3);\nprintf("%d %d %d\\n", r[0], r[1], r[2]);\nfree(r);', 'int a[] = {5, -5};\nint *r = prefixSums(a, 2);\nprintf("%d\\n", r[1]);\nfree(r);', 'int a[] = {4};\nint *r = prefixSums(a, 1);\nprintf("%d\\n", r[0]);\nfree(r);'] },
  { d: 'm', t: 'Reverse Copy', s: 'A replay feature plays moves backwards.', task: 'Write int *reversedCopy(const int *a, int n) using two pointers.', ref: `
int *reversedCopy(const int *a, int n) {
    int *r = malloc(n * sizeof(int));
    const int *src = a + n - 1;
    for (int *p = r; p < r + n; p++) {
        *p = *src;
        src--;
    }
    return r;
}`, tests: ['int a[] = {1, 2, 3};\nint *r = reversedCopy(a, 3);\nprintf("%d %d %d\\n", r[0], r[1], r[2]);\nfree(r);', 'int a[] = {9};\nint *r = reversedCopy(a, 1);\nprintf("%d\\n", r[0]);\nfree(r);'] },
  { d: 'm', t: 'Join Strings', s: 'A name builder joins first and last names with a space.', task: 'Write char *fullName(const char *first, const char *last) returning a new heap string "first last".', ref: `
char *fullName(const char *first, const char *last) {
    int n = strlen(first) + strlen(last) + 2;
    char *r = malloc(n);
    strcpy(r, first);
    strcat(r, " ");
    strcat(r, last);
    return r;
}`, tests: ['char *n = fullName("Ada", "Lovelace");\nprintf("%s\\n", n);\nfree(n);', 'char *n = fullName("A", "B");\nint len = strlen(n);\nprintf("%s|%d\\n", n, len);\nfree(n);'] },
  { d: 'm', t: 'Count Above Average', s: 'A grading tool counts students above the average.', task: 'Write int aboveAverage(const int *a, int n): compute the average, then count values strictly above it (no extra memory needed).', ref: `
int aboveAverage(const int *a, int n) {
    int s = 0;
    for (const int *p = a; p < a + n; p++) s += *p;
    double avg = 1.0 * s / n;
    int c = 0;
    for (const int *p = a; p < a + n; p++) if (*p > avg) c++;
    return c;
}`, tests: ['int a[] = {50, 60, 70, 80};\nprintf("%d\\n", aboveAverage(a, 4));', 'int b[] = {5, 5, 5};\nprintf("%d\\n", aboveAverage(b, 3));', 'int c[] = {1, 100};\nprintf("%d\\n", aboveAverage(c, 2));'] },
  { d: 'm', t: 'Trim Trailing Zeros', s: 'A signal buffer drops zeros at the end.', task: 'Write int *trimZeros(const int *a, int n, int *outN): return a heap copy without trailing zeros and store its length in *outN (allocate at least 1 element).', ref: `
int *trimZeros(const int *a, int n, int *outN) {
    int k = n;
    while (k > 0 && a[k - 1] == 0) k--;
    int size = k;
    if (size < 1) size = 1;
    int *r = malloc(size * sizeof(int));
    for (int i = 0; i < k; i++) r[i] = a[i];
    *outN = k;
    return r;
}`, tests: ['int a[] = {3, 0, 4, 0, 0};\nint m;\nint *r = trimZeros(a, 5, &m);\nprintf("%d: %d %d %d\\n", m, r[0], r[1], r[2]);\nfree(r);', 'int a[] = {0, 0};\nint m;\nint *r = trimZeros(a, 2, &m);\nprintf("%d\\n", m);\nfree(r);', 'int a[] = {1};\nint m;\nint *r = trimZeros(a, 1, &m);\nprintf("%d %d\\n", m, r[0]);\nfree(r);'] },
  { d: 'h', t: 'Merge Two Sorted Arrays', s: 'A ranking merges two sorted lists.', task: 'Write int *mergeSorted(const int *a, int na, const int *b, int nb) returning a new sorted heap array.', ref: `
int *mergeSorted(const int *a, int na, const int *b, int nb) {
    int *r = malloc((na + nb) * sizeof(int));
    int i = 0, j = 0, k = 0;
    while (i < na && j < nb) {
        if (a[i] <= b[j]) r[k++] = a[i++];
        else r[k++] = b[j++];
    }
    while (i < na) r[k++] = a[i++];
    while (j < nb) r[k++] = b[j++];
    return r;
}`, tests: ['int a[] = {1, 4, 9};\nint b[] = {2, 3, 10};\nint *r = mergeSorted(a, 3, b, 3);\nfor (int i = 0; i < 6; i++) printf("%d ", r[i]);\nprintf("\\n");\nfree(r);', 'int a[] = {5};\nint b[] = {1, 2};\nint *r = mergeSorted(a, 1, b, 2);\nprintf("%d %d %d\\n", r[0], r[1], r[2]);\nfree(r);', 'int a[] = {1, 1};\nint b[] = {1};\nint *r = mergeSorted(a, 2, b, 1);\nprintf("%d\\n", r[2]);\nfree(r);'] },
  { d: 'h', t: 'Remove Duplicates (sorted)', s: 'A contact list removes repeated IDs.', task: 'Write int *dedupSorted(const int *a, int n, int *outN) for a sorted array: return a heap array of unique values and their count.', ref: `
int *dedupSorted(const int *a, int n, int *outN) {
    int size = n;
    if (size < 1) size = 1;
    int *r = malloc(size * sizeof(int));
    int k = 0;
    for (int i = 0; i < n; i++) {
        if (k == 0 || r[k - 1] != a[i]) r[k++] = a[i];
    }
    *outN = k;
    return r;
}`, tests: ['int a[] = {1, 1, 2, 3, 3, 3};\nint m;\nint *r = dedupSorted(a, 6, &m);\nprintf("%d: %d %d %d\\n", m, r[0], r[1], r[2]);\nfree(r);', 'int a[] = {4};\nint m;\nint *r = dedupSorted(a, 1, &m);\nprintf("%d\\n", m);\nfree(r);', 'int a[] = {2, 2};\nint m;\nint *r = dedupSorted(a, 2, &m);\nprintf("%d %d\\n", m, r[0]);\nfree(r);'] },
  { d: 'h', t: 'Matrix as One Block', s: 'A spreadsheet stores rows × cols numbers in one heap block.', task: 'Write int matrixSum(int rows, int cols): allocate rows*cols ints, set cell (r, c) at index r*cols + c to r + c, return the sum, free the block.', ref: `
int matrixSum(int rows, int cols) {
    int *m = malloc(rows * cols * sizeof(int));
    for (int r = 0; r < rows; r++)
        for (int c = 0; c < cols; c++)
            *(m + r * cols + c) = r + c;
    int s = 0;
    for (int i = 0; i < rows * cols; i++) s += m[i];
    free(m);
    return s;
}`, tests: ['printf("%d\\n", matrixSum(2, 3));', 'printf("%d\\n", matrixSum(1, 1));', 'printf("%d\\n", matrixSum(3, 3));'], checks: [noLeak()] },
  { d: 'h', t: 'Split into Words Count', s: 'A parser copies a sentence and counts words in the copy.', task: 'Write int wordsInCopy(const char *s): duplicate s on the heap, count space-separated words walking with a char pointer, free the copy, return the count.', ref: `
int wordsInCopy(const char *s) {
    char *c = malloc(strlen(s) + 1);
    strcpy(c, s);
    int words = 0;
    int in = 0;
    for (char *p = c; *p; p++) {
        if (*p != ' ' && !in) {
            words++;
            in = 1;
        } else if (*p == ' ') {
            in = 0;
        }
    }
    free(c);
    return words;
}`, tests: ['printf("%d\\n", wordsInCopy("the quick fox"));', 'printf("%d\\n", wordsInCopy(""));', 'printf("%d\\n", wordsInCopy("  spaced   out "));'], checks: [noLeak()] },
  { d: 'h', t: 'Histogram Buckets', s: 'A survey groups scores 0–99 into 10 buckets.', task: 'Write int *histogram(const int *a, int n) returning a heap array of 10 counts where bucket = score / 10 (calloc helps).', ref: `
int *histogram(const int *a, int n) {
    int *h = calloc(10, sizeof(int));
    for (int i = 0; i < n; i++) h[a[i] / 10]++;
    return h;
}`, tests: ['int a[] = {5, 15, 17, 99};\nint *h = histogram(a, 4);\nprintf("%d %d %d\\n", h[0], h[1], h[9]);\nfree(h);', 'int a[] = {50};\nint *h = histogram(a, 1);\nprintf("%d %d\\n", h[5], h[4]);\nfree(h);'] },
]

const P37: Spec[] = [
  { d: 'e', t: 'Ring Buffer Index', s: 'A music player loops back to the first song.', task: 'Write int nextIndex(int i, int n) returning i + 1, or 0 after the last index.', ref: `
int nextIndex(int i, int n) {
    if (i + 1 >= n) return 0;
    return i + 1;
}`, tests: ['printf("%d %d\\n", nextIndex(0, 3), nextIndex(2, 3));', 'printf("%d\\n", nextIndex(0, 1));'] },
  { d: 'e', t: 'Which Memory Survives?', s: 'A function must give back a buffer that outlives it.', task: 'Write int *keep(int v) returning memory that is still valid after the function returns and holds v.', ref: `
int *keep(int v) {
    int *p = malloc(sizeof(int));
    *p = v;
    return p;
}`, tests: ['int *k = keep(8);\nprintf("%d\\n", *k);\nfree(k);', 'int *a = keep(1);\nint *b = keep(2);\nprintf("%d\\n", *a + *b);\nfree(a);\nfree(b);'] },
  { d: 'e', t: 'Sensor Window Sum', s: 'A sensor sums a window of k readings starting at position s.', task: 'Write int windowSum(const int *a, int s, int k) using pointer arithmetic from a + s.', ref: `
int windowSum(const int *a, int s, int k) {
    int t = 0;
    for (const int *p = a + s; p < a + s + k; p++) t += *p;
    return t;
}`, tests: ['int a[] = {1, 2, 3, 4, 5};\nprintf("%d\\n", windowSum(a, 1, 3));', 'int a[] = {9, 9};\nprintf("%d\\n", windowSum(a, 0, 2));'] },
  { d: 'e', t: 'Middle Element Address', s: 'A slider finds the middle of a list.', task: 'Write int *middle(int *a, int n) returning a pointer to a[n / 2].', ref: `
int *middle(int *a, int n) {
    return a + n / 2;
}`, tests: ['int a[] = {1, 2, 3, 4, 5};\nprintf("%d\\n", *middle(a, 5));', 'int b[] = {7, 8};\n*middle(b, 2) = 0;\nprintf("%d %d\\n", b[0], b[1]);'] },
  { d: 'e', t: 'Score Cell Update', s: 'A grid game updates one cell through a pointer.', task: 'Write void bump(int *cell, int amount) adding amount, but never above 100.', ref: `
void bump(int *cell, int amount) {
    *cell += amount;
    if (*cell > 100) *cell = 100;
}`, tests: ['int c = 90;\nbump(&c, 5);\nprintf("%d\\n", c);', 'int c = 99;\nbump(&c, 50);\nprintf("%d\\n", c);'] },
  { d: 'm', t: 'Queue on the Heap', s: 'A print queue keeps jobs in a heap array.', task: 'Write int *pushBack(int *q, int n, int job) that returns a block one larger with job appended (use realloc).', ref: `
int *pushBack(int *q, int n, int job) {
    int *r = realloc(q, (n + 1) * sizeof(int));
    r[n] = job;
    return r;
}`, tests: ['int *q = malloc(sizeof(int));\nq[0] = 1;\nq = pushBack(q, 1, 2);\nq = pushBack(q, 2, 3);\nprintf("%d %d %d\\n", q[0], q[1], q[2]);\nfree(q);', 'int *q = NULL;\nq = pushBack(q, 0, 9);\nprintf("%d\\n", q[0]);\nfree(q);'] },
  { d: 'm', t: 'Rotate Right', s: 'A carousel rotates items one place to the right.', task: 'Write void rotateRight(int *a, int n) in place.', ref: `
void rotateRight(int *a, int n) {
    if (n <= 1) return;
    int last = a[n - 1];
    for (int i = n - 1; i > 0; i--) a[i] = a[i - 1];
    a[0] = last;
}`, tests: ['int a[] = {1, 2, 3, 4};\nrotateRight(a, 4);\nprintf("%d %d %d %d\\n", a[0], a[1], a[2], a[3]);', 'int b[] = {5};\nrotateRight(b, 1);\nprintf("%d\\n", b[0]);', 'int c[] = {1, 2};\nrotateRight(c, 2);\nrotateRight(c, 2);\nprintf("%d %d\\n", c[0], c[1]);'] },
  { d: 'm', t: 'Find the Longest Word', s: 'A crossword helper finds the longest word length in a sentence.', task: 'Write int longestWord(const char *s) walking with a pointer. Return 0 when s is NULL (no sentence).', ref: `
int longestWord(const char *s) {
    if (s == NULL) return 0;
    int best = 0, cur = 0;
    for (const char *p = s; *p; p++) {
        if (*p == ' ') cur = 0;
        else {
            cur++;
            if (cur > best) best = cur;
        }
    }
    return best;
}`, tests: ['printf("%d\\n", longestWord("a quick brown fox"));', 'printf("%d\\n", longestWord(""));', 'printf("%d\\n", longestWord("one"));', 'printf("%d\\n", longestWord(NULL));'] },
  { d: 'm', t: 'Swap Halves', s: 'A two-team scoreboard swaps the halves of an even-length array.', task: 'Write void swapHalves(int *a, int n) (n is even).', ref: `
void swapHalves(int *a, int n) {
    int h = n / 2;
    for (int i = 0; i < h; i++) {
        int t = a[i];
        a[i] = a[i + h];
        a[i + h] = t;
    }
}`, tests: ['int a[] = {1, 2, 3, 4};\nswapHalves(a, 4);\nprintf("%d %d %d %d\\n", a[0], a[1], a[2], a[3]);', 'int b[] = {7, 8};\nswapHalves(b, 2);\nprintf("%d %d\\n", b[0], b[1]);'] },
  { d: 'm', t: 'Copy Until Sentinel', s: 'A logger copies readings until it sees -1.', task: 'Write int *untilSentinel(const int *a, int *outN): copy values before the first -1 into a heap array (allocate at least 1) and store the count.', ref: `
int *untilSentinel(const int *a, int *outN) {
    int n = 0;
    while (a[n] != -1) n++;
    int size = n;
    if (size < 1) size = 1;
    int *r = malloc(size * sizeof(int));
    for (int i = 0; i < n; i++) r[i] = a[i];
    *outN = n;
    return r;
}`, tests: ['int a[] = {4, 5, 6, -1, 9};\nint n;\nint *r = untilSentinel(a, &n);\nprintf("%d: %d %d\\n", n, r[0], r[2]);\nfree(r);', 'int a[] = {-1};\nint n;\nint *r = untilSentinel(a, &n);\nprintf("%d\\n", n);\nfree(r);'] },
  { d: 'h', t: 'Stack of Plates', s: 'A dish rack works like a stack stored in a heap array with a top index.', task: 'Write int push(int *stack, int *top, int cap, int v) (returns 0 if full) and int pop(int *stack, int *top, int *out) (returns 0 if empty).', ref: `
int push(int *stack, int *top, int cap, int v) {
    if (*top >= cap) return 0;
    stack[*top] = v;
    (*top)++;
    return 1;
}

int pop(int *stack, int *top, int *out) {
    if (*top == 0) return 0;
    (*top)--;
    *out = stack[*top];
    return 1;
}`, tests: ['int *s = malloc(2 * sizeof(int));\nint top = 0, v;\npush(s, &top, 2, 5);\npush(s, &top, 2, 6);\nprintf("%d\\n", push(s, &top, 2, 7));\npop(s, &top, &v);\nprintf("%d %d\\n", v, top);\nfree(s);', 'int *s = malloc(sizeof(int));\nint top = 0, v = 0;\nprintf("%d\\n", pop(s, &top, &v));\nfree(s);', 'int *s = malloc(3 * sizeof(int));\nint top = 0, v;\npush(s, &top, 3, 1);\npush(s, &top, 3, 2);\npop(s, &top, &v);\npop(s, &top, &v);\nprintf("%d %d\\n", v, top);\nfree(s);'] },
  { d: 'h', t: 'Compress Runs', s: 'A sensor stream stores repeated values as (value, count) pairs.', task: 'Write int *runLength(const int *a, int n, int *outN): return a heap array of pairs [v0, c0, v1, c1, ...] and store its length in *outN.', ref: `
int *runLength(const int *a, int n, int *outN) {
    int size = 2 * n;
    if (size < 1) size = 1;
    int *r = malloc(size * sizeof(int));
    int k = 0;
    for (int i = 0; i < n; i++) {
        if (k > 0 && r[k - 2] == a[i]) r[k - 1]++;
        else {
            r[k] = a[i];
            r[k + 1] = 1;
            k += 2;
        }
    }
    *outN = k;
    return r;
}`, tests: ['int a[] = {7, 7, 3, 3, 3, 1};\nint m;\nint *r = runLength(a, 6, &m);\nfor (int i = 0; i < m; i++) printf("%d ", r[i]);\nprintf("\\n");\nfree(r);', 'int a[] = {5};\nint m;\nint *r = runLength(a, 1, &m);\nprintf("%d %d %d\\n", m, r[0], r[1]);\nfree(r);'] },
  { d: 'h', t: 'Two-Sum Positions', s: 'A budget tool finds two items that add up to a target.', task: 'Write int twoSum(const int *a, int n, int target, int *i, int *j): find the first pair i < j with a[i] + a[j] == target, store their indexes, return 1; return 0 if none.', ref: `
int twoSum(const int *a, int n, int target, int *i, int *j) {
    for (int x = 0; x < n; x++) {
        for (int y = x + 1; y < n; y++) {
            if (a[x] + a[y] == target) {
                *i = x;
                *j = y;
                return 1;
            }
        }
    }
    return 0;
}`, tests: ['int a[] = {2, 7, 11, 15};\nint i, j;\nint ok = twoSum(a, 4, 9, &i, &j);\nprintf("%d %d %d\\n", ok, i, j);', 'int a[] = {1, 2};\nint i = -1, j = -1;\nprintf("%d %d\\n", twoSum(a, 2, 10, &i, &j), i);', 'int a[] = {3, 3, 4};\nint i, j;\ntwoSum(a, 3, 7, &i, &j);\nprintf("%d %d\\n", i, j);'] },
  { d: 'h', t: 'Interleave Strings', s: 'A cipher interleaves two strings.', task: 'Write char *interleave(const char *a, const char *b) returning a heap string with characters alternated a0 b0 a1 b1 ..., then the rest of the longer one.', ref: `
char *interleave(const char *a, const char *b) {
    int na = strlen(a), nb = strlen(b);
    char *r = malloc(na + nb + 1);
    int k = 0;
    for (int i = 0; i < na || i < nb; i++) {
        if (i < na) r[k++] = a[i];
        if (i < nb) r[k++] = b[i];
    }
    r[k] = '\\0';
    return r;
}`, tests: ['char *r = interleave("abc", "12");\nprintf("%s\\n", r);\nfree(r);', 'char *r = interleave("", "xy");\nprintf("%s\\n", r);\nfree(r);', 'char *r = interleave("hi", "");\nprintf("%s\\n", r);\nfree(r);'] },
  { d: 'h', t: 'Moving Average Array', s: 'A stock chart smooths prices with a window of 3.', task: 'Write double *movingAvg3(const int *a, int n, int *outN) returning a heap array of the n - 2 averages of each 3 consecutive values.', ref: `
double *movingAvg3(const int *a, int n, int *outN) {
    int m = n - 2;
    if (m < 1) m = 0;
    int size = m;
    if (size < 1) size = 1;
    double *r = malloc(size * sizeof(double));
    for (int i = 0; i < m; i++) r[i] = (a[i] + a[i + 1] + a[i + 2]) / 3.0;
    *outN = m;
    return r;
}`, tests: ['int a[] = {1, 2, 3, 4, 5};\nint m;\ndouble *r = movingAvg3(a, 5, &m);\nprintf("%d %.2f %.2f\\n", m, r[0], r[2]);\nfree(r);', 'int a[] = {9, 9};\nint m;\ndouble *r = movingAvg3(a, 2, &m);\nprintf("%d\\n", m);\nfree(r);'] },
]

export const POINTERS_BANK = [
  ...build('3.1', P31), ...build('3.2', P32), ...build('3.3', P33), ...build('3.4', P34),
  ...build('3.5', P35), ...build('3.6', P36), ...build('3.7', P37),
]
