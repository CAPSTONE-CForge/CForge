// Topic overviews: a short read before practice, one per module.
// NEEDS INSTRUCTOR REVIEW: the wording and samples below are a draft for the adviser to check.
// Client-safe: no activity answers, reference solutions or hidden tests. It lives outside src/content on purpose,
// so it is not mirrored into the grading service (BACKEND/grading-service/scripts/sync-shared.mjs).
// Text between backticks is shown as code.
import type { ModuleId } from '../services/api/types'

export type TopicOverview = {
  /** 2 to 3 plain sentences */
  what: string
  why: string
  /** exactly 3 */
  keyIdeas: string[]
  /** the sample program, run read-only by the built-in interpreter */
  sample: string
  /** printed by the sample, checked by the unit tests */
  prints: string
  /** what to look for while stepping through */
  watch: string
  /** exactly 3 */
  mistakes: { mistake: string; instead: string }[]
  terms: { term: string; meaning: string }[]
}

export const OVERVIEWS: Record<ModuleId, TopicOverview> = {
  functions: {
    what: 'A function is a named block of code that does one job. You call it by its name and give it values to work with, and it can send one value back. A prototype is a one-line announcement above `main` that tells the compiler the function’s name, what it takes and what it returns, so `main` can call it before its body appears.',
    why: 'You write a job once and use it as many times as you need, and you split a big program into small parts you can read and test one at a time.',
    keyIdeas: [
      'A call jumps into the function. When the function returns, the program continues right after the call.',
      'Each call gets its own stack frame: fresh memory for its parameters and local variables, removed when the function returns.',
      '`return` sends one value back to the caller. A `void` function sends nothing back.',
    ],
    sample: String.raw`#include <stdio.h>

int twice(int n);              /* prototype: tells the compiler twice exists */

int main(void) {
    int result = twice(4);     /* call: sends 4 into twice */
    printf("%d\n", result);    /* prints 8 */
    return 0;
}

int twice(int n) {             /* definition: the function's body */
    return n * 2;              /* sends the answer back to main */
}`,
    prints: '8\n',
    watch: 'A frame for `twice` appears when `main` calls it and holds `n = 4`. It disappears when `twice` returns 8, and `result` becomes 8.',
    mistakes: [
      { mistake: 'Calling a function that has no prototype or definition above the call.', instead: 'Put the prototype above `main`, or define the function before `main`.' },
      { mistake: 'Printing the result inside the function and expecting the caller to get it.', instead: 'Send the value back with `return` and print it in the caller.' },
      { mistake: 'Passing too few or too many arguments.', instead: 'Give one argument for each parameter, in the order the prototype lists them.' },
    ],
    terms: [
      { term: 'Function', meaning: 'a named block of code that does one job.' },
      { term: 'Prototype', meaning: 'a one-line announcement of a function’s name, parameters and return type, ending in `;`.' },
      { term: 'Definition', meaning: 'the function’s first line plus its body in braces.' },
      { term: 'Parameter', meaning: 'a variable in the function’s first line that receives a value, like `n`.' },
      { term: 'Argument', meaning: 'the value you put in the call, like `4` in `twice(4)`.' },
      { term: 'Return value', meaning: 'the one value a function sends back with `return`.' },
      { term: 'Stack frame', meaning: 'the memory one call uses for its parameters and local variables.' },
    ],
  },
  pointers: {
    what: 'Every variable is stored at an address, a number that says where it is in memory. A pointer is a variable that holds an address. `&x` gives the address of `x`, and writing `*` in front of a pointer, called dereferencing, follows the address to the variable it points to.',
    why: 'Pointers let one part of a program reach and change a variable stored somewhere else. Arrays, strings and passing by address all build on them.',
    keyIdeas: [
      '`&x` means “the address of x”. `int *p = &x;` stores that address in `p`.',
      '`*p` means “the variable p points to”. Reading `*p` reads `x`, and `*p = 9` changes `x`.',
      'A pointer’s type says what it points to: an `int *` points to an `int`.',
    ],
    sample: String.raw`#include <stdio.h>

int main(void) {
    int x = 5;
    int *p = &x;               /* p holds the address of x */
    *p = 9;                    /* follow p to x and store 9 there */
    printf("%d\n", x);         /* prints 9 */
    return 0;
}`,
    prints: '9\n',
    watch: '`p` holds the teaching address of `x`, and an arrow joins them. When the program stores 9 through `p`, `x` changes from 5 to 9. CForge shows teaching addresses: made-up numbers that stand for places in memory. A real computer would show different ones.',
    mistakes: [
      { mistake: 'Writing `p = 9` when you mean to change `x`.', instead: 'Write `*p = 9`. Without `*`, you would replace the address itself.' },
      { mistake: 'Using `*p` before `p` holds an address.', instead: 'Give it an address first, for example `int *p = &x;`.' },
      { mistake: 'Reading the `*` in `int *p = &x;` as “follow p”.', instead: 'In a declaration, `*` only says that `p` is a pointer. The address goes into `p` itself.' },
    ],
    terms: [
      { term: 'Address', meaning: 'the number that says where a variable is in memory.' },
      { term: 'Pointer', meaning: 'a variable that holds an address.' },
      { term: 'Address-of (`&`)', meaning: 'gives a variable’s address.' },
      { term: 'Dereference (`*`)', meaning: 'follows a pointer to the variable it points to.' },
      { term: 'Teaching address', meaning: 'a made-up address CForge shows so you can follow memory.' },
    ],
  },
  params: {
    what: 'When you call a function, C copies each argument into the function’s parameter. This is pass by value: the function works on its own copy, so changing the parameter does not change the caller’s variable. To let a function change the caller’s variable, you pass its address instead, and the function follows that address with `*`; this is called pass by address.',
    why: 'It explains why some functions can change your variables and others cannot, and it is how one function can give back more than one result.',
    keyIdeas: [
      'Pass by value: the parameter is a copy. Changes stay inside the function and are gone when it returns.',
      'Pass by address: the parameter is a pointer to the caller’s variable. Changes made through `*` reach the original.',
      'The call shows which one you use: `addOneCopy(a)` sends a value, and `addOneAddress(&b)` sends an address.',
    ],
    sample: String.raw`#include <stdio.h>

void addOneCopy(int n) {       /* gets a copy of the value */
    n = n + 1;                 /* changes only the copy */
}

void addOneAddress(int *n) {   /* gets the address of the variable */
    *n = *n + 1;               /* changes the original */
}

int main(void) {
    int a = 5, b = 5;
    addOneCopy(a);             /* a stays 5 */
    addOneAddress(&b);         /* b becomes 6 */
    printf("%d %d\n", a, b);   /* prints 5 6 */
    return 0;
}`,
    prints: '5 6\n',
    watch: '`addOneCopy` changes its copy `n` to 6 while `a` stays 5. Then `addOneAddress` follows its pointer and changes `b` to 6.',
    mistakes: [
      { mistake: 'Expecting a function to change a variable you passed by value.', instead: 'Pass its address (`&b`) and change it through the pointer (`*n`).' },
      { mistake: 'Writing `addOneAddress(b)` when the function expects an address.', instead: 'Put `&` in front of the variable: `addOneAddress(&b)`.' },
      { mistake: 'Writing `n = n + 1` inside `addOneAddress`.', instead: 'Write `*n = *n + 1`. Without `*`, you change the pointer, not the variable it points to.' },
    ],
    terms: [
      { term: 'Pass by value', meaning: 'the function gets a copy of the argument.' },
      { term: 'Pass by address', meaning: 'the function gets the variable’s address, so it can change the original.' },
      { term: 'Parameter', meaning: 'the variable in the function that receives what the call sends.' },
      { term: 'Argument', meaning: 'what the call sends, a value or an address like `&b`.' },
      { term: 'Pointer parameter', meaning: 'a parameter declared with `*`, like `int *n`, that holds an address.' },
    ],
  },
}
