import { build, must, not, type Spec } from '../dsl'

const P21: Spec[] = [
  { d: 'e', k: 'trace', t: 'The Copy Changes, the Original Does Not', s: 'A bonus function changes its parameter.', task: 'Predict the output.', ref: `
#include <stdio.h>

void addBonus(int score) {
    score = score + 10;
    printf("inside %d\\n", score);
}

int main(void) {
    int score = 50;
    addBonus(score);
    printf("outside %d\\n", score);
    return 0;
}` },
  { d: 'e', k: 'trace', t: 'Same Names, Separate Copies', s: 'Caller and callee both use the names a and b.', task: 'Predict the output.', ref: `
#include <stdio.h>

int calc(int a, int b) {
    a = a * 2;
    b = b + a;
    return b;
}

int main(void) {
    int a = 3, b = 4;
    int r = calc(a, b);
    printf("%d %d %d\\n", a, b, r);
    return 0;
}` },
  { d: 'e', t: 'Return the New Value', s: 'A price helper must not touch the caller’s variable.', task: 'Complete withTax so it returns price plus 12% (integer division). The caller decides whether to store it.', ref: `
int withTax(int price) {
    return price + price * 12 / 100;
}`, tests: ['int p = 100;\nint t = withTax(p);\nprintf("%d %d\\n", p, t);', 'printf("%d\\n", withTax(250));'] },
  { d: 'e', t: 'Change the Copy Safely', s: 'A function may change its own copy freely.', task: 'Complete countdown: use n itself as the loop counter (decrease it to 0) and return how many steps it took.', ref: `
int countdown(int n) {
    int steps = 0;
    while (n > 0) {
        n--;
        steps++;
    }
    return steps;
}`, tests: ['int n = 4;\nint s = countdown(n);\nprintf("%d %d\\n", n, s);', 'printf("%d\\n", countdown(0));'] },
  { d: 'e', t: 'Prove the Original Is Safe', s: 'A demo shows a value before and after a call.', task: 'In main, call square(x) and store the result in y, then keep the printf. x must still be 6.', mode: 'program', starter: `#include <stdio.h>

int square(int x) {
    x = x * x;
    return x;
}

int main(void) {
    int x = 6;
    int y = 0;
    // call square here

    printf("x=%d y=%d\\n", x, y);
    return 0;
}`, ref: `
#include <stdio.h>
int square(int x) {
    x = x * x;
    return x;
}
int main(void) {
    int x = 6;
    int y = 0;
    y = square(x);
    printf("x=%d y=%d\\n", x, y);
    return 0;
}`, checks: [must('y\\s*=\\s*square\\s*\\(', 'Store the returned value in y.', 'M_RET_IGNORED')] },
  { d: 'm', k: 'fix', t: 'Expecting the Original to Change', s: 'levelUp should raise the player’s level, but main still prints 1.', task: 'Keep pass-by-value: make levelUp return the new level and update the call in main.', mode: 'program', starter: `#include <stdio.h>

void levelUp(int level) {
    level = level + 1;
}

int main(void) {
    int level = 1;
    levelUp(level);
    levelUp(level);
    printf("%d\\n", level);
    return 0;
}`, ref: `
#include <stdio.h>
int levelUp(int level) {
    return level + 1;
}
int main(void) {
    int level = 1;
    level = levelUp(level);
    level = levelUp(level);
    printf("%d\\n", level);
    return 0;
}`, checks: [not('\\*', 'Solve it with pass-by-value and a return value (no pointers in this task).', 'M_COPY')] },
  { d: 'm', t: 'Clamp a Value', s: 'A volume slider keeps values in range.', task: 'Write clamp returning v limited to [lo, hi]. Do not use pointers.', ref: `
int clamp(int v, int lo, int hi) {
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
}`, tests: ['int v = 120;\nint c = clamp(v, 0, 100);\nprintf("%d %d\\n", v, c);', 'printf("%d\\n", clamp(-3, 0, 10));', 'printf("%d\\n", clamp(5, 0, 10));'] },
  { d: 'm', k: 'trace', t: 'Swap That Does Not Swap', s: 'A swap written with plain int parameters.', task: 'Predict the output.', ref: `
#include <stdio.h>

void swap(int a, int b) {
    int t = a;
    a = b;
    b = t;
    printf("in swap: %d %d\\n", a, b);
}

int main(void) {
    int x = 1, y = 2;
    swap(x, y);
    printf("in main: %d %d\\n", x, y);
    return 0;
}` },
  { d: 'm', t: 'Currency Conversion', s: 'A travel app converts pesos with a rate.', task: 'Write convert returning amount * rate. The caller’s amount must stay the same.', ref: `
double convert(double amount, double rate) {
    amount = amount * rate;
    return amount;
}`, tests: ['double a = 1000.0;\ndouble r = convert(a, 0.018);\nprintf("%.2f %.2f\\n", a, r);', 'printf("%.2f\\n", convert(50.0, 2.0));', 'printf("%.2f\\n", convert(0.0, 99.0));'] },
  { d: 'm', t: 'Digit Reverser', s: 'A puzzle reverses digits using the parameter as scratch space.', task: 'Write int reverseNum(int n) for n ≥ 0 (it may change n freely).', ref: `
int reverseNum(int n) {
    int r = 0;
    while (n > 0) {
        r = r * 10 + n % 10;
        n /= 10;
    }
    return r;
}`, tests: ['int n = 123;\nint r = reverseNum(n);\nprintf("%d %d\\n", n, r);', 'printf("%d\\n", reverseNum(1200));', 'printf("%d\\n", reverseNum(7));'] },
  { d: 'h', t: 'XP for the Next Level', s: 'An RPG computes XP needed for a level.', task: 'Write int xpFor(int level): 100 for level 1; each level needs 50% more than the previous (integer division).', ref: `
int xpFor(int level) {
    int xp = 100;
    while (level > 1) {
        xp = xp + xp / 2;
        level--;
    }
    return xp;
}`, tests: ['printf("%d\\n", xpFor(1));', 'int lv = 3;\nprintf("%d %d\\n", xpFor(lv), lv);', 'printf("%d\\n", xpFor(5));'] },
  { d: 'h', t: 'Normalize an Angle', s: 'A compass keeps angles between 0 and 359.', task: 'Write int normalize(int deg) for any int (including negatives).', ref: `
int normalize(int deg) {
    deg = deg % 360;
    if (deg < 0) deg += 360;
    return deg;
}`, tests: ['printf("%d\\n", normalize(370));', 'int d = -30;\nprintf("%d %d\\n", normalize(d), d);', 'printf("%d\\n", normalize(720));', 'printf("%d\\n", normalize(-725));'] },
  { d: 'h', t: 'Round to a Step', s: 'A price tag rounds to the nearest 5 pesos.', task: 'Write int roundTo(int v, int step) rounding to the nearest multiple (halves round up), for v ≥ 0.', ref: `
int roundTo(int v, int step) {
    int r = v % step;
    if (r * 2 >= step) return v - r + step;
    return v - r;
}`, tests: ['printf("%d\\n", roundTo(12, 5));', 'printf("%d\\n", roundTo(13, 5));', 'printf("%d\\n", roundTo(20, 10));', 'printf("%d\\n", roundTo(0, 3));'] },
  { d: 'h', t: 'Digital Root', s: 'A numerology app repeatedly sums digits until one digit is left.', task: 'Write int digitalRoot(int n) for n ≥ 0.', ref: `
int digitalRoot(int n) {
    while (n >= 10) {
        int s = 0;
        while (n > 0) {
            s += n % 10;
            n /= 10;
        }
        n = s;
    }
    return n;
}`, tests: ['printf("%d\\n", digitalRoot(9875));', 'printf("%d\\n", digitalRoot(5));', 'int n = 38;\nprintf("%d %d\\n", digitalRoot(n), n);'] },
  { d: 'h', t: 'Collatz Steps', s: 'A math visualizer counts Collatz steps.', task: 'Write int collatz(int n) returning the steps to reach 1 (n even → n/2, odd → 3n+1).', ref: `
int collatz(int n) {
    int steps = 0;
    while (n != 1) {
        if (n % 2 == 0) n /= 2;
        else n = 3 * n + 1;
        steps++;
    }
    return steps;
}`, tests: ['printf("%d\\n", collatz(6));', 'printf("%d\\n", collatz(1));', 'int x = 7;\nprintf("%d %d\\n", collatz(x), x);'] },
]

const P22: Spec[] = [
  { d: 'e', k: 'fix', t: 'Send the Address', s: 'A score update needs the address of score. (This is the challenge from the CForge cross-module example.)', task: 'update is given. Write the call so old gets the previous score and score becomes 90.', mode: 'program', starter: `#include <stdio.h>

// given
int update(int *p) {
    int previous = *p;
    *p = 90;
    return previous;
}

int main(void) {
    int score = 75;
    // Write the function call and store the previous score in a variable named old

    printf("old=%d score=%d\\n", old, score);
    return 0;
}`, ref: `
#include <stdio.h>
int update(int *p) {
    int previous = *p;
    *p = 90;
    return previous;
}
int main(void) {
    int score = 75;
    int old = update(&score);
    printf("old=%d score=%d\\n", old, score);
    return 0;
}`, checks: [must('update\\s*\\(\\s*&\\s*score\\s*\\)', 'Pass the address of score with &.', 'M_ADDR_MISSING'), must('old\\s*=\\s*update', 'Store the returned previous score in old.', 'M_RET_IGNORED')] },
  { d: 'e', t: 'Increment Through a Parameter', s: 'A like button adds 1 to the caller’s counter.', task: 'Complete like so the caller’s counter grows by 1.', ref: `
void like(int *count) {
    *count = *count + 1;
}`, tests: ['int c = 0;\nlike(&c);\nlike(&c);\nprintf("%d\\n", c);', 'int c = 41;\nlike(&c);\nprintf("%d\\n", c);'], checks: [must('\\*\\s*count', 'Change *count, not count.', 'M_DEREF_MISSING')] },
  { d: 'e', k: 'trace', t: 'A Real Swap', s: 'Swap through two addresses.', task: 'Predict the output.', ref: `
#include <stdio.h>

void swap(int *a, int *b) {
    int t = *a;
    *a = *b;
    *b = t;
}

int main(void) {
    int x = 1, y = 2;
    swap(&x, &y);
    printf("%d %d\\n", x, y);
    return 0;
}` },
  { d: 'e', t: 'Store the Bigger Value', s: 'A comparison writes its answer into the caller’s variable.', task: 'Complete storeMax so *out gets the larger of a and b.', ref: `
void storeMax(int *out, int a, int b) {
    if (a > b) *out = a;
    else *out = b;
}`, tests: ['int m = 0;\nstoreMax(&m, 4, 9);\nprintf("%d\\n", m);', 'int m = 0;\nstoreMax(&m, 7, 7);\nprintf("%d\\n", m);'] },
  { d: 'e', t: 'Reset with &', s: 'A timer is reset by a helper.', task: 'In main, call reset so timer becomes 0.', mode: 'program', starter: `#include <stdio.h>

void reset(int *t) {
    *t = 0;
}

int main(void) {
    int timer = 37;
    // call reset here

    printf("%d\\n", timer);
    return 0;
}`, ref: `
#include <stdio.h>
void reset(int *t) {
    *t = 0;
}
int main(void) {
    int timer = 37;
    reset(&timer);
    printf("%d\\n", timer);
    return 0;
}`, checks: [must('reset\\s*\\(\\s*&\\s*timer', 'Pass the address: reset(&timer);', 'M_ADDR_MISSING')] },
  { d: 'm', t: 'Swap Two Values', s: 'A sorting step swaps two numbers.', task: 'Write swap so the caller’s two variables exchange values.', ref: `
void swap(int *a, int *b) {
    int t = *a;
    *a = *b;
    *b = t;
}`, tests: ['int x = 3, y = 8;\nswap(&x, &y);\nprintf("%d %d\\n", x, y);', 'int x = 5;\nswap(&x, &x);\nprintf("%d\\n", x);', 'int a = -1, b = 0;\nswap(&a, &b);\nswap(&a, &b);\nprintf("%d %d\\n", a, b);'] },
  { d: 'm', t: 'Quotient and Remainder', s: 'A sharing app splits candies evenly and reports leftovers.', task: 'Write divmod storing a / b in *q and a % b in *r.', ref: `
void divmod(int a, int b, int *q, int *r) {
    *q = a / b;
    *r = a % b;
}`, tests: ['int q, r;\ndivmod(17, 5, &q, &r);\nprintf("%d %d\\n", q, r);', 'int q, r;\ndivmod(10, 2, &q, &r);\nprintf("%d %d\\n", q, r);', 'int q, r;\ndivmod(3, 7, &q, &r);\nprintf("%d %d\\n", q, r);'] },
  { d: 'm', k: 'fix', t: 'Missing & in the Call', s: 'A thermostat does not compile.', task: 'Fix the call in main.', mode: 'program', starter: `#include <stdio.h>

void warmUp(int *temp, int delta) {
    *temp += delta;
}

int main(void) {
    int room = 18;
    warmUp(room, 3);
    printf("%d\\n", room);
    return 0;
}`, ref: `
#include <stdio.h>
void warmUp(int *temp, int delta) {
    *temp += delta;
}
int main(void) {
    int room = 18;
    warmUp(&room, 3);
    printf("%d\\n", room);
    return 0;
}` },
  { d: 'm', k: 'fix', t: 'Missing * in the Function', s: 'halve compiles with an error about pointers and integers.', task: 'Fix the body so the caller’s value is halved (integer division).', starter: `void halve(int *n) {
    n = n / 2;
}`, ref: `
void halve(int *n) {
    *n = *n / 2;
}`, tests: ['int x = 10;\nhalve(&x);\nprintf("%d\\n", x);', 'int x = 7;\nhalve(&x);\nhalve(&x);\nprintf("%d\\n", x);', 'int x = 0;\nhalve(&x);\nprintf("%d\\n", x);'] },
  { d: 'm', t: 'Min and Max of Three', s: 'A weather station reports both the lowest and highest reading.', task: 'Write minMax3 storing the smallest in *mn and the largest in *mx.', ref: `
void minMax3(int a, int b, int c, int *mn, int *mx) {
    *mn = a;
    *mx = a;
    if (b < *mn) *mn = b;
    if (c < *mn) *mn = c;
    if (b > *mx) *mx = b;
    if (c > *mx) *mx = c;
}`, tests: ['int lo, hi;\nminMax3(4, 1, 9, &lo, &hi);\nprintf("%d %d\\n", lo, hi);', 'int lo, hi;\nminMax3(5, 5, 5, &lo, &hi);\nprintf("%d %d\\n", lo, hi);', 'int lo, hi;\nminMax3(-2, 8, -9, &lo, &hi);\nprintf("%d %d\\n", lo, hi);'] },
  { d: 'h', t: 'Minutes to Hours', s: 'A timesheet splits minutes into hours and minutes.', task: 'Write void toHM(int total, int *h, int *m).', ref: `
void toHM(int total, int *h, int *m) {
    *h = total / 60;
    *m = total % 60;
}`, tests: ['int h, m;\ntoHM(135, &h, &m);\nprintf("%d %d\\n", h, m);', 'int h, m;\ntoHM(59, &h, &m);\nprintf("%d %d\\n", h, m);', 'int h, m;\ntoHM(600, &h, &m);\nprintf("%d %d\\n", h, m);'] },
  { d: 'h', t: 'Sort Three in Place', s: 'A podium orders three finishing times.', task: 'Write void sort3(int *a, int *b, int *c) so that *a ≤ *b ≤ *c afterwards.', ref: `
void sort3(int *a, int *b, int *c) {
    int t;
    if (*a > *b) { t = *a; *a = *b; *b = t; }
    if (*b > *c) { t = *b; *b = *c; *c = t; }
    if (*a > *b) { t = *a; *a = *b; *b = t; }
}`, tests: ['int x = 3, y = 1, z = 2;\nsort3(&x, &y, &z);\nprintf("%d %d %d\\n", x, y, z);', 'int x = 9, y = 8, z = 7;\nsort3(&x, &y, &z);\nprintf("%d %d %d\\n", x, y, z);', 'int x = 1, y = 1, z = 0;\nsort3(&x, &y, &z);\nprintf("%d %d %d\\n", x, y, z);'] },
  { d: 'h', t: 'Exchange and Report', s: 'A settings screen changes a value and reports the old one.', task: 'Write int setNew(int *slot, int value) that stores value in *slot and returns the previous value.', ref: `
int setNew(int *slot, int value) {
    int prev = *slot;
    *slot = value;
    return prev;
}`, tests: ['int s = 75;\nint old = setNew(&s, 90);\nprintf("%d %d\\n", old, s);', 'int s = 1;\nsetNew(&s, 2);\nprintf("%d\\n", setNew(&s, 3));', 'int s = 0;\nprintf("%d %d\\n", setNew(&s, 0), s);'] },
  { d: 'h', t: 'Apply a Discount', s: 'A checkout updates the price in place.', task: 'Write void applyDiscount(double *price, int percent).', ref: `
void applyDiscount(double *price, int percent) {
    *price = *price - *price * percent / 100.0;
}`, tests: ['double p = 200.0;\napplyDiscount(&p, 10);\nprintf("%.2f\\n", p);', 'double p = 50.0;\napplyDiscount(&p, 0);\nprintf("%.2f\\n", p);', 'double p = 80.0;\napplyDiscount(&p, 50);\napplyDiscount(&p, 50);\nprintf("%.2f\\n", p);'] },
  { d: 'h', t: 'Withdraw Safely', s: 'An ATM withdraws only if the balance is enough.', task: 'Write int withdraw(int *balance, int amount): if amount > 0 and ≤ *balance, subtract and return 1; otherwise return 0 and leave the balance.', ref: `
int withdraw(int *balance, int amount) {
    if (amount <= 0 || amount > *balance) return 0;
    *balance -= amount;
    return 1;
}`, tests: ['int b = 500;\nint ok = withdraw(&b, 200);\nprintf("%d %d\\n", ok, b);', 'int b = 100;\nprintf("%d %d\\n", withdraw(&b, 150), b);', 'int b = 100;\nprintf("%d\\n", withdraw(&b, -5));'] },
]

const P23: Spec[] = [
  { d: 'e', k: 'trace', t: 'Reading Through const', s: 'A read-only pointer can still read.', task: 'Predict the output.', ref: `
#include <stdio.h>

int twiceOf(const int *p) {
    return *p * 2;
}

int main(void) {
    int v = 21;
    printf("%d\\n", twiceOf(&v));
    return 0;
}` },
  { d: 'e', t: 'Sum Without Changing', s: 'A report reads an array but must not change it.', task: 'Complete sumConst (the parameter is already const).', ref: `
int sumConst(const int *a, int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    return s;
}`, tests: ['int a[] = {1, 2, 3};\nprintf("%d\\n", sumConst(a, 3));', 'int b[] = {-4};\nprintf("%d\\n", sumConst(b, 1));'] },
  { d: 'e', k: 'fix', t: 'Writing Through a Read-Only Pointer', s: 'doubleSum tries to change the const data.', task: 'Keep the const. Compute the doubled sum in a local variable instead of changing the array.', starter: `int doubleSum(const int *a, int n) {
    int s = 0;
    for (int i = 0; i < n; i++) {
        a[i] = a[i] * 2;
        s += a[i];
    }
    return s;
}`, ref: `
int doubleSum(const int *a, int n) {
    int s = 0;
    for (int i = 0; i < n; i++) {
        s += a[i] * 2;
    }
    return s;
}`, tests: ['int a[] = {1, 2};\nprintf("%d %d\\n", doubleSum(a, 2), a[0]);', 'int b[] = {5};\nprintf("%d\\n", doubleSum(b, 1));'], checks: [must('const\\s+int\\s*\\*', 'Keep the parameter const.', 'M_CONST_WRITE')] },
  { d: 'e', t: 'Print a Read-Only List', s: 'A receipt prints items without changing them.', task: 'Complete printAll: print each element followed by a space, then a newline.', ref: `
void printAll(const int *a, int n) {
    for (int i = 0; i < n; i++) printf("%d ", a[i]);
    printf("\\n");
}`, tests: ['int a[] = {4, 5, 6};\nprintAll(a, 3);', 'int b[] = {0};\nprintAll(b, 1);'] },
  { d: 'e', t: 'Count Capitals', s: 'A typing tutor counts capital letters in a const string.', task: 'Complete countUpper.', ref: `
int countUpper(const char *s) {
    int c = 0;
    for (int i = 0; s[i]; i++) if (s[i] >= 'A' && s[i] <= 'Z') c++;
    return c;
}`, tests: ['printf("%d\\n", countUpper("Hello World"));', 'printf("%d\\n", countUpper("abc"));'] },
  { d: 'm', t: 'Find an Index', s: 'A search must not change the list.', task: 'Write int findIndex(const int *a, int n, int v) returning the first index of v or -1. The parameter must be const.', ref: `
int findIndex(const int *a, int n, int v) {
    for (int i = 0; i < n; i++) if (a[i] == v) return i;
    return -1;
}`, tests: ['int a[] = {7, 8, 9};\nprintf("%d\\n", findIndex(a, 3, 9));', 'int a[] = {1};\nprintf("%d\\n", findIndex(a, 1, 2));', 'int a[] = {2, 2};\nprintf("%d\\n", findIndex(a, 2, 2));'], checks: [must('const\\s+int\\s*\\*\\s*a', 'Mark the array parameter const: const int *a.', 'M_CONST_WRITE')] },
  { d: 'm', k: 'fix', t: 'const Where It Should Not Be', s: 'scaleAll must change the array, but someone marked it const.', task: 'Decide: this function must modify the data. Fix the signature so it compiles and doubles every element.', starter: `void scaleAll(const int *a, int n) {
    for (int i = 0; i < n; i++) a[i] *= 2;
}`, ref: `
void scaleAll(int *a, int n) {
    for (int i = 0; i < n; i++) a[i] *= 2;
}`, tests: ['int a[] = {1, 2, 3};\nscaleAll(a, 3);\nprintf("%d %d %d\\n", a[0], a[1], a[2]);', 'int b[] = {-5};\nscaleAll(b, 1);\nprintf("%d\\n", b[0]);', 'int c[] = {0, 1};\nscaleAll(c, 2);\nscaleAll(c, 2);\nprintf("%d\\n", c[1]);'] },
  { d: 'm', t: 'Average of const Doubles', s: 'A lab averages readings without touching them.', task: 'Write double avgConst(const double *a, int n).', ref: `
double avgConst(const double *a, int n) {
    double s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    return s / n;
}`, tests: ['double a[] = {1.0, 2.0, 4.5};\nprintf("%.2f\\n", avgConst(a, 3));', 'double b[] = {9.9};\nprintf("%.2f\\n", avgConst(b, 1));', 'double c[] = {-1.0, 1.0};\nprintf("%.2f\\n", avgConst(c, 2));'], checks: [must('const\\s+double\\s*\\*', 'The parameter should be const double *.', 'M_CONST_WRITE')] },
  { d: 'm', k: 'fix', t: 'Changing the Caller’s Score by Accident', s: 'compare should only read two scores, but it changes one.', task: 'Make both parameters const and fix the body so it returns 1 if *a > *b, -1 if smaller, 0 if equal.', starter: `int compare(int *a, int *b) {
    *a = *a - *b;
    if (*a > 0) return 1;
    if (*a < 0) return -1;
    return 0;
}`, ref: `
int compare(const int *a, const int *b) {
    int d = *a - *b;
    if (d > 0) return 1;
    if (d < 0) return -1;
    return 0;
}`, tests: ['int x = 5, y = 3;\nprintf("%d %d\\n", compare(&x, &y), x);', 'int x = 2, y = 2;\nprintf("%d\\n", compare(&x, &y));', 'int x = 1, y = 9;\nprintf("%d\\n", compare(&x, &y));'], checks: [must('const\\s+int\\s*\\*\\s*a[\\s\\S]*const\\s+int\\s*\\*\\s*b', 'Both parameters should be const int *.', 'M_CONST_WRITE')] },
  { d: 'm', t: 'Count Long Words', s: 'A readability checker counts words longer than k letters.', task: 'Write int countLong(const char *s, int k) (words separated by single spaces).', ref: `
int countLong(const char *s, int k) {
    int c = 0, len = 0;
    for (int i = 0; ; i++) {
        if (s[i] == ' ' || s[i] == '\\0') {
            if (len > k) c++;
            len = 0;
            if (s[i] == '\\0') break;
        } else len++;
    }
    return c;
}`, tests: ['printf("%d\\n", countLong("a short sentence here", 4));', 'printf("%d\\n", countLong("", 1));', 'printf("%d\\n", countLong("tiny", 3));'] },
  { d: 'h', t: 'Maximum of a const Array', s: 'A dashboard finds the peak value.', task: 'Write int maxConst(const int *a, int n) with a const parameter.', ref: `
int maxConst(const int *a, int n) {
    int m = a[0];
    for (int i = 1; i < n; i++) if (a[i] > m) m = a[i];
    return m;
}`, tests: ['int a[] = {3, 7, 2};\nprintf("%d\\n", maxConst(a, 3));', 'int b[] = {-9, -3};\nprintf("%d\\n", maxConst(b, 2));', 'int c[] = {4};\nprintf("%d\\n", maxConst(c, 1));'], checks: [must('const', 'Use a const parameter.', 'M_CONST_WRITE')] },
  { d: 'h', t: 'Word Count', s: 'A text box counts words in read-only text.', task: 'Write int countWords(const char *s) (words separated by one or more spaces).', ref: `
int countWords(const char *s) {
    int c = 0, in = 0;
    for (int i = 0; s[i]; i++) {
        if (s[i] != ' ' && !in) { c++; in = 1; }
        else if (s[i] == ' ') in = 0;
    }
    return c;
}`, tests: ['printf("%d\\n", countWords("hello world"));', 'printf("%d\\n", countWords("   "));', 'printf("%d\\n", countWords(" one  two three "));'], checks: [must('const\\s+char', 'The string parameter should be const char *.', 'M_CONST_WRITE')] },
  { d: 'h', t: 'Palindrome, Read Only', s: 'A word game checks palindromes without changing the word.', task: 'Write int isPalindrome(const char *s).', ref: `
int isPalindrome(const char *s) {
    int n = strlen(s);
    for (int i = 0; i < n / 2; i++) if (s[i] != s[n - 1 - i]) return 0;
    return 1;
}`, tests: ['printf("%d\\n", isPalindrome("racecar"));', 'printf("%d\\n", isPalindrome("ab"));', 'printf("%d\\n", isPalindrome(""));'], checks: [must('const\\s+char', 'Use const char *.', 'M_CONST_WRITE')] },
  { d: 'h', t: 'Uppercase Copy', s: 'A display copies a const name into a buffer in uppercase.', task: 'Write void upperInto(char *dst, const char *src) (dst is large enough).', ref: `
void upperInto(char *dst, const char *src) {
    int i = 0;
    for (; src[i]; i++) dst[i] = toupper(src[i]);
    dst[i] = '\\0';
}`, tests: ['char b[10];\nupperInto(b, "cforge");\nprintf("%s\\n", b);', 'char b[5];\nupperInto(b, "");\nprintf("[%s]\\n", b);', 'char b[8];\nupperInto(b, "a1b2");\nprintf("%s\\n", b);'], checks: [must('const\\s+char\\s*\\*\\s*src', 'The source should be const char *src.', 'M_CONST_WRITE')] },
  { d: 'h', t: 'Dot Product', s: 'A graphics routine multiplies two const vectors.', task: 'Write int dot(const int *a, const int *b, int n).', ref: `
int dot(const int *a, const int *b, int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i] * b[i];
    return s;
}`, tests: ['int a[] = {1, 2, 3};\nint b[] = {4, 5, 6};\nprintf("%d\\n", dot(a, b, 3));', 'int a[] = {0};\nint b[] = {9};\nprintf("%d\\n", dot(a, b, 1));', 'int a[] = {-1, 1};\nint b[] = {1, 1};\nprintf("%d\\n", dot(a, b, 2));'], checks: [must('const[\\s\\S]*const', 'Both vectors are read-only: use const for both.', 'M_CONST_WRITE')] },
]

const P24: Spec[] = [
  { d: 'e', k: 'trace', t: 'Array Changes Stay', s: 'A function changes an array element.', task: 'Predict the output.', ref: `
#include <stdio.h>

void zeroFirst(int a[]) {
    a[0] = 0;
}

int main(void) {
    int nums[3] = {5, 6, 7};
    zeroFirst(nums);
    printf("%d %d\\n", nums[0], nums[1]);
    return 0;
}` },
  { d: 'e', k: 'trace', t: 'sizeof Inside vs Outside', s: 'The size of an array looks different inside a function.', task: 'Predict the output.', ref: `
#include <stdio.h>

void inside(int a[]) {
    int size = sizeof(a);
    printf("%d\\n", size);
}

int main(void) {
    int nums[5] = {1, 2, 3, 4, 5};
    int size = sizeof(nums);
    printf("%d\\n", size);
    inside(nums);
    return 0;
}` },
  { d: 'e', t: 'Zero Every Element', s: 'A whiteboard eraser clears all cells.', task: 'Complete zeroAll.', ref: `
void zeroAll(int a[], int n) {
    for (int i = 0; i < n; i++) a[i] = 0;
}`, tests: ['int a[] = {1, 2, 3};\nzeroAll(a, 3);\nprintf("%d %d %d\\n", a[0], a[1], a[2]);', 'int b[] = {9, 9};\nzeroAll(b, 1);\nprintf("%d %d\\n", b[0], b[1]);'] },
  { d: 'e', t: 'Sum an Array Parameter', s: 'A wallet sums transactions.', task: 'Complete sumArr.', ref: `
int sumArr(int a[], int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    return s;
}`, tests: ['int a[] = {10, 20, 30};\nprintf("%d\\n", sumArr(a, 3));', 'int b[] = {-1, 1};\nprintf("%d\\n", sumArr(b, 2));'] },
  { d: 'e', t: 'Length Until \\0', s: 'A text field counts characters.', task: 'Complete strLen without calling strlen.', ref: `
int strLen(char s[]) {
    int n = 0;
    while (s[n] != '\\0') n++;
    return n;
}`, tests: ['printf("%d\\n", strLen("abc"));', 'printf("%d\\n", strLen(""));'], checks: [not('strlen\\s*\\(', 'Count the characters yourself.')] },
  { d: 'm', t: 'Scale Every Price', s: 'A sale multiplies every price by k.', task: 'Write void scale(int a[], int n, int k).', ref: `
void scale(int a[], int n, int k) {
    for (int i = 0; i < n; i++) a[i] *= k;
}`, tests: ['int a[] = {1, 2, 3};\nscale(a, 3, 10);\nprintf("%d %d %d\\n", a[0], a[1], a[2]);', 'int b[] = {5};\nscale(b, 1, 0);\nprintf("%d\\n", b[0]);', 'int c[] = {2, 2};\nscale(c, 2, -1);\nprintf("%d %d\\n", c[0], c[1]);'] },
  { d: 'm', k: 'fix', t: 'sizeof Gives the Wrong Count', s: 'average uses sizeof inside the function and gets the wrong count.', task: 'Add a parameter n for the number of elements and use it. Tests call average(a, n).', starter: `double average(int a[]) {
    int n = sizeof(a) / sizeof(a[0]);
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    return 1.0 * s / n;
}`, ref: `
double average(int a[], int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    return 1.0 * s / n;
}`, tests: ['int a[] = {2, 4, 6, 8, 10};\nprintf("%.2f\\n", average(a, 5));', 'int b[] = {7};\nprintf("%.2f\\n", average(b, 1));', 'int c[] = {1, 2, 3};\nprintf("%.2f\\n", average(c, 3));'], checks: [not('sizeof\\s*\\(\\s*a\\s*\\)', 'sizeof(a) inside the function gives the pointer size, not the array size.', 'M_ARRAY_SIZE')] },
  { d: 'm', t: 'Uppercase in Place', s: 'A banner turns a word into capitals.', task: 'Write void toUpperStr(char s[]) changing the caller’s string.', ref: `
void toUpperStr(char s[]) {
    for (int i = 0; s[i]; i++) {
        if (s[i] >= 'a' && s[i] <= 'z') s[i] -= 32;
    }
}`, tests: ['char w[] = "hello";\ntoUpperStr(w);\nprintf("%s\\n", w);', 'char w[] = "C1x";\ntoUpperStr(w);\nprintf("%s\\n", w);', 'char w[] = "";\ntoUpperStr(w);\nprintf("[%s]\\n", w);'] },
  { d: 'm', k: 'fix', t: 'Forgot the Terminator', s: 'initials builds a 2-letter string but prints extra characters.', task: 'Fix initials so out is a proper string.', starter: `void initials(char out[], const char *first, const char *last) {
    out[0] = first[0];
    out[1] = last[0];
}`, ref: `
void initials(char out[], const char *first, const char *last) {
    out[0] = first[0];
    out[1] = last[0];
    out[2] = '\\0';
}`, tests: ['char b[3];\ninitials(b, "Grace", "Hopper");\nprintf("%s\\n", b);', 'char b[3];\ninitials(b, "x", "y");\nint len = strlen(b);\nprintf("%s|%d\\n", b, len);'] },
  { d: 'm', t: 'Count Above a Threshold', s: 'A fitness app counts days above 10,000 steps.', task: 'Write int countAbove(int a[], int n, int t).', ref: `
int countAbove(int a[], int n, int t) {
    int c = 0;
    for (int i = 0; i < n; i++) if (a[i] > t) c++;
    return c;
}`, tests: ['int a[] = {9000, 12000, 15000};\nprintf("%d\\n", countAbove(a, 3, 10000));', 'int b[] = {1, 2};\nprintf("%d\\n", countAbove(b, 2, 5));', 'int c[] = {5, 5};\nprintf("%d\\n", countAbove(c, 2, 4));'] },
  { d: 'h', t: 'Reverse a String', s: 'A mirror effect reverses text in place.', task: 'Write void reverseStr(char s[]).', ref: `
void reverseStr(char s[]) {
    int n = strlen(s);
    for (int i = 0; i < n / 2; i++) {
        char t = s[i];
        s[i] = s[n - 1 - i];
        s[n - 1 - i] = t;
    }
}`, tests: ['char w[] = "abc";\nreverseStr(w);\nprintf("%s\\n", w);', 'char w[] = "ab";\nreverseStr(w);\nprintf("%s\\n", w);', 'char w[] = "";\nreverseStr(w);\nprintf("[%s]\\n", w);'] },
  { d: 'h', t: 'Remove a Value', s: 'A to-do list removes all items with a given ID.', task: 'Write int removeValue(int a[], int n, int v) that removes every v (keeping order) and returns the new count.', ref: `
int removeValue(int a[], int n, int v) {
    int k = 0;
    for (int i = 0; i < n; i++) {
        if (a[i] != v) a[k++] = a[i];
    }
    return k;
}`, tests: ['int a[] = {1, 2, 1, 3};\nint n = removeValue(a, 4, 1);\nprintf("%d: %d %d\\n", n, a[0], a[1]);', 'int b[] = {5, 5};\nprintf("%d\\n", removeValue(b, 2, 5));', 'int c[] = {4, 6};\nprintf("%d\\n", removeValue(c, 2, 9));'] },
  { d: 'h', t: 'Capitalize Each Word', s: 'A title formatter capitalizes the first letter of each word.', task: 'Write void capWords(char s[]).', ref: `
void capWords(char s[]) {
    for (int i = 0; s[i]; i++) {
        if ((i == 0 || s[i - 1] == ' ') && s[i] >= 'a' && s[i] <= 'z') s[i] -= 32;
    }
}`, tests: ['char t[] = "the c book";\ncapWords(t);\nprintf("%s\\n", t);', 'char t[] = "a";\ncapWords(t);\nprintf("%s\\n", t);', 'char t[] = "x  y";\ncapWords(t);\nprintf("%s\\n", t);'] },
  { d: 'h', t: 'Rotate Left', s: 'A slideshow moves the first slide to the end.', task: 'Write void rotateLeft(int a[], int n).', ref: `
void rotateLeft(int a[], int n) {
    if (n <= 1) return;
    int first = a[0];
    for (int i = 0; i < n - 1; i++) a[i] = a[i + 1];
    a[n - 1] = first;
}`, tests: ['int a[] = {1, 2, 3};\nrotateLeft(a, 3);\nprintf("%d %d %d\\n", a[0], a[1], a[2]);', 'int b[] = {9};\nrotateLeft(b, 1);\nprintf("%d\\n", b[0]);', 'int c[] = {1, 2};\nrotateLeft(c, 2);\nprintf("%d %d\\n", c[0], c[1]);'] },
  { d: 'h', t: 'Most Frequent Value', s: 'A poll finds the most common answer (smallest value on ties).', task: 'Write int mostFrequent(int a[], int n).', ref: `
int mostFrequent(int a[], int n) {
    int best = a[0], bestC = 0;
    for (int i = 0; i < n; i++) {
        int c = 0;
        for (int j = 0; j < n; j++) if (a[j] == a[i]) c++;
        if (c > bestC || (c == bestC && a[i] < best)) {
            best = a[i];
            bestC = c;
        }
    }
    return best;
}`, tests: ['int a[] = {3, 1, 3, 2};\nprintf("%d\\n", mostFrequent(a, 4));', 'int b[] = {5, 4};\nprintf("%d\\n", mostFrequent(b, 2));', 'int c[] = {7};\nprintf("%d\\n", mostFrequent(c, 1));'] },
]

const PT = `typedef struct {
    int x;
    int y;
} Point;
`
const RT = `typedef struct {
    int w;
    int h;
} Rect;
`
const HERO = `typedef struct {
    char name[12];
    int hp;
} Hero;
`

const P25: Spec[] = [
  { d: 'e', k: 'trace', t: 'Struct Copy', s: 'A struct is passed by value.', task: 'Predict the output.', ref: `
#include <stdio.h>

${PT}
void moveRight(Point p) {
    p.x = p.x + 5;
}

int main(void) {
    Point a = {1, 2};
    moveRight(a);
    printf("%d %d\\n", a.x, a.y);
    return 0;
}` },
  { d: 'e', k: 'trace', t: 'Struct Through a Pointer', s: 'Now the function receives the address.', task: 'Predict the output.', ref: `
#include <stdio.h>

${PT}
void moveRight(Point *p) {
    p->x = p->x + 5;
}

int main(void) {
    Point a = {1, 2};
    moveRight(&a);
    printf("%d %d\\n", a.x, a.y);
    return 0;
}` },
  { d: 'e', t: 'Area of a Rect (by value)', s: 'Reading a small struct by value is fine.', task: 'Complete area.', ref: `
${RT}
int area(Rect r) {
    return r.w * r.h;
}`, tests: ['Rect r = {3, 4};\nprintf("%d\\n", area(r));', 'Rect r = {0, 9};\nprintf("%d\\n", area(r));'] },
  { d: 'e', t: 'Grow a Rect (by pointer)', s: 'A window grows by d pixels on each side.', task: 'Complete grow so the caller’s Rect changes.', ref: `
${RT}
void grow(Rect *r, int d) {
    r->w += d;
    r->h += d;
}`, tests: ['Rect r = {10, 20};\ngrow(&r, 5);\nprintf("%d %d\\n", r.w, r.h);', 'Rect r = {1, 1};\ngrow(&r, 0);\nprintf("%d %d\\n", r.w, r.h);'], checks: [must('->', 'Use -> with a struct pointer.', 'M_STRUCT_COPY')] },
  { d: 'e', t: 'Print a Point', s: 'A map prints coordinates.', task: 'Complete printPoint so it prints "(x, y)".', ref: `
${PT}
void printPoint(Point p) {
    printf("(%d, %d)\\n", p.x, p.y);
}`, tests: ['Point p = {3, -1};\nprintPoint(p);', 'Point p = {0, 0};\nprintPoint(p);'] },
  { d: 'm', k: 'fix', t: 'Healing a Copy', s: 'heal runs but the hero’s hp never changes.', task: 'Change heal to take a pointer and update the body. Tests call heal(&h, amount).', starter: `${HERO}
void heal(Hero h, int amount) {
    h.hp = h.hp + amount;
}`, ref: `
${HERO}
void heal(Hero *h, int amount) {
    h->hp = h->hp + amount;
}`, tests: ['Hero h = {"Ana", 50};\nheal(&h, 20);\nprintf("%s %d\\n", h.name, h.hp);', 'Hero h = {"Bo", 1};\nheal(&h, 0);\nheal(&h, 9);\nprintf("%d\\n", h.hp);', 'Hero h = {"Cy", 100};\nheal(&h, -30);\nprintf("%d\\n", h.hp);'] },
  { d: 'm', t: 'Midpoint Returns a New Struct', s: 'A drawing tool finds the middle of two points.', task: 'Write Point midpoint(Point a, Point b) returning a new Point (integer division).', ref: `
${PT}
Point midpoint(Point a, Point b) {
    Point m;
    m.x = (a.x + b.x) / 2;
    m.y = (a.y + b.y) / 2;
    return m;
}`, tests: ['Point a = {0, 0}, b = {4, 6};\nPoint m = midpoint(a, b);\nprintf("%d %d\\n", m.x, m.y);', 'Point a = {-2, 2}, b = {2, -2};\nPoint m = midpoint(a, b);\nprintf("%d %d\\n", m.x, m.y);', 'Point a = {1, 1}, b = {1, 1};\nPoint m = midpoint(a, b);\nprintf("%d %d %d\\n", m.x, a.x, b.x);'] },
  { d: 'm', t: 'Give a Raise', s: 'Payroll raises an employee’s salary.', task: 'Write void applyRaise(Employee *e, int pct) (integer math).', ref: `
typedef struct {
    int id;
    int salary;
} Employee;

void applyRaise(Employee *e, int pct) {
    e->salary = e->salary + e->salary * pct / 100;
}`, tests: ['Employee e = {7, 20000};\napplyRaise(&e, 10);\nprintf("%d %d\\n", e.id, e.salary);', 'Employee e = {1, 100};\napplyRaise(&e, 0);\nprintf("%d\\n", e.salary);', 'Employee e = {2, 1000};\napplyRaise(&e, 50);\napplyRaise(&e, 50);\nprintf("%d\\n", e.salary);'] },
  { d: 'm', t: 'Point Inside a Rect', s: 'A click handler checks if a click is inside a button at the origin.', task: 'Write int isInside(Rect r, Point p): 1 if 0 ≤ x < w and 0 ≤ y < h.', ref: `
${PT}
${RT}
int isInside(Rect r, Point p) {
    return p.x >= 0 && p.x < r.w && p.y >= 0 && p.y < r.h;
}`, tests: ['Rect r = {10, 5};\nPoint p = {3, 4};\nprintf("%d\\n", isInside(r, p));', 'Rect r = {10, 5};\nPoint p = {10, 0};\nprintf("%d\\n", isInside(r, p));', 'Rect r = {1, 1};\nPoint p = {0, 0};\nprintf("%d\\n", isInside(r, p));'] },
  { d: 'm', k: 'fix', t: 'Dot on a Pointer', s: 'reset uses . on a struct pointer and does not compile.', task: 'Fix the member access.', starter: `${PT}
void reset(Point *p) {
    p.x = 0;
    p.y = 0;
}`, ref: `
${PT}
void reset(Point *p) {
    p->x = 0;
    p->y = 0;
}`, tests: ['Point a = {5, 6};\nreset(&a);\nprintf("%d %d\\n", a.x, a.y);', 'Point a = {0, 1};\nreset(&a);\nprintf("%d\\n", a.y);'] },
  { d: 'h', t: 'Level Up', s: 'A player gains a level when XP is enough.', task: 'Write void levelUp(Player *p): while p->xp ≥ 100, subtract 100 and add 1 to p->level.', ref: `
typedef struct {
    int level;
    int xp;
} Player;

void levelUp(Player *p) {
    while (p->xp >= 100) {
        p->xp -= 100;
        p->level++;
    }
}`, tests: ['Player p = {1, 250};\nlevelUp(&p);\nprintf("%d %d\\n", p.level, p.xp);', 'Player p = {3, 99};\nlevelUp(&p);\nprintf("%d %d\\n", p.level, p.xp);', 'Player p = {1, 100};\nlevelUp(&p);\nprintf("%d %d\\n", p.level, p.xp);'] },
  { d: 'h', t: 'Cheapest Item', s: 'A comparison returns the cheaper of two items (first one on ties).', task: 'Write Item cheaper(Item a, Item b).', ref: `
typedef struct {
    char name[10];
    int price;
} Item;

Item cheaper(Item a, Item b) {
    if (b.price < a.price) return b;
    return a;
}`, tests: ['Item a = {"pen", 30}, b = {"ink", 25};\nItem c = cheaper(a, b);\nprintf("%s %d\\n", c.name, c.price);', 'Item a = {"x", 5}, b = {"y", 5};\nprintf("%s\\n", cheaper(a, b).name);', 'Item a = {"cup", 10}, b = {"mug", 99};\nItem c = cheaper(a, b);\nprintf("%s\\n", c.name);'] },
  { d: 'h', t: 'Transfer Between Accounts', s: 'A bank moves money between two accounts.', task: 'Write int transfer(Account *from, Account *to, int amount): only if amount > 0 and from->balance ≥ amount; returns 1 on success, 0 otherwise.', ref: `
typedef struct {
    int id;
    int balance;
} Account;

int transfer(Account *from, Account *to, int amount) {
    if (amount <= 0 || from->balance < amount) return 0;
    from->balance -= amount;
    to->balance += amount;
    return 1;
}`, tests: ['Account a = {1, 500}, b = {2, 100};\nint ok = transfer(&a, &b, 200);\nprintf("%d %d %d\\n", ok, a.balance, b.balance);', 'Account a = {1, 50}, b = {2, 0};\nprintf("%d %d\\n", transfer(&a, &b, 60), a.balance);', 'Account a = {1, 10}, b = {2, 10};\nprintf("%d\\n", transfer(&a, &b, 0));'] },
  { d: 'h', t: 'Squared Distance', s: 'A game checks how far two characters are.', task: 'Write int dist2(Point a, Point b) returning (dx² + dy²).', ref: `
${PT}
int dist2(Point a, Point b) {
    int dx = a.x - b.x;
    int dy = a.y - b.y;
    return dx * dx + dy * dy;
}`, tests: ['Point a = {0, 0}, b = {3, 4};\nprintf("%d\\n", dist2(a, b));', 'Point a = {1, 1}, b = {1, 1};\nprintf("%d\\n", dist2(a, b));', 'Point a = {-1, 2}, b = {2, -2};\nprintf("%d\\n", dist2(a, b));'] },
  { d: 'h', t: 'Simplify a Fraction', s: 'A math tutor simplifies fractions in place.', task: 'Write void simplify(Fraction *f) dividing num and den by their GCD (den > 0, num ≥ 0).', ref: `
typedef struct {
    int num;
    int den;
} Fraction;

void simplify(Fraction *f) {
    int a = f->num, b = f->den;
    while (b != 0) {
        int t = a % b;
        a = b;
        b = t;
    }
    if (a == 0) return;
    f->num /= a;
    f->den /= a;
}`, tests: ['Fraction f = {6, 8};\nsimplify(&f);\nprintf("%d/%d\\n", f.num, f.den);', 'Fraction f = {5, 7};\nsimplify(&f);\nprintf("%d/%d\\n", f.num, f.den);', 'Fraction f = {10, 5};\nsimplify(&f);\nprintf("%d/%d\\n", f.num, f.den);'] },
]

const P26: Spec[] = [
  { d: 'e', k: 'trace', t: 'Passing a Function', s: 'A function receives another function to call.', task: 'Predict the output.', ref: `
#include <stdio.h>

int square(int x) {
    return x * x;
}

int negate(int x) {
    return -x;
}

int apply(int (*f)(int), int v) {
    return f(v);
}

int main(void) {
    printf("%d\\n", apply(square, 4));
    printf("%d\\n", apply(negate, 4));
    return 0;
}` },
  { d: 'e', t: 'Write apply', s: 'A calculator applies any one-number operation.', task: 'Complete apply so it calls f with v and returns the result.', ref: `
// @given
int triple(int x) {
    return x * 3;
}

int apply(int (*f)(int), int v) {
    return f(v);
}`, tests: ['printf("%d\\n", apply(triple, 5));', 'printf("%d\\n", apply(triple, apply(triple, 1)));'] },
  { d: 'e', t: 'Pick the Operation', s: 'A tiny calculator chooses add or subtract.', task: 'In main, call calc twice: once with add, once with sub, so the output is "7" then "3".', mode: 'program', starter: `#include <stdio.h>

int add(int a, int b) {
    return a + b;
}

int sub(int a, int b) {
    return a - b;
}

int calc(int (*op)(int, int), int a, int b) {
    return op(a, b);
}

int main(void) {
    // print calc(..., 5, 2) using add, then using sub

    return 0;
}`, ref: `
#include <stdio.h>
int add(int a, int b) {
    return a + b;
}
int sub(int a, int b) {
    return a - b;
}
int calc(int (*op)(int, int), int a, int b) {
    return op(a, b);
}
int main(void) {
    printf("%d\\n", calc(add, 5, 2));
    printf("%d\\n", calc(sub, 5, 2));
    return 0;
}`, checks: [must('calc\\s*\\(\\s*add\\s*,', 'Pass add by name.', 'M_FNPTR'), must('calc\\s*\\(\\s*sub\\s*,', 'Pass sub by name.', 'M_FNPTR')] },
  { d: 'e', k: 'trace', t: 'How Many Callbacks?', s: 'A loop calls a callback for each element.', task: 'Predict the output.', ref: `
#include <stdio.h>

void show(int x) {
    printf("[%d]", x);
}

void each(int *a, int n, void (*f)(int)) {
    for (int i = 0; i < n; i++) f(a[i]);
    printf("\\n");
}

int main(void) {
    int a[3] = {4, 5, 6};
    each(a, 3, show);
    each(a, 1, show);
    return 0;
}` },
  { d: 'e', t: 'forEach', s: 'A logger prints every element using a callback.', task: 'Complete forEach so f is called for every element.', ref: `
// @given
void printTwice(int x) {
    printf("%d%d ", x, x);
}

void forEach(int *a, int n, void (*f)(int)) {
    for (int i = 0; i < n; i++) f(a[i]);
}`, tests: ['int a[] = {1, 2};\nforEach(a, 2, printTwice);\nprintf("\\n");', 'int b[] = {9};\nforEach(b, 1, printTwice);\nprintf("\\n");'] },
  { d: 'm', t: 'Reduce', s: 'A stats tool folds an array with any combining rule.', task: 'Write int reduce(int *a, int n, int (*f)(int, int), int init).', ref: `
// @given
int add(int a, int b) {
    return a + b;
}

// @given
int maxOf(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}

int reduce(int *a, int n, int (*f)(int, int), int init) {
    int acc = init;
    for (int i = 0; i < n; i++) acc = f(acc, a[i]);
    return acc;
}`, tests: ['int a[] = {1, 2, 3};\nprintf("%d\\n", reduce(a, 3, add, 0));', 'int a[] = {4, 9, 2};\nprintf("%d\\n", reduce(a, 3, maxOf, -1000));', 'int a[] = {5};\nprintf("%d\\n", reduce(a, 0, add, 7));'] },
  { d: 'm', t: 'Map in Place', s: 'An image filter changes every pixel value.', task: 'Write void mapInPlace(int *a, int n, int (*f)(int)).', ref: `
// @given
int dim(int v) {
    return v / 2;
}

void mapInPlace(int *a, int n, int (*f)(int)) {
    for (int i = 0; i < n; i++) a[i] = f(a[i]);
}`, tests: ['int a[] = {100, 50, 7};\nmapInPlace(a, 3, dim);\nprintf("%d %d %d\\n", a[0], a[1], a[2]);', 'int a[] = {8};\nmapInPlace(a, 1, dim);\nmapInPlace(a, 1, dim);\nprintf("%d\\n", a[0]);'] },
  { d: 'm', k: 'fix', t: 'Calling Instead of Passing', s: 'The call passes square(3) instead of the function.', task: 'Fix the call in main so it prints 9 then 16.', mode: 'program', starter: `#include <stdio.h>

int square(int x) {
    return x * x;
}

int apply(int (*f)(int), int v) {
    return f(v);
}

int main(void) {
    printf("%d\\n", apply(square(3), 3));
    printf("%d\\n", apply(square, 4));
    return 0;
}`, ref: `
#include <stdio.h>
int square(int x) {
    return x * x;
}
int apply(int (*f)(int), int v) {
    return f(v);
}
int main(void) {
    printf("%d\\n", apply(square, 3));
    printf("%d\\n", apply(square, 4));
    return 0;
}` },
  { d: 'm', t: 'Count If', s: 'A filter counts values that pass a test.', task: 'Write int countIf(int *a, int n, int (*pred)(int)).', ref: `
// @given
int isNeg(int x) {
    return x < 0;
}

int countIf(int *a, int n, int (*pred)(int)) {
    int c = 0;
    for (int i = 0; i < n; i++) if (pred(a[i])) c++;
    return c;
}`, tests: ['int a[] = {-1, 2, -3};\nprintf("%d\\n", countIf(a, 3, isNeg));', 'int a[] = {1};\nprintf("%d\\n", countIf(a, 1, isNeg));', 'int a[] = {-5, -5};\nprintf("%d\\n", countIf(a, 2, isNeg));'] },
  { d: 'm', t: 'Compose Two Functions', s: 'A pipeline applies g, then f.', task: 'Write int compose(int (*f)(int), int (*g)(int), int x) returning f(g(x)).', ref: `
// @given
int inc(int x) {
    return x + 1;
}

// @given
int dbl(int x) {
    return x * 2;
}

int compose(int (*f)(int), int (*g)(int), int x) {
    return f(g(x));
}`, tests: ['printf("%d\\n", compose(inc, dbl, 5));', 'printf("%d\\n", compose(dbl, inc, 5));', 'printf("%d\\n", compose(inc, inc, 0));'] },
  { d: 'h', t: 'Find First Matching', s: 'A search returns the index of the first value passing a test.', task: 'Write int findFirstIf(int *a, int n, int (*pred)(int)) returning the index or -1. Also write int isEven(int x) used by the tests.', ref: `
int isEven(int x) {
    return x % 2 == 0;
}

int findFirstIf(int *a, int n, int (*pred)(int)) {
    for (int i = 0; i < n; i++) if (pred(a[i])) return i;
    return -1;
}`, tests: ['int a[] = {3, 5, 8, 10};\nprintf("%d\\n", findFirstIf(a, 4, isEven));', 'int a[] = {1, 3};\nprintf("%d\\n", findFirstIf(a, 2, isEven));', 'int a[] = {2};\nprintf("%d\\n", findFirstIf(a, 1, isEven));'] },
  { d: 'h', t: 'Sort with a Comparator', s: 'A leaderboard sorts with a custom rule.', task: 'Write void sortBy(int *a, int n, int (*before)(int, int)) (bubble sort: swap when before(a[j+1], a[j]) is true). Also write int desc(int x, int y) returning x > y.', ref: `
int desc(int x, int y) {
    return x > y;
}

void sortBy(int *a, int n, int (*before)(int, int)) {
    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - 1 - i; j++) {
            if (before(a[j + 1], a[j])) {
                int t = a[j];
                a[j] = a[j + 1];
                a[j + 1] = t;
            }
        }
    }
}`, tests: ['int a[] = {3, 9, 1, 5};\nsortBy(a, 4, desc);\nprintf("%d %d %d %d\\n", a[0], a[1], a[2], a[3]);', 'int a[] = {1};\nsortBy(a, 1, desc);\nprintf("%d\\n", a[0]);', 'int a[] = {2, 2, 3};\nsortBy(a, 3, desc);\nprintf("%d %d %d\\n", a[0], a[1], a[2]);'] },
  { d: 'h', t: 'Apply N Times', s: 'A growth simulation applies one step many times.', task: 'Write int applyN(int (*f)(int), int x, int n) applying f n times.', ref: `
// @given
int grow(int x) {
    return x * 2 + 1;
}

int applyN(int (*f)(int), int x, int n) {
    for (int i = 0; i < n; i++) x = f(x);
    return x;
}`, tests: ['printf("%d\\n", applyN(grow, 0, 3));', 'printf("%d\\n", applyN(grow, 5, 0));', 'printf("%d\\n", applyN(grow, 1, 4));'] },
  { d: 'h', t: 'Max by Key', s: 'A ranking compares values by a computed key.', task: 'Write int maxByKey(int *a, int n, int (*key)(int)) returning the element with the largest key (first on ties). Also write int absKey(int x).', ref: `
int absKey(int x) {
    if (x < 0) {
        return -x;
    }
    return x;
}

int maxByKey(int *a, int n, int (*key)(int)) {
    int best = a[0];
    for (int i = 1; i < n; i++) if (key(a[i]) > key(best)) best = a[i];
    return best;
}`, tests: ['int a[] = {3, -7, 5};\nprintf("%d\\n", maxByKey(a, 3, absKey));', 'int a[] = {2, -2};\nprintf("%d\\n", maxByKey(a, 2, absKey));', 'int a[] = {0};\nprintf("%d\\n", maxByKey(a, 1, absKey));'] },
  { d: 'h', t: 'Count Characters by Rule', s: 'A validator counts characters matching a rule.', task: 'Write int countChars(const char *s, int (*test)(char)) and int isVowel(char c) (lowercase a, e, i, o, u).', ref: `
int isVowel(char c) {
    return c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u';
}

int countChars(const char *s, int (*test)(char)) {
    int c = 0;
    for (int i = 0; s[i]; i++) if (test(s[i])) c++;
    return c;
}`, tests: ['printf("%d\\n", countChars("education", isVowel));', 'printf("%d\\n", countChars("xyz", isVowel));', 'printf("%d\\n", countChars("", isVowel));'] },
]

const P27: Spec[] = [
  { d: 'e', t: 'One Result: Return It', s: 'A tool needs the larger of two numbers.', task: 'Design largest(a, b). The test uses the result in an expression, so choose the simplest strategy.', hideSig: true, ref: `
int largest(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}`, tests: ['printf("%d\\n", largest(3, 8) + 1);', 'printf("%d\\n", largest(-1, -2));'], checks: [not('\\*', 'One result needs no pointer: return it.', 'M_STRATEGY')] },
  { d: 'e', t: 'Change the Caller: Pointer', s: 'A counter must go up in the caller.', task: 'Design addOne. The test calls addOne(&count).', hideSig: true, ref: `
void addOne(int *count) {
    (*count)++;
}`, tests: ['int c = 4;\naddOne(&c);\nprintf("%d\\n", c);', 'int c = 0;\naddOne(&c);\naddOne(&c);\nprintf("%d\\n", c);'] },
  { d: 'e', t: 'Read-Only Data: const', s: 'A total reads an array without changing it.', task: 'Design total(arr, n) with the safest parameter for read-only data.', hideSig: true, ref: `
int total(const int *arr, int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += arr[i];
    return s;
}`, tests: ['int a[] = {1, 2};\nprintf("%d\\n", total(a, 2));', 'int a[] = {5};\nprintf("%d\\n", total(a, 1));'], checks: [must('const', 'Read-only data should be passed as const.', 'M_STRATEGY')] },
  { d: 'e', t: 'Two Results: Out Parameters', s: 'A splitter returns both halves of a number.', task: 'Design splitHalves(n, ...). The test calls splitHalves(9, &a, &b) expecting 4 and 5.', hideSig: true, ref: `
void splitHalves(int n, int *lo, int *hi) {
    *lo = n / 2;
    *hi = n - n / 2;
}`, tests: ['int a, b;\nsplitHalves(9, &a, &b);\nprintf("%d %d\\n", a, b);', 'int a, b;\nsplitHalves(10, &a, &b);\nprintf("%d %d\\n", a, b);'] },
  { d: 'e', t: 'Struct to Read: Value Is Fine', s: 'A label prints a small struct.', task: 'Design label(Point p) that prints "x,y". The test passes a Point by value.', hideSig: true, ref: `
${PT}
void label(Point p) {
    printf("%d,%d\\n", p.x, p.y);
}`, tests: ['Point p = {1, 2};\nlabel(p);', 'Point p = {-5, 0};\nlabel(p);'] },
  { d: 'm', t: 'Statistics in One Call', s: 'A sensor report needs min, max and average.', task: 'Design stats(a, n, ...) that gives back min and max through pointers and returns the average as a double. Look at the sample call.', hideSig: true, ref: `
double stats(const int *a, int n, int *mn, int *mx) {
    int s = 0;
    *mn = a[0];
    *mx = a[0];
    for (int i = 0; i < n; i++) {
        s += a[i];
        if (a[i] < *mn) *mn = a[i];
        if (a[i] > *mx) *mx = a[i];
    }
    return 1.0 * s / n;
}`, tests: ['int a[] = {4, 1, 7};\nint lo, hi;\ndouble avg = stats(a, 3, &lo, &hi);\nprintf("%d %d %.2f\\n", lo, hi, avg);', 'int a[] = {5};\nint lo, hi;\nprintf("%.2f\\n", stats(a, 1, &lo, &hi));\nprintf("%d %d\\n", lo, hi);', 'int a[] = {-2, 2};\nint lo, hi;\nstats(a, 2, &lo, &hi);\nprintf("%d %d\\n", lo, hi);'] },
  { d: 'm', t: 'Update a Record', s: 'A gradebook updates a student’s best score.', task: 'Design updateBest(...) taking a Student record and a new score; best must change only if the new score is higher. The test calls updateBest(&s, 88).', hideSig: true, ref: `
typedef struct {
    int id;
    int best;
} Student;

void updateBest(Student *s, int score) {
    if (score > s->best) s->best = score;
}`, tests: ['Student s = {1, 70};\nupdateBest(&s, 88);\nprintf("%d\\n", s.best);', 'Student s = {2, 90};\nupdateBest(&s, 85);\nprintf("%d\\n", s.best);', 'Student s = {3, 0};\nupdateBest(&s, 0);\nprintf("%d\\n", s.best);'] },
  { d: 'm', t: 'Normalize Text In Place', s: 'A search box lowercases a query in place.', task: 'Design lowerInPlace(...) for a char array. The test passes a char array.', hideSig: true, ref: `
void lowerInPlace(char *s) {
    for (int i = 0; s[i]; i++) s[i] = tolower(s[i]);
}`, tests: ['char q[] = "HeLLo";\nlowerInPlace(q);\nprintf("%s\\n", q);', 'char q[] = "ABC123";\nlowerInPlace(q);\nprintf("%s\\n", q);', 'char q[] = "";\nlowerInPlace(q);\nprintf("[%s]\\n", q);'] },
  { d: 'm', t: 'Swap Records', s: 'A seating chart swaps two seats (structs).', task: 'Design swapSeats(...). The test calls swapSeats(&a, &b) with two Seat structs.', hideSig: true, ref: `
typedef struct {
    int row;
    char name[8];
} Seat;

void swapSeats(Seat *a, Seat *b) {
    Seat t = *a;
    *a = *b;
    *b = t;
}`, tests: ['Seat a = {1, "Ana"}, b = {2, "Ben"};\nswapSeats(&a, &b);\nprintf("%d %s %d %s\\n", a.row, a.name, b.row, b.name);', 'Seat a = {5, "x"}, b = {6, "y"};\nswapSeats(&a, &b);\nswapSeats(&a, &b);\nprintf("%s\\n", a.name);'] },
  { d: 'm', t: 'Validate and Report', s: 'A sign-up form returns a status and the error position.', task: 'Design firstNonDigit(...) returning 1 if the string is all digits; otherwise 0 and the index of the first non-digit through a pointer. The test calls firstNonDigit("12a4", &pos).', hideSig: true, ref: `
int firstNonDigit(const char *s, int *pos) {
    for (int i = 0; s[i]; i++) {
        if (s[i] < '0' || s[i] > '9') {
            *pos = i;
            return 0;
        }
    }
    return 1;
}`, tests: ['int pos = -1;\nint ok = firstNonDigit("12a4", &pos);\nprintf("%d %d\\n", ok, pos);', 'int pos = -1;\nprintf("%d %d\\n", firstNonDigit("2025", &pos), pos);', 'int pos = -1;\nfirstNonDigit("x", &pos);\nprintf("%d\\n", pos);'] },
  { d: 'h', t: 'Bank Statement', s: 'An account applies deposits (positive) and withdrawals (negative); withdrawals that would go below zero are rejected and counted.', task: 'Design applyAll(...): the test calls applyAll(&acc, tx, n) and expects the number of rejected transactions as the return value.', hideSig: true, ref: `
typedef struct {
    int id;
    int balance;
} Account;

int applyAll(Account *acc, const int *tx, int n) {
    int rejected = 0;
    for (int i = 0; i < n; i++) {
        if (acc->balance + tx[i] < 0) rejected++;
        else acc->balance += tx[i];
    }
    return rejected;
}`, tests: ['Account a = {1, 100};\nint tx[] = {50, -200, -100, 20};\nint r = applyAll(&a, tx, 4);\nprintf("%d %d\\n", r, a.balance);', 'Account a = {2, 0};\nint tx[] = {-1};\nprintf("%d %d\\n", applyAll(&a, tx, 1), a.balance);', 'Account a = {3, 10};\nint tx[] = {1, 2, 3};\napplyAll(&a, tx, 3);\nprintf("%d\\n", a.balance);'] },
  { d: 'h', t: 'Parse a Time String', s: 'A clock app reads "HH:MM".', task: 'Design parseTime(...): the test calls parseTime("07:45", &h, &m) and expects 1 on success (and 0 if the format is wrong, e.g. missing colon).', hideSig: true, ref: `
int parseTime(const char *s, int *h, int *m) {
    if (strlen(s) != 5 || s[2] != ':') return 0;
    *h = (s[0] - '0') * 10 + (s[1] - '0');
    *m = (s[3] - '0') * 10 + (s[4] - '0');
    return 1;
}`, tests: ['int h, m;\nint ok = parseTime("07:45", &h, &m);\nprintf("%d %d %d\\n", ok, h, m);', 'int h = -1, m = -1;\nprintf("%d %d\\n", parseTime("0745", &h, &m), h);', 'int h, m;\nparseTime("23:05", &h, &m);\nprintf("%d %d\\n", h, m);'] },
  { d: 'h', t: 'Top Scorer', s: 'A league finds the best player and returns where they are.', task: 'Design topScorer(...): the test passes an array of Player structs and n, and expects a pointer to the best player (first on ties).', hideSig: true, ref: `
typedef struct {
    char name[8];
    int goals;
} Player;

Player *topScorer(Player *p, int n) {
    Player *best = p;
    for (int i = 1; i < n; i++) if (p[i].goals > best->goals) best = &p[i];
    return best;
}`, tests: ['Player t[3] = {{"Ana", 3}, {"Bo", 7}, {"Cy", 7}};\nPlayer *b = topScorer(t, 3);\nprintf("%s %d\\n", b->name, b->goals);', 'Player t[1] = {{"Dee", 0}};\nprintf("%s\\n", topScorer(t, 1)->name);', 'Player t[2] = {{"E", 1}, {"F", 2}};\ntopScorer(t, 2)->goals = 0;\nprintf("%d\\n", t[1].goals);'] },
  { d: 'h', t: 'Build a Summary String', s: 'A receipt writes "n items, total T" into a caller buffer.', task: 'Design summarize(...): the test calls summarize(buf, prices, n) and expects buf filled and the total returned. (Use only the subset: you may build the digits yourself or use a loop with a char buffer.)', hideSig: true, ref: `
int writeInt(char *dst, int v) {
    char tmp[12];
    int k = 0;
    if (v == 0) tmp[k++] = '0';
    while (v > 0) {
        tmp[k++] = '0' + v % 10;
        v /= 10;
    }
    for (int i = 0; i < k; i++) dst[i] = tmp[k - 1 - i];
    return k;
}

int summarize(char *buf, const int *prices, int n) {
    int total = 0;
    for (int i = 0; i < n; i++) total += prices[i];
    int k = writeInt(buf, n);
    strcpy(buf + k, " items, total ");
    k += 14;
    k += writeInt(buf + k, total);
    buf[k] = '\\0';
    return total;
}`, tests: ['char b[40];\nint p[] = {10, 25, 5};\nint t = summarize(b, p, 3);\nprintf("%s|%d\\n", b, t);', 'char b[40];\nint p[] = {0};\nsummarize(b, p, 0);\nprintf("%s\\n", b);'] },
  { d: 'h', t: 'Filter into a New Array', s: 'An exporter copies only valid readings (0..100) into a new heap array.', task: 'Design validOnly(...): the test calls validOnly(a, n, &count) and frees the returned array.', hideSig: true, ref: `
int *validOnly(const int *a, int n, int *count) {
    int size = n;
    if (size < 1) size = 1;
    int *r = malloc(size * sizeof(int));
    int k = 0;
    for (int i = 0; i < n; i++) if (a[i] >= 0 && a[i] <= 100) r[k++] = a[i];
    *count = k;
    return r;
}`, tests: ['int a[] = {50, -1, 101, 100, 0};\nint c;\nint *r = validOnly(a, 5, &c);\nprintf("%d: %d %d %d\\n", c, r[0], r[1], r[2]);\nfree(r);', 'int a[] = {200};\nint c = 9;\nint *r = validOnly(a, 1, &c);\nprintf("%d\\n", c);\nfree(r);'] },
]

const P28: Spec[] = [
  { d: 'e', k: 'fix', t: 'Value Where an Address Is Expected', s: 'The compiler says “makes pointer from integer”.', task: 'Fix the call (not the function).', mode: 'program', starter: `#include <stdio.h>

void triple(int *v) {
    *v = *v * 3;
}

int main(void) {
    int n = 4;
    triple(n);
    printf("%d\\n", n);
    return 0;
}`, ref: `
#include <stdio.h>
void triple(int *v) {
    *v = *v * 3;
}
int main(void) {
    int n = 4;
    triple(&n);
    printf("%d\\n", n);
    return 0;
}` },
  { d: 'e', k: 'fix', t: 'Address Where a Value Is Expected', s: 'The compiler says “makes integer from pointer”.', task: 'Fix the call so it passes the value.', mode: 'program', starter: `#include <stdio.h>

int square(int v) {
    return v * v;
}

int main(void) {
    int n = 5;
    printf("%d\\n", square(&n));
    return 0;
}`, ref: `
#include <stdio.h>
int square(int v) {
    return v * v;
}
int main(void) {
    int n = 5;
    printf("%d\\n", square(n));
    return 0;
}` },
  { d: 'e', k: 'fix', t: 'Holding a Pointer, Need the Value', s: 'Inside a function you hold a pointer but call a helper that wants an int.', task: 'Fix the call inside report.', starter: `// @given
int isPositive(int v) {
    return v > 0;
}

int report(int *p) {
    return isPositive(p);
}`, ref: `
// @given
int isPositive(int v) {
    return v > 0;
}

int report(int *p) {
    return isPositive(*p);
}`, tests: ['int x = 5;\nprintf("%d\\n", report(&x));', 'int x = -5;\nprintf("%d\\n", report(&x));'] },
  { d: 'e', k: 'fix', t: 'Holding a Pointer, Need to Pass It On', s: 'A wrapper forwards its pointer to another function.', task: 'Fix the forwarding call (p is already an address).', starter: `// @given
void clear(int *v) {
    *v = 0;
}

void wrapper(int *p) {
    clear(&p);
}`, ref: `
// @given
void clear(int *v) {
    *v = 0;
}

void wrapper(int *p) {
    clear(p);
}`, tests: ['int x = 9;\nwrapper(&x);\nprintf("%d\\n", x);', 'int y = 1;\nwrapper(&y);\nprintf("%d\\n", y);'] },
  { d: 'e', k: 'fix', t: 'Wrong Number of Arguments', s: 'A call forgets an out parameter.', task: 'Fix the call so both results arrive.', mode: 'program', starter: `#include <stdio.h>

void split(int n, int *tens, int *ones) {
    *tens = n / 10;
    *ones = n % 10;
}

int main(void) {
    int t, o;
    split(47, &t);
    printf("%d %d\\n", t, o);
    return 0;
}`, ref: `
#include <stdio.h>
void split(int n, int *tens, int *ones) {
    *tens = n / 10;
    *ones = n % 10;
}
int main(void) {
    int t, o;
    split(47, &t, &o);
    printf("%d %d\\n", t, o);
    return 0;
}` },
  { d: 'm', k: 'fix', t: 'Signature Does Not Match Its Use', s: 'Tests call addInterest(&balance, 5) but the function takes an int.', task: 'Fix the signature and body so the caller’s balance gets 5% added (integer division).', starter: `void addInterest(int balance, int pct) {
    balance = balance + balance * pct / 100;
}`, ref: `
void addInterest(int *balance, int pct) {
    *balance = *balance + *balance * pct / 100;
}`, tests: ['int b = 1000;\naddInterest(&b, 5);\nprintf("%d\\n", b);', 'int b = 0;\naddInterest(&b, 50);\nprintf("%d\\n", b);', 'int b = 200;\naddInterest(&b, 10);\naddInterest(&b, 10);\nprintf("%d\\n", b);'] },
  { d: 'm', k: 'fix', t: 'Struct Pointer vs Struct Value', s: 'A score update passes a struct where a pointer is needed.', task: 'Fix the call in main.', mode: 'program', starter: `#include <stdio.h>

typedef struct {
    int score;
} Card;

void addPoints(Card *c, int p) {
    c->score += p;
}

int main(void) {
    Card k = {10};
    addPoints(k, 5);
    printf("%d\\n", k.score);
    return 0;
}`, ref: `
#include <stdio.h>
typedef struct {
    int score;
} Card;
void addPoints(Card *c, int p) {
    c->score += p;
}
int main(void) {
    Card k = {10};
    addPoints(&k, 5);
    printf("%d\\n", k.score);
    return 0;
}` },
  { d: 'm', k: 'fix', t: 'Double Pointer Needed', s: 'pointAt should re-aim the caller’s pointer, tests call pointAt(&p, &y).', task: 'Fix the signature and body.', starter: `void pointAt(int *p, int *target) {
    p = target;
}`, ref: `
void pointAt(int **p, int *target) {
    *p = target;
}`, tests: ['int x = 1, y = 2;\nint *p = &x;\npointAt(&p, &y);\nprintf("%d\\n", *p);', 'int a = 5;\nint *p = NULL;\npointAt(&p, &a);\nprintf("%d\\n", *p);'] },
  { d: 'm', k: 'fix', t: 'Array Size Lost', s: 'maxOf is called with an array but the function guesses the size.', task: 'Add the size parameter (tests call maxOf(a, n)).', starter: `int maxOf(int a[]) {
    int m = a[0];
    for (int i = 1; i < 5; i++) if (a[i] > m) m = a[i];
    return m;
}`, ref: `
int maxOf(int a[], int n) {
    int m = a[0];
    for (int i = 1; i < n; i++) if (a[i] > m) m = a[i];
    return m;
}`, tests: ['int a[] = {1, 9, 3};\nprintf("%d\\n", maxOf(a, 3));', 'int b[] = {4};\nprintf("%d\\n", maxOf(b, 1));', 'int c[] = {2, 8, 1, 7, 6, 10};\nprintf("%d\\n", maxOf(c, 6));'] },
  { d: 'm', k: 'fix', t: 'Out Parameter Assigned Wrong', s: 'average writes into its local pointer copy instead of the caller’s double.', task: 'Fix the body.', starter: `void average(const int *a, int n, double *out) {
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    double avg = 1.0 * s / n;
    out = &avg;
}`, ref: `
void average(const int *a, int n, double *out) {
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    *out = 1.0 * s / n;
}`, tests: ['int a[] = {1, 2, 3, 4};\ndouble r = 0;\naverage(a, 4, &r);\nprintf("%.2f\\n", r);', 'int a[] = {7};\ndouble r = 0;\naverage(a, 1, &r);\nprintf("%.2f\\n", r);'] },
  { d: 'h', k: 'fix', t: 'Three Mismatches', s: 'A score tracker has a wrong call, a wrong signature and a lost return value.', task: 'Fix the program so it prints "best=95 count=3".', mode: 'program', starter: `#include <stdio.h>

int record(int best, int score, int *count) {
    *count = *count + 1;
    if (score > best) return score;
    return best;
}

int main(void) {
    int best = 0, count = 0;
    record(best, 80, count);
    best = record(best, 95, &count);
    record(best, 70, &count);
    printf("best=%d count=%d\\n", best, count);
    return 0;
}`, ref: `
#include <stdio.h>
int record(int best, int score, int *count) {
    *count = *count + 1;
    if (score > best) return score;
    return best;
}
int main(void) {
    int best = 0, count = 0;
    best = record(best, 80, &count);
    best = record(best, 95, &count);
    best = record(best, 70, &count);
    printf("best=%d count=%d\\n", best, count);
    return 0;
}` },
  { d: 'h', k: 'fix', t: 'Inventory Adjust', s: 'adjust must change the item’s stock and return 0 when stock would go negative (no change).', task: 'Fix the function so tests calling adjust(&item, -3) work.', starter: `typedef struct {
    char name[8];
    int stock;
} Item;

int adjust(Item it, int delta) {
    if (it.stock + delta < 0) return 0;
    it.stock = it.stock + delta;
    return 1;
}`, ref: `
typedef struct {
    char name[8];
    int stock;
} Item;

int adjust(Item *it, int delta) {
    if (it->stock + delta < 0) return 0;
    it->stock = it->stock + delta;
    return 1;
}`, tests: ['Item i = {"pen", 5};\nint ok = adjust(&i, -3);\nprintf("%d %d\\n", ok, i.stock);', 'Item i = {"cap", 1};\nprintf("%d %d\\n", adjust(&i, -2), i.stock);', 'Item i = {"ink", 0};\nadjust(&i, 4);\nprintf("%d\\n", i.stock);'] },
  { d: 'h', k: 'fix', t: 'Callback Signature', s: 'A filter passes a callback with the wrong usage.', task: 'Fix main so count(a, 4, isBig) prints 2. Do not change the functions.', mode: 'program', starter: `#include <stdio.h>

int isBig(int x) {
    return x > 10;
}

int count(int *a, int n, int (*pred)(int)) {
    int c = 0;
    for (int i = 0; i < n; i++) if (pred(a[i])) c++;
    return c;
}

int main(void) {
    int a[4] = {5, 20, 11, 9};
    printf("%d\\n", count(a, 4, isBig(a[0])));
    return 0;
}`, ref: `
#include <stdio.h>
int isBig(int x) {
    return x > 10;
}
int count(int *a, int n, int (*pred)(int)) {
    int c = 0;
    for (int i = 0; i < n; i++) if (pred(a[i])) c++;
    return c;
}
int main(void) {
    int a[4] = {5, 20, 11, 9};
    printf("%d\\n", count(a, 4, isBig));
    return 0;
}` },
  { d: 'h', k: 'fix', t: 'Heap Out Parameter', s: 'makeBuffer should hand a new heap block to the caller; tests call makeBuffer(&buf, 3).', task: 'Fix the signature and body so the caller’s pointer receives a block of n ints, all set to 0.', starter: `void makeBuffer(int *buf, int n) {
    buf = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) buf[i] = 0;
}`, ref: `
void makeBuffer(int **buf, int n) {
    *buf = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) (*buf)[i] = 0;
}`, tests: ['int *b = NULL;\nmakeBuffer(&b, 3);\nb[2] = 4;\nprintf("%d %d\\n", b[0], b[2]);\nfree(b);', 'int *b = NULL;\nmakeBuffer(&b, 1);\nprintf("%d\\n", b[0]);\nfree(b);'] },
  { d: 'h', k: 'fix', t: 'const Contract Broken', s: 'A const-correct API is misused in two places.', task: 'Fix both functions: countA must keep its const parameter and only read; shout must be able to change its string.', starter: `int countA(const char *s) {
    int c = 0;
    for (int i = 0; s[i]; i++) {
        if (s[i] == 'a') {
            s[i] = 'A';
            c++;
        }
    }
    return c;
}

void shout(const char *s) {
    for (int i = 0; s[i]; i++) s[i] = toupper(s[i]);
}`, ref: `
int countA(const char *s) {
    int c = 0;
    for (int i = 0; s[i]; i++) {
        if (s[i] == 'a') c++;
    }
    return c;
}

void shout(char *s) {
    for (int i = 0; s[i]; i++) s[i] = toupper(s[i]);
}`, tests: ['char w[] = "banana";\nprintf("%d %s\\n", countA(w), w);', 'char w[] = "hey";\nshout(w);\nprintf("%s\\n", w);', 'char w[] = "aaa";\nint c = countA(w);\nshout(w);\nprintf("%d %s\\n", c, w);'], checks: [must('int\\s+countA\\s*\\(\\s*const\\s+char', 'countA must keep const char *.', 'M_CONST_WRITE')] },
]

export const PARAMS_BANK = [
  ...build('2.1', P21), ...build('2.2', P22), ...build('2.3', P23), ...build('2.4', P24),
  ...build('2.5', P25), ...build('2.6', P26), ...build('2.7', P27), ...build('2.8', P28),
]
