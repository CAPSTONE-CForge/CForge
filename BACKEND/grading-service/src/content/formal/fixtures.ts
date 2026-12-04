// TECHNICAL TEST FIXTURES — NOT RESEARCH INSTRUMENTS.
// Two small forms that exercise Formal Assessment Mode end to end (sessions, restrictions, scoring, records). They were
// written by the developers, have not been reviewed by instructors, are not equivalent by any validated standard, and must
// never be used with students. The grading service refuses them unless CFORGE_ALLOW_FIXTURE_FORMS=true.
import { build, must, type Spec } from '../dsl'
import type { SOId } from '../objectives'
import type { FormalForm, FormalTask, FormalTaskType } from './types'

const FORMAL_REQ = {
  tracing: ['Read the program without running it.', 'Type the exact output you expect, line by line.'],
  repair: ['Find the error and fix it so the program prints the expected output.', 'Keep the rest of the program unchanged.'],
  completion: ['Complete the function so it satisfies the task.', 'Do not write main() — the tests call your function.'],
  construction: ['Write the function described in the task from scratch.', 'Do not write main() — the tests call your function.'],
}

/** A formal task built with the activity template, under its own id (never an activity-bank id, FR-FAM-13). */
function task(formId: string, n: number, so: SOId, taskType: FormalTaskType, spec: Spec, extra: { integrated?: boolean; transfer?: 'near' } = {}): FormalTask {
  const built = build(so, [{ ...spec, req: FORMAL_REQ[taskType] }])[0]
  const id = `FX-${formId}-${n}`
  const rename = (s: string) => s.replace(built.id, id)
  const activity = { ...built, id, hints: undefined, tests: built.tests.map((t) => ({ ...t, id: rename(t.id) })), checks: built.checks.map((c) => ({ ...c, id: c.id ? rename(c.id) : c.id })) }
  return { id, objective: so, taskType, integrated: !!extra.integrated, transfer: extra.transfer ?? null, activity }
}

function fixtureA(): FormalForm {
  return {
    id: 'FIXTURE-A', title: 'Technical test fixture A (not a research instrument)', version: 'fixture-1', status: 'fixture',
    tasks: [
      task('A', 1, '1.3', 'tracing', { d: 'm', k: 'trace', t: 'Fixture: call order', s: 'Technical fixture.', task: 'Predict the output.', ref: `
#include <stdio.h>

void stepOne(void) {
    printf("one\\n");
}

int main(void) {
    printf("start\\n");
    stepOne();
    printf("end\\n");
    return 0;
}` }),
      task('A', 2, '1.4', 'repair', { d: 'm', k: 'fix', t: 'Fixture: printed instead of returned', s: 'Technical fixture.', task: 'Fix half so it returns its result and main prints 21.', mode: 'program', starter: `#include <stdio.h>

int half(int n) {
    printf("%d\\n", n / 2);
    return 0;
}

int main(void) {
    int h = half(42);
    printf("%d\\n", h);
    return 0;
}`, ref: `
#include <stdio.h>
int half(int n) {
    return n / 2;
}
int main(void) {
    int h = half(42);
    printf("%d\\n", h);
    return 0;
}` }),
      task('A', 3, '2.2', 'completion', { d: 'm', t: 'Fixture: double through a pointer', s: 'Technical fixture.', task: 'Complete doubleIt so it doubles the caller’s variable.', ref: `
void doubleIt(int *p) {
    *p = *p * 2;
}`, tests: ['int x = 4; doubleIt(&x); printf("%d\\n", x);', 'int x = -3; doubleIt(&x); printf("%d\\n", x);', 'int x = 0; doubleIt(&x); printf("%d\\n", x);'], checks: [must('\\*\\s*p\\s*=', 'Write through the pointer parameter.')] }, { transfer: 'near' }),
      task('A', 4, '1.2', 'construction', { d: 'h', t: 'Fixture: larger of two', s: 'Technical fixture.', task: 'Write int larger(int a, int b) that returns the larger value.', ref: `
int larger(int a, int b) {
    return a > b ? a : b;
}`, tests: ['printf("%d\\n", larger(3, 9));', 'printf("%d\\n", larger(-1, -5));', 'printf("%d\\n", larger(7, 7));'] }, { integrated: false }),
    ],
  }
}

function fixtureB(): FormalForm {
  return {
    id: 'FIXTURE-B', title: 'Technical test fixture B (not a research instrument)', version: 'fixture-1', status: 'fixture',
    tasks: [
      task('B', 1, '1.3', 'tracing', { d: 'm', k: 'trace', t: 'Fixture: nested call order', s: 'Technical fixture.', task: 'Predict the output.', ref: `
#include <stdio.h>

void inner(void) {
    printf("inner\\n");
}

int main(void) {
    printf("begin\\n");
    inner();
    printf("finish\\n");
    return 0;
}` }),
      task('B', 2, '1.4', 'repair', { d: 'm', k: 'fix', t: 'Fixture: result not returned', s: 'Technical fixture.', task: 'Fix triple so it returns its result and main prints 18.', mode: 'program', starter: `#include <stdio.h>

int triple(int n) {
    printf("%d\\n", n * 3);
    return 0;
}

int main(void) {
    int t = triple(6);
    printf("%d\\n", t);
    return 0;
}`, ref: `
#include <stdio.h>
int triple(int n) {
    return n * 3;
}
int main(void) {
    int t = triple(6);
    printf("%d\\n", t);
    return 0;
}` }),
      task('B', 3, '2.2', 'completion', { d: 'm', t: 'Fixture: increment through a pointer', s: 'Technical fixture.', task: 'Complete addTen so it adds 10 to the caller’s variable.', ref: `
void addTen(int *p) {
    *p = *p + 10;
}`, tests: ['int x = 4; addTen(&x); printf("%d\\n", x);', 'int x = -12; addTen(&x); printf("%d\\n", x);', 'int x = 0; addTen(&x); printf("%d\\n", x);'], checks: [must('\\*\\s*p\\s*=', 'Write through the pointer parameter.')] }, { transfer: 'near' }),
      task('B', 4, '1.2', 'construction', { d: 'h', t: 'Fixture: smaller of two', s: 'Technical fixture.', task: 'Write int smaller(int a, int b) that returns the smaller value.', ref: `
int smaller(int a, int b) {
    return a < b ? a : b;
}`, tests: ['printf("%d\\n", smaller(3, 9));', 'printf("%d\\n", smaller(-1, -5));', 'printf("%d\\n", smaller(7, 7));'] }),
    ],
  }
}

let cache: FormalForm[] | undefined
/** Built on first use only, so importing this module costs nothing until a fixture is needed. */
export const FIXTURE_FORMS = (): FormalForm[] => (cache ??= [fixtureA(), fixtureB()])
