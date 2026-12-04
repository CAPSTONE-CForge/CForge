// Cross-module integrated programming challenges IC-1 to IC-5 (proposal Table 18): three per category, 15 in total,
// in addition to the 207 released objective-level activities (they are not part of ACTIVITIES, so no count or path changes).
// Written for this prototype: tags and transfer distances need instructor review, like the rest of the content.
import { build, must, noLeak, not, type Activity, type Spec } from './dsl'
import { tagActivity } from './tagging'
import type { SOId } from './objectives'
import type { ChallengeCategory, ChallengeCategoryDTO } from '../services/api/types'

export const CHALLENGE_CATEGORIES: ChallengeCategoryDTO[] = [
  { id: 'IC-1', title: 'Functions and variable scope', requires: ['1.3', '1.4', '1.5'], example: 'A grade-statistics program using static counters, helper functions, and returned results' },
  { id: 'IC-2', title: 'Functions and pointers', requires: ['1.4', '3.1'], heapRequires: ['3.3'], example: 'A function that allocates and returns a dynamically sized buffer' },
  { id: 'IC-3', title: 'Functions and parameter passing', requires: ['1.4', '2.1', '2.2'], example: 'A function that updates a value through a pointer and returns its previous value' },
  { id: 'IC-4', title: 'Pointers and parameter passing', requires: ['3.2', '2.2', '2.4'], example: 'In-place transformation of an array passed to a function' },
  { id: 'IC-5', title: 'Functions, pointers, and parameter passing', requires: ['1.4', '1.5', '3.1', '3.3', '2.2', '2.4'], recommended: ['2.7'], example: 'An inventory module with struct records, dynamic arrays, const read-only reports, and update functions' },
]

type C = { spec: Spec; transfer: 'near' | 'far'; heap?: boolean }
const skills = (...s: string[]) => ({ skills: s })

const IC1: C[] = [
  { transfer: 'near', spec: { d: 'h', t: 'Running Grade Points', s: 'A grade book adds each new score as it arrives and keeps the running total of grade points between calls.', task: 'Write addScore(score): it converts the score with the given letterPoints() helper and returns the running total of points of every score added so far. The total must survive between calls.', ...skills('1.5.lifetime', '1.3.reuse-helpers', '1.4.return-not-print'), ref: `
// @given
int letterPoints(int score) {
    if (score >= 90) return 4;
    if (score >= 80) return 3;
    if (score >= 70) return 2;
    return 0;
}

int addScore(int score) {
    static int total = 0;
    total += letterPoints(score);
    return total;
}`, tests: ['printf("%d\\n", addScore(95));\nprintf("%d\\n", addScore(82));', 'addScore(50);\naddScore(71);\nprintf("%d\\n", addScore(90));', 'printf("%d\\n", addScore(10));\nprintf("%d\\n", addScore(10));'], checks: [{ ...must('\\bstatic\\b', 'The running total must outlive each call: keep it in a static local variable.', 'M_SCOPE'), skills: ['1.5.lifetime'] }, { ...must('letterPoints\\s*\\(\\s*score\\s*\\)', 'Reuse the given letterPoints() helper instead of repeating the grading rules.', 'M_REUSE_HELPER'), skills: ['1.3.reuse-helpers'] }] } },
  { transfer: 'near', spec: { d: 'h', t: 'Two Ticket Queues', s: 'A help desk numbers VIP tickets and regular tickets separately, each queue counting from 1.', task: 'Write nextTicket(code): it uses the given isVip() helper and returns this ticket’s number in its own queue (VIP or regular). Both counts must survive between calls.', ...skills('1.5.lifetime', '1.3.reuse-helpers', '1.4.all-paths-return'), ref: `
// @given
int isVip(int code) {
    return code >= 900;
}

int nextTicket(int code) {
    static int vip = 0;
    static int regular = 0;
    if (isVip(code)) {
        vip++;
        return vip;
    }
    regular++;
    return regular;
}`, tests: ['printf("%d\\n", nextTicket(120));\nprintf("%d\\n", nextTicket(905));\nprintf("%d\\n", nextTicket(300));', 'nextTicket(950);\nnextTicket(951);\nprintf("%d %d\\n", nextTicket(952), nextTicket(10));', 'printf("%d\\n", nextTicket(1));'], checks: [{ ...must('\\bstatic\\b', 'Each queue’s count must outlive the call: keep it in a static local variable.', 'M_SCOPE'), skills: ['1.5.lifetime'] }, { ...must('isVip\\s*\\(\\s*code\\s*\\)', 'Reuse the given isVip() helper.', 'M_REUSE_HELPER'), skills: ['1.3.reuse-helpers'] }] } },
  { transfer: 'far', spec: { d: 'h', t: 'Longest Rising Streak', s: 'A fitness tracker receives one daily step count at a time and reports the longest run of rising days seen so far.', task: 'Write observe(value): it returns the length of the longest run of strictly rising values received so far (a single value is a run of 1). Use the given maxOf() helper. Whatever must be remembered between calls must survive them.', ...skills('1.5.lifetime', '1.5.init-before-use', '1.3.reuse-helpers'), ref: `
// @given
int maxOf(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}

int observe(int value) {
    static int count = 0;
    static int last = 0;
    static int run = 0;
    static int best = 0;
    if (count > 0 && value > last) run++;
    else run = 1;
    count++;
    last = value;
    best = maxOf(best, run);
    return best;
}`, tests: ['observe(3);\nobserve(5);\nobserve(2);\nprintf("%d\\n", observe(8));', 'printf("%d\\n", observe(7));\nprintf("%d\\n", observe(7));', 'observe(1);\nobserve(2);\nobserve(3);\nobserve(1);\nprintf("%d\\n", observe(2));'], checks: [{ ...must('\\bstatic\\b', 'The streak must be remembered between calls: use static local variables.', 'M_SCOPE'), skills: ['1.5.lifetime'] }, { ...must('maxOf\\s*\\(', 'Reuse the given maxOf() helper.', 'M_REUSE_HELPER'), skills: ['1.3.reuse-helpers'] }] } },
]

const IC2: C[] = [
  { transfer: 'near', spec: { d: 'h', t: 'Nearest to the Target', s: 'A dart scorer picks whichever of two throws landed nearer the bullseye and then adjusts that score directly.', task: 'Write nearest(a, b, target): it receives the addresses of two ints and returns the address of the one whose value is closer to target (the first on a tie), so that the caller can change that variable through the returned pointer.', ...skills('3.1.deref-write', '3.1.address-of', '1.4.return-not-print'), ref: `
int distance(int x, int target) {
    if (x > target) {
        return x - target;
    }
    return target - x;
}

int *nearest(int *a, int *b, int target) {
    if (distance(*b, target) < distance(*a, target)) return b;
    return a;
}`, tests: ['int x = 3, y = 8;\n*nearest(&x, &y, 7) = 0;\nprintf("%d %d\\n", x, y);', 'int x = 5, y = 9;\n*nearest(&x, &y, 7) = -1;\nprintf("%d %d\\n", x, y);', 'int x = -4, y = 20;\nint *p = nearest(&x, &y, 0);\n*p = *p * 10;\nprintf("%d %d\\n", x, y);'], checks: [{ ...not('printf', 'Return the address; do not print inside nearest().', 'M_PRINT_NOT_RETURN'), skills: ['1.4.return-not-print'] }] } },
  { transfer: 'near', heap: true, spec: { d: 'h', t: 'Countdown Buffer', s: 'A launch screen asks for a countdown of any length, built on the heap so it can outlive the function.', task: 'Write countdown(n): it allocates exactly n ints on the heap, fills them with n, n-1, …, 1 and returns the block. The caller frees it.', ...skills('3.3.alloc-size', '3.1.deref-write', '1.4.store-return'), ref: `
int *countdown(int n) {
    int *a = malloc(n * sizeof(int));
    for (int i = 0; i < n; i++) a[i] = n - i;
    return a;
}`, tests: ['int *c = countdown(3);\nprintf("%d %d %d\\n", c[0], c[1], c[2]);\nfree(c);', 'int *c = countdown(1);\nprintf("%d\\n", c[0]);\nfree(c);', 'int *c = countdown(5);\nint s = 0;\nfor (int i = 0; i < 5; i++) s += c[i];\nprintf("%d %d\\n", s, c[4]);\nfree(c);'], checks: [{ ...must('malloc\\s*\\([^;]*sizeof\\s*\\(\\s*int\\s*\\)', 'Ask malloc for n * sizeof(int) bytes.', 'M_SIZEOF_MALLOC'), skills: ['3.3.alloc-size'] }] } },
  { transfer: 'far', heap: true, spec: { d: 'h', t: 'Banner of Stars', s: 'A text-art tool builds a banner of one repeated character whose length is only known at run time.', task: 'Write banner(c, n): it returns a heap string made of n copies of c (and nothing else), ready to print with %s. The caller frees it.', ...skills('3.3.alloc-size', '3.1.deref-write', '1.4.store-return'), ref: `
char *banner(char c, int n) {
    char *s = malloc(n + 1);
    for (int i = 0; i < n; i++) s[i] = c;
    s[n] = 0;
    return s;
}`, tests: ['char *b = banner(\'*\', 4);\nprintf("[%s]\\n", b);\nfree(b);', 'char *b = banner(\'-\', 0);\nprintf("[%s]\\n", b);\nfree(b);', 'char *b = banner(\'#\', 7);\nint len = strlen(b);\nprintf("%s|%d\\n", b, len);\nfree(b);'], checks: [{ ...must('malloc\\s*\\(', 'The banner must be built on the heap with malloc so it outlives the function.', 'M_DANGLING'), skills: ['3.3.alloc-size'] }] } },
]

const IC3: C[] = [
  { transfer: 'near', spec: { d: 'h', t: 'Thermostat Nudge', s: 'A thermostat moves the set temperature by a step but never leaves its safe range.', task: 'Write nudge(temp, delta, lo, hi): it changes the caller’s temperature by delta, kept within lo..hi, and returns how far it actually moved (possibly 0 or negative).', ...skills('2.2.write-through-param', '2.2.pass-address', '2.2.pointer-and-return'), ref: `
int nudge(int *temp, int delta, int lo, int hi) {
    int before = *temp;
    int next = before + delta;
    if (next < lo) next = lo;
    if (next > hi) next = hi;
    *temp = next;
    return next - before;
}`, tests: ['int t = 20;\nint moved = nudge(&t, 3, 16, 28);\nprintf("%d %d\\n", t, moved);', 'int t = 27;\nint moved = nudge(&t, 5, 16, 28);\nprintf("%d %d\\n", t, moved);', 'int t = 16;\nprintf("%d ", nudge(&t, -4, 16, 28));\nprintf("%d\\n", t);'], checks: [{ ...must('\\*\\s*temp\\s*=', 'Change the caller’s temperature through the pointer: *temp = …', 'M_DEREF_MISSING'), skills: ['2.2.write-through-param'] }] } },
  { transfer: 'near', spec: { d: 'h', t: 'Split the Bill', s: 'A restaurant app splits a bill evenly and reports the pesos that cannot be shared.', task: 'Write split(total, people, share): it stores each person’s whole share in the caller’s variable and returns the remainder.', ...skills('2.2.write-through-param', '2.2.pointer-and-return', '2.1.value-or-address'), ref: `
int split(int total, int people, int *share) {
    *share = total / people;
    return total % people;
}`, tests: ['int each;\nint left = split(100, 3, &each);\nprintf("%d %d\\n", each, left);', 'int each = -1;\nprintf("%d ", split(9, 9, &each));\nprintf("%d\\n", each);', 'int each;\nint left = split(7, 10, &each);\nprintf("%d %d\\n", each, left);'], checks: [{ ...must('\\*\\s*share\\s*=', 'Store the share in the caller’s variable through the pointer.', 'M_DEREF_MISSING'), skills: ['2.2.write-through-param'] }] } },
  { transfer: 'far', spec: { d: 'h', t: 'Stopwatch Laps', s: 'A running app records laps: each lap is the time since the previous lap mark, and the mark then moves to now.', task: 'Write lap(mark, now): it returns the time since the caller’s lap mark and moves the mark to now.', ...skills('2.2.write-through-param', '2.2.pointer-and-return', '1.4.store-return'), ref: `
int lap(int *mark, int now) {
    int elapsed = now - *mark;
    *mark = now;
    return elapsed;
}`, tests: ['int mark = 0;\nint a = lap(&mark, 65);\nint b = lap(&mark, 130);\nprintf("%d %d %d\\n", a, b, mark);', 'int mark = 100;\nprintf("%d ", lap(&mark, 100));\nprintf("%d\\n", mark);', 'int mark = 10;\nlap(&mark, 40);\nprintf("%d\\n", lap(&mark, 95));'], checks: [{ ...must('\\*\\s*mark\\s*=', 'Move the caller’s mark through the pointer.', 'M_DEREF_MISSING'), skills: ['2.2.write-through-param'] }] } },
]

const IC4: C[] = [
  { transfer: 'near', spec: { d: 'h', t: 'Rotate the Rota', s: 'A duty rota moves everyone one place forward; the first person goes to the end.', task: 'Write rotateLeft(a, n): it rotates the caller’s array one place to the left, in place.', ...skills('2.4.array-is-pointer', '2.4.pass-size', '3.2.bounds'), ref: `
void rotateLeft(int *a, int n) {
    if (n < 2) return;
    int first = a[0];
    for (int i = 0; i < n - 1; i++) a[i] = a[i + 1];
    a[n - 1] = first;
}`, tests: ['int r[4] = {1, 2, 3, 4};\nrotateLeft(r, 4);\nprintf("%d %d %d %d\\n", r[0], r[1], r[2], r[3]);', 'int r[1] = {7};\nrotateLeft(r, 1);\nprintf("%d\\n", r[0]);', 'int r[3] = {5, 9, 2};\nrotateLeft(r, 3);\nrotateLeft(r, 3);\nprintf("%d %d %d\\n", r[0], r[1], r[2]);'], checks: [{ ...not('\\bmalloc\\b', 'Rotate in place: the function changes the caller’s array, no new array.', 'M_ARRAY_PARAM'), skills: ['2.4.array-is-pointer'] }] } },
  { transfer: 'near', spec: { d: 'h', t: 'Clamp the Sensors', s: 'A weather station replaces impossible readings with the nearest allowed value and counts the fixes.', task: 'Write clampAll(a, n, lo, hi): it clamps every reading of the caller’s array into lo..hi, in place, and returns how many readings it changed.', ...skills('2.4.array-is-pointer', '3.2.ptr-arith', '2.4.pass-size'), ref: `
int clampAll(int *a, int n, int lo, int hi) {
    int changed = 0;
    for (int *p = a; p < a + n; p++) {
        if (*p < lo) { *p = lo; changed++; }
        else if (*p > hi) { *p = hi; changed++; }
    }
    return changed;
}`, tests: ['int r[5] = {-3, 10, 50, 120, 99};\nint c = clampAll(r, 5, 0, 100);\nprintf("%d: %d %d %d %d %d\\n", c, r[0], r[1], r[2], r[3], r[4]);', 'int r[2] = {4, 5};\nprintf("%d\\n", clampAll(r, 2, 0, 9));', 'int r[3] = {7, 7, 7};\nint c = clampAll(r, 3, 8, 9);\nprintf("%d %d\\n", c, r[2]);'], checks: [{ ...not('\\bmalloc\\b', 'Clamp in place: change the caller’s array, no new array.', 'M_ARRAY_PARAM'), skills: ['2.4.array-is-pointer'] }] } },
  { transfer: 'far', spec: { d: 'h', t: 'Close the Gaps', s: 'A seating chart marks empty seats with 0; the usher moves everyone forward without changing their order.', task: 'Write closeGaps(a, n): it moves the non-zero values of the caller’s array to the front in their original order, fills the rest with 0, and returns how many non-zero values there are.', ...skills('2.4.array-is-pointer', '3.2.bounds', '2.4.pass-size'), ref: `
int closeGaps(int *a, int n) {
    int k = 0;
    for (int i = 0; i < n; i++) if (a[i] != 0) a[k++] = a[i];
    for (int i = k; i < n; i++) a[i] = 0;
    return k;
}`, tests: ['int s[6] = {4, 0, 0, 7, 0, 2};\nint k = closeGaps(s, 6);\nprintf("%d: %d %d %d %d %d %d\\n", k, s[0], s[1], s[2], s[3], s[4], s[5]);', 'int s[3] = {0, 0, 0};\nprintf("%d %d\\n", closeGaps(s, 3), s[0]);', 'int s[4] = {1, 2, 3, 0};\nint k = closeGaps(s, 4);\nprintf("%d %d %d\\n", k, s[2], s[3]);'], checks: [{ ...not('\\bmalloc\\b', 'Rearrange in place: no new array.', 'M_ARRAY_PARAM'), skills: ['2.4.array-is-pointer'] }] } },
]

const ITEM = `typedef struct {
    int id;
    int qty;
} Item;

`
const IC5: C[] = [
  { transfer: 'near', heap: true, spec: { d: 'h', t: 'Stock Room Setup', s: 'A shop opens a stock room with n products numbered 1..n, all at quantity 0, then receives deliveries.', task: 'Write makeStock(n) (a heap array of n Items with ids 1..n and qty 0), restock(items, n, id, amount) (adds amount to the item with that id; nothing if there is none) and totalQty(items, n) (a read-only report of all quantities). Recommended, not checked: take read-only data as const Item * and pass records by pointer.', ...skills('3.3.alloc-size', '2.4.pass-size', '1.4.store-return'), ref: `
${ITEM}Item *makeStock(int n) {
    Item *s = malloc(n * sizeof(Item));
    for (int i = 0; i < n; i++) {
        s[i].id = i + 1;
        s[i].qty = 0;
    }
    return s;
}

void restock(Item *items, int n, int id, int amount) {
    for (int i = 0; i < n; i++) if (items[i].id == id) items[i].qty += amount;
}

int totalQty(const Item *items, int n) {
    int t = 0;
    for (int i = 0; i < n; i++) t += items[i].qty;
    return t;
}`, tests: ['Item *s = makeStock(3);\nrestock(s, 3, 2, 5);\nrestock(s, 3, 3, 1);\nprintf("%d %d %d\\n", s[1].qty, s[2].qty, totalQty(s, 3));\nfree(s);', 'Item *s = makeStock(2);\nrestock(s, 2, 9, 4);\nprintf("%d %d\\n", totalQty(s, 2), s[1].id);\nfree(s);', 'Item *s = makeStock(4);\nfor (int i = 1; i <= 4; i++) restock(s, 4, i, i);\nprintf("%d\\n", totalQty(s, 4));\nfree(s);'], checks: [{ ...must('malloc\\s*\\([^;]*sizeof\\s*\\(\\s*Item\\s*\\)', 'Ask malloc for n * sizeof(Item) bytes.', 'M_SIZEOF_MALLOC'), skills: ['3.3.alloc-size'] }] } },
  { transfer: 'near', heap: true, spec: { d: 'h', t: 'Low-Stock Report', s: 'The manager wants the ids of every product that is running low, in a list sized to fit.', task: 'Write lowStock(items, n, limit, count): it returns a heap array with the ids of the items whose qty is below limit (in order) and stores how many there are in the caller’s count. The items are only read. The caller frees the result. Recommended, not checked: take read-only data as const Item * and pass records by pointer.', ...skills('3.3.alloc-size', '2.2.write-through-param', '2.4.pass-size'), ref: `
${ITEM}int *lowStock(const Item *items, int n, int limit, int *count) {
    int k = 0;
    for (int i = 0; i < n; i++) if (items[i].qty < limit) k++;
    int size = k;
    if (size < 1) size = 1;
    int *ids = malloc(size * sizeof(int));
    int j = 0;
    for (int i = 0; i < n; i++) if (items[i].qty < limit) ids[j++] = items[i].id;
    *count = k;
    return ids;
}`, tests: ['Item s[4] = {{1, 9}, {2, 1}, {3, 0}, {4, 12}};\nint c;\nint *low = lowStock(s, 4, 5, &c);\nprintf("%d: %d %d\\n", c, low[0], low[1]);\nfree(low);', 'Item s[2] = {{7, 50}, {8, 60}};\nint c = -1;\nint *low = lowStock(s, 2, 10, &c);\nprintf("%d\\n", c);\nfree(low);', 'Item s[3] = {{4, 2}, {5, 2}, {6, 2}};\nint c;\nint *low = lowStock(s, 3, 3, &c);\nprintf("%d %d\\n", c, low[2]);\nfree(low);'], checks: [{ ...must('\\*\\s*count\\s*=', 'Store how many ids there are in the caller’s count.', 'M_DEREF_MISSING'), skills: ['2.2.write-through-param'] }] } },
  { transfer: 'far', heap: true, spec: { d: 'h', t: 'Growing Catalogue', s: 'A market stall adds new products during the day, so its catalogue array has to grow one record at a time.', task: 'Write addItem(items, n, id, qty): it grows the caller’s heap array by one Item (realloc), stores the new item at the end, increases the caller’s count n, and returns the (possibly moved) array. Write countAtLeast(items, n, qty) as a read-only report of how many items have at least that quantity. Recommended, not checked: take read-only data as const Item * and pass records by pointer.', ...skills('3.3.alloc-size', '2.2.write-through-param', '1.4.store-return'), ref: `
${ITEM}Item *addItem(Item *items, int *n, int id, int qty) {
    Item *grown = realloc(items, (*n + 1) * sizeof(Item));
    grown[*n].id = id;
    grown[*n].qty = qty;
    *n = *n + 1;
    return grown;
}

int countAtLeast(const Item *items, int n, int qty) {
    int c = 0;
    for (int i = 0; i < n; i++) if (items[i].qty >= qty) c++;
    return c;
}`, tests: ['int n = 0;\nItem *s = malloc(sizeof(Item));\ns = addItem(s, &n, 11, 4);\ns = addItem(s, &n, 12, 9);\nprintf("%d %d %d\\n", n, s[1].id, countAtLeast(s, n, 5));\nfree(s);', 'int n = 0;\nItem *s = malloc(sizeof(Item));\ns = addItem(s, &n, 1, 0);\nprintf("%d %d\\n", n, countAtLeast(s, n, 1));\nfree(s);', 'int n = 0;\nItem *s = malloc(sizeof(Item));\nfor (int i = 0; i < 5; i++) s = addItem(s, &n, i, i * 2);\nprintf("%d %d\\n", n, countAtLeast(s, n, 4));\nfree(s);'], checks: [{ ...must('realloc\\s*\\(', 'Grow the existing block with realloc.', 'M_SIZEOF_MALLOC'), skills: ['3.3.alloc-size'] }, { ...must('\\*\\s*n\\s*=', 'Update the caller’s count through the pointer.', 'M_DEREF_MISSING'), skills: ['2.2.write-through-param'] }] } },
]

// Anchors: the integrated objective whose closure covers the category; used for the breadcrumb, the evaluation's objective
// and the contextual reinforcement pool of a remediation started from a challenge.
const ANCHOR: Record<ChallengeCategory, SOId> = { 'IC-1': '1.7', 'IC-2': '3.6', 'IC-3': '2.8', 'IC-4': '2.7', 'IC-5': '2.7' }
const SETS: [ChallengeCategory, C[]][] = [['IC-1', IC1], ['IC-2', IC2], ['IC-3', IC3], ['IC-4', IC4], ['IC-5', IC5]]

export const CHALLENGES: Activity[] = SETS.flatMap(([cat, list]) => {
  const meta = CHALLENGE_CATEGORIES.find((x) => x.id === cat)!
  return list.map((c, i) => {
    const a = build(ANCHOR[cat], [{ ...c.spec, checks: [...(c.spec.checks ?? []), ...(c.heap ? [{ ...noLeak(), skills: ['3.3.free-once'] }] : [])] }])[0]
    const id = `${cat}${'abc'[i]}`
    return {
      ...a,
      id,
      tests: a.tests.map((t, k) => ({ ...t, id: `${id}-T${k + 1}` })),
      checks: a.checks.map((k, n) => ({ ...k, id: `${id}-C${n + 1}` })),
      challenge: { category: cat, transfer: c.transfer, requires: [...meta.requires, ...(c.heap ? meta.heapRequires ?? [] : [])], recommended: meta.recommended ?? [] },
    }
  })
})
for (const a of CHALLENGES) tagActivity(a, a.explicit ?? {})
