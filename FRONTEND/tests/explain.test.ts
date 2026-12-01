// Step explanations: every visualizer step says what the line does, why, how it works and its effect, with the run's real values.
import { describe, expect, it } from 'vitest'
import { runC } from '../src/engine/c/interpreter'
import { stepSpeech } from '../src/engine/c/explain'

const PROGRAM = `#include <stdio.h>
#include <stdlib.h>
void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
int main(void) {
    int x = 1, y = 2;
    int *p = &x;
    *p = 5;
    swap(&x, &y);
    int total = 0;
    for (int i = 0; i < 2; i++) {
        total += i;
    }
    int *h = malloc(sizeof(int));
    free(h);
    printf("x=%d\\n", x);
    return 0;
}`

const run = runC(PROGRAM, {})
const at = (line: number, kind?: string, n = 0) => run.snapshots.filter((s) => s.line === line && (!kind || s.kind === kind))[n]
const text = (line: number, kind?: string, n = 0) => { const x = at(line, kind, n)?.explain; return x ? `${x.what} | ${x.why} | ${x.how} | ${x.effect}` : '' }

describe('step explanations', () => {
  it('every step has all four parts: what, why, how and effect', () => {
    expect(run.snapshots.length).toBeGreaterThan(10)
    for (const s of run.snapshots) {
      expect(s.explain, `line ${s.line} (${s.kind})`).toBeDefined()
      expect(s.explain!.what.length).toBeGreaterThan(10)
      expect(s.explain!.effect.length).toBeGreaterThan(5)
    }
  })

  it('a pointer declaration says what it points to and why pointers are used', () => {
    const t = text(6, 'stmt')
    expect(t).toContain('creates the pointer p')
    expect(t).toContain('the address of x')
    expect(t).toContain('p now points to x')
    expect(t).toMatch(/A pointer stores a memory address/)
  })

  it('a write through a pointer names the variable that changes, with its old and new value, and keeps C names lower-case', () => {
    const t = text(7, 'stmt')
    expect(t).toContain('in the variable that p points to, x, and not in p itself')
    expect(t).toContain('x changed from 1 to 5')
    expect(t).toContain('p itself still holds the same address')
    expect(t).not.toContain('X changed')
  })

  it('inside swap(), the writes are to main’s variables; back in main, the call says which of them changed', () => {
    const inSwap = run.snapshots.filter((s) => s.fn === 'swap' && s.kind === 'stmt').map((s) => s.explain!.effect).join(' ')
    expect(inSwap).toContain('x (a variable of main()) changed from 5 to 2')
    const call = text(8, 'stmt')
    expect(call).toContain('giving it the address of x and y')
    expect(call).toContain('x is now 2 and y is now 5')
  })

  it('a function call says the parameters receive copies, and pointer parameters can change the caller’s variables', () => {
    const enter = at(3, 'enter')!.explain!
    expect(enter.what).toBe('main() calls swap(), so execution jumps to the start of swap().')
    expect(enter.how).toContain('a gets the address of x and b gets the address of y')
    expect(enter.effect).toContain('swap() can change x and y through *a and *b')
  })

  it('a for loop condition uses the values it was checked with, after the update ran', () => {
    expect(text(10, 'cond', 0)).toContain('The loop starts by running “i = 0” once. Right now i is 0')
    const second = text(10, 'cond', 1)
    expect(second).toContain('First the update “i++” ran (i changed from 0 to 1). Right now i is 1, so “i < 2” is true.')
    expect(second).toContain('runs for the second time')
    expect(text(10, 'cond', 2)).toContain('the loop stops after 2 passes')
  })

  it('malloc, free and printf explain the heap, the dangling pointer and the output', () => {
    expect(text(13, 'stmt')).toContain('the address of a new block of heap memory from malloc()')
    const free = text(14, 'stmt')
    expect(free).toContain('releases the heap memory that h points to')
    expect(free).toContain('now a dangling pointer')
    const print = text(15, 'stmt')
    expect(print).toContain('printf reads the format string “x=%d\\n”')
    expect(print).toContain('“x” is 2')
    expect(print).toContain('The console now shows “x=2”')
  })

  it('return in main and the end of the program', () => {
    expect(text(16, 'return')).toContain('ends main and returns 0 to the operating system')
    expect(run.snapshots.at(-1)!.explain!.effect).toBe('Every heap block was freed, so no memory leaked.')
  })

  it('an error step explains that the program stops there', () => {
    const r = runC('int main(void) {\n    int *q = NULL;\n    *q = 4;\n    return 0;\n}', {})
    const last = r.snapshots.at(-1)!
    expect(last.kind).toBe('error')
    expect(last.explain!.what).toContain('The program stops on this line because of an error')
    expect(last.explain!.effect).toBe('Nothing after this line runs.')
  })

  it('the voice-over reads what, why, how and effect, and skips a reason this line already gave', () => {
    const steps = run.snapshots
    const first = steps.indexOf(at(11, 'stmt', 0)!)
    const second = steps.indexOf(at(11, 'stmt', 1)!)
    const x = steps[first].explain!
    expect(stepSpeech(steps, first)).toBe([x.what, x.why, x.how, x.effect].join(' '))
    expect(stepSpeech(steps, second)).not.toContain(x.why)
    expect(stepSpeech(steps, second)).toContain(steps[second].explain!.how)
  })
})
