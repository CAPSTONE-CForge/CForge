// Error patterns (misconceptions). Each one points at exactly one sub-skill; a pattern with no sub-skill
// is never used for diagnosis ("never invent a diagnosis").
import type { SubSkillId } from '../services/api/types'

export type ErrorPattern = { id: string; label: string; subSkill: SubSkillId; explain: string; question: string }

const M = (id: string, subSkill: SubSkillId, label: string, explain: string, question: string): ErrorPattern => ({ id, subSkill, label, explain, question })

export const ERROR_PATTERNS: ErrorPattern[] = [
  M('M_ADDR_MISSING', '3.1.address-of', 'Passes a value where an address is needed', 'The parameter is a pointer, so it needs an address. Passing the variable itself sends a copy of its value (for example 75), and a number is not an address.', 'Which operator gives you the address of a variable?'),
  M('M_DEREF_MISSING', '3.1.deref-write', 'Changes the pointer instead of the value it points to', 'Writing p = 10 tries to put a number into the pointer box. To change the box the arrow points to, write *p = 10.', 'Do you want to change where the arrow points, or the value at the end of the arrow?'),
  M('M_ADDR_EXTRA', '3.1.value-vs-address', 'Passes an address where a value is needed', 'The parameter is a plain value, so it needs the number itself. &x is the address of x; if you hold a pointer p, *p gives the value.', 'Does this parameter want the value or its location?'),
  M('M_STAR_AMP', '3.1.value-vs-address', 'Mixes up & and *', '& gives an address; * follows an address to the value. Using one where the other belongs changes the meaning completely.', 'Read each & and * on the line aloud: “address of” or “value at”?'),
  M('M_UNINIT_PTR', '3.1.init-pointer', 'Uses a pointer before giving it an address', 'A pointer declared without a value holds garbage. Dereferencing it reaches a random location.', 'Which variable should this pointer point to before it is used?'),
  M('M_RET_IGNORED', '1.4.store-return', 'Ignores the value a function returns', 'The function hands a value back, but nothing stores or uses it, so it is lost the moment the call finishes.', 'After the call, which variable should hold the returned value?'),
  M('M_PRINT_NOT_RETURN', '1.4.return-not-print', 'Prints a result instead of returning it', 'printf only shows text on the screen. The caller gets nothing it can calculate with. return hands the value back.', 'Does the caller need to see the value, or use it?'),
  M('M_NO_RETURN', '1.4.all-paths-return', 'A path through the function has no return', 'If execution reaches the end of a non-void function without return, the caller receives garbage.', 'Follow each if/else branch: does every one end with return?'),
  M('M_RET_VOID', '1.4.void-result', 'Uses the result of a void function', 'A void function gives nothing back, so its call cannot be stored or used in an expression.', 'Should this function return a value instead of printing it?'),
  M('M_NO_PROTOTYPE', '1.1.prototype', 'Calls a function before it is declared', 'The compiler reads top to bottom. A call that appears before any declaration is an error in modern C.', 'What one line could announce this function above main?'),
  M('M_ARG_COUNT', '1.1.signature-match', 'Call does not match the declaration', 'The number of arguments in the call must match the parameters in the prototype.', 'How many parameters does the prototype list?'),
  M('M_SCOPE', '1.5.local-scope', 'Uses a variable outside the function or block where it exists', 'Local variables belong to one function (or block). Another function cannot see them; pass the value as a parameter.', 'Where is this variable declared, and is that place visible here?'),
  M('M_UNDECLARED', '1.5.local-scope', 'Uses a name that was never declared here', 'Every variable must be declared before it is used in the current scope.', 'Where should this variable be declared?'),
  M('M_UNINIT_VAR', '1.5.init-before-use', 'Reads a variable before giving it a value', 'A local variable starts with garbage until you assign it.', 'What value should this variable start with?'),
  M('M_COPY', '2.1.copy-semantics', 'Expects a function to change the caller’s variable through a copy', 'C passes copies. Changing a plain parameter changes only the function’s copy, which disappears when the function ends.', 'If the caller needs the change, should the function return it or receive an address?'),
  M('M_NO_BASE_CASE', '1.6.base-case', 'Recursion never reaches a base case', 'Each call adds a frame. Without a reachable base case, frames pile up until the stack overflows.', 'For which input should the function stop calling itself?'),
  M('M_NO_RECURSION', '1.6.uses-recursion', 'Solves a recursion task without recursion', 'This objective practises recursion: the function must call itself on a smaller input.', 'What smaller version of the same problem can the function solve by calling itself?'),
  M('M_CALL_ORDER', '1.3.call-order', 'Does not follow the order calls run in', 'The caller pauses at the call and continues after the callee returns, so output follows the calls, not the file order.', 'Which function is running when this line appears?'),
  M('M_REUSE_HELPER', '1.3.reuse-helpers', 'Does not call the given helpers', 'The task requires reusing the given helper functions so control flows through them.', 'Which helper should run first, and what does it hand to the next?'),
  M('M_INFINITE_LOOP', '1.2.loop-progress', 'Loop never ends', 'The loop condition never becomes false because nothing in the body moves toward it.', 'Which variable in the condition changes inside the loop?'),
  M('M_INT_DIV', '1.2.numeric-types', 'Integer division drops the decimals', 'When both sides of / are integers, C throws away the fraction.', 'How can you make one side a double?'),
  M('M_NULL_DEREF', '3.5.null-guard', 'Dereferences a NULL pointer', 'NULL means “points to nothing”. Following it crashes the program.', 'What should the function do when the pointer is NULL?'),
  M('M_DANGLING', '3.5.no-dangling', 'Uses the address of a variable that no longer exists', 'Local variables die when their function returns. A pointer to them becomes dangling.', 'Where should memory live if it must outlast the function — stack or heap?'),
  M('M_USE_AFTER_FREE', '3.3.no-use-after-free', 'Uses heap memory after free', 'After free, the block belongs to the system again. Pointers to it are dangling.', 'Can you read the value before freeing it?'),
  M('M_DOUBLE_FREE', '3.3.free-once', 'Frees the same block twice (or frees memory not from malloc)', 'Each malloc gets exactly one free of the start address. Freeing again corrupts the heap.', 'Which pointer owns this block, and where is it freed?'),
  M('M_LEAK', '3.3.free-once', 'Forgets to free heap memory', 'Heap blocks live until freed. Without free, the memory is leaked.', 'Where is the last place this block is used? Free it after that.'),
  M('M_SIZEOF_MALLOC', '3.3.alloc-size', 'Requests bytes instead of elements', 'malloc counts bytes. n ints need n * sizeof(int) bytes.', 'How many bytes does one int take?'),
  M('M_BOUNDS', '3.2.bounds', 'Accesses memory outside an array', 'Valid indexes are 0 to n - 1 (pointers a to a + n - 1). One more step reads memory you do not own.', 'What is the last valid index for an array of n elements?'),
  M('M_PTR_ARITH', '3.2.ptr-arith', 'Does not use pointer arithmetic', 'This objective practises *(a + i) or a moving pointer instead of plain indexing.', 'How would you reach element i using only a and +?'),
  M('M_DOUBLE_PTR', '3.4.change-callers-pointer', 'Changes a local pointer copy instead of the caller’s pointer', 'To change which address the caller’s pointer holds, the function needs the pointer’s address (int **) and must assign *pp.', 'Which pointer should hold the new address after the function returns?'),
  M('M_PTR_LEVEL', '3.4.ptr-levels', 'Pointer levels do not match', 'int * and int ** are different: count the stars and ampersands on both sides.', 'How many arrows separate this expression from the final int?'),
  M('M_CONST_WRITE', '2.3.no-write-const', 'Writes through a const pointer', 'const T * means read-only. Writing through it is a compile error.', 'Should this function change the data or only read it?'),
  M('M_CONST_MISSING', '2.3.const-readonly', 'Leaves a read-only parameter without const (or drops const)', 'Mark a pointer parameter const when the function must only read the data.', 'Does any line in this function need to change the data?'),
  M('M_ARRAY_SIZE', '2.4.pass-size', 'Uses sizeof on an array parameter', 'An array parameter is really a pointer. sizeof gives the pointer size (8), not the number of elements.', 'How can the caller tell the function how many elements there are?'),
  M('M_STRING_TERM', '2.4.string-terminator', 'Forgets the \\0 at the end of a string', 'C strings end at \\0. Without it, functions keep reading past the end.', 'Where does this string end in memory?'),
  M('M_STRUCT_COPY', '2.5.struct-pointer', 'Changes a struct copy instead of the original', 'A struct parameter is a full copy. Use a struct pointer and -> to change the caller’s struct.', 'Is the struct you change inside this function the caller’s, or a copy?'),
  M('M_ARROW_DOT', '2.5.arrow-dot', 'Uses . on a pointer or -> on a struct', 'Use . with a struct value and -> with a pointer to a struct.', 'Is this name a struct or a pointer to one?'),
  M('M_FNPTR', '2.6.pass-function', 'Calls the function instead of passing it', 'square passes the function; square(3) runs it and passes the result.', 'Should the function run now, or be handed over to run later?'),
  M('M_CALLBACK', '2.6.call-callback', 'Does not call the function it was given', 'A function-pointer parameter is only useful if the function calls it, like op(a, b).', 'Where in your function is the callback called?'),
  M('M_STRATEGY', '2.1.value-or-address', 'Chooses a parameter strategy that does not fit the requirement', 'One result → return it. Changes the caller must see → pointer parameters. Read-only data → const pointer.', 'What must change for the caller after the call?'),
  M('M_ARRAY_PARAM', '2.4.array-is-pointer', 'Expects array changes inside a function to be lost', 'The array parameter points at the caller’s elements, so changes to them stay.', 'Which array’s elements does the function change?'),
]

export const PATTERN: Record<string, ErrorPattern> = Object.fromEntries(ERROR_PATTERNS.map((m) => [m.id, m]))

/** Interpreter diagnostic code → error pattern. */
export const DIAG_TO_PATTERN: Record<string, string> = {
  E_ARG_NOT_ADDRESS: 'M_ADDR_MISSING',
  E_SCANF_NOT_ADDRESS: 'M_ADDR_MISSING',
  E_INT_TO_PTR: 'M_DEREF_MISSING',
  E_ARG_IS_ADDRESS: 'M_ADDR_EXTRA',
  E_PTR_TO_INT: 'M_ADDR_EXTRA',
  E_DEREF_NONPTR: 'M_STAR_AMP',
  // a pointer printed with %d (value vs address). A floating value with %d or a non-string with %s is E_PRINTF_FORMAT,
  // a format slip with no sub-skill of its own: it is reported, never diagnosed as & / * confusion
  E_PRINTF_TYPE: 'M_STAR_AMP',
  W_UNUSED_RETURN: 'M_RET_IGNORED',
  E_VOID_USE: 'M_RET_VOID',
  W_NO_RETURN: 'M_NO_RETURN',
  W_NO_RETURN_VALUE: 'M_NO_RETURN',
  E_NO_PROTOTYPE: 'M_NO_PROTOTYPE',
  E_ARG_COUNT: 'M_ARG_COUNT',
  E_SCOPE: 'M_SCOPE',
  E_UNDECLARED: 'M_UNDECLARED',
  W_UNINIT_READ: 'M_UNINIT_VAR',
  E_STACK_OVERFLOW: 'M_NO_BASE_CASE',
  E_UNINIT_PTR: 'M_UNINIT_PTR',
  E_NULL_DEREF: 'M_NULL_DEREF',
  E_DANGLING: 'M_DANGLING',
  W_RETURN_LOCAL_ADDR: 'M_DANGLING',
  E_USE_AFTER_FREE: 'M_USE_AFTER_FREE',
  E_DOUBLE_FREE: 'M_DOUBLE_FREE',
  E_FREE_INVALID: 'M_DOUBLE_FREE',
  W_LEAK: 'M_LEAK',
  W_MALLOC_NO_SIZEOF: 'M_SIZEOF_MALLOC',
  E_OUT_OF_BOUNDS: 'M_BOUNDS',
  E_PTR_LEVEL: 'M_PTR_LEVEL',
  E_CONST_ASSIGN: 'M_CONST_WRITE',
  W_DISCARD_CONST: 'M_CONST_MISSING',
  E_ARROW: 'M_ARROW_DOT',
  E_DOT: 'M_ARROW_DOT',
  E_FNPTR_CALLED: 'M_FNPTR',
  E_STEP_LIMIT: 'M_INFINITE_LOOP',
  E_NO_TERMINATOR: 'M_STRING_TERM',
  E_STR_LITERAL: 'M_STRING_TERM',
}

/** Diagnostics located in the test harness: the student's signature does not fit how the function is used. */
export const HARNESS_TO_PATTERN: Record<string, string> = {
  E_ARG_IS_ADDRESS: 'M_COPY',
  E_ARG_NOT_ADDRESS: 'M_STRATEGY',
  E_PTR_LEVEL: 'M_DOUBLE_PTR',
  E_TYPE: 'M_STRUCT_COPY',
  E_ARG_COUNT: 'M_ARG_COUNT',
  // the tests use the function's result, but the student declared it void (Phase 6: was undiagnosed)
  E_VOID_USE: 'M_RET_VOID',
}

// More specific / conceptual patterns first.
export const PATTERN_PRIORITY = [
  'M_ADDR_MISSING', 'M_DEREF_MISSING', 'M_ADDR_EXTRA', 'M_RET_IGNORED', 'M_RET_VOID', 'M_PRINT_NOT_RETURN', 'M_DOUBLE_PTR', 'M_PTR_LEVEL',
  'M_STRUCT_COPY', 'M_COPY', 'M_FNPTR', 'M_CALLBACK', 'M_CONST_WRITE', 'M_CONST_MISSING', 'M_ARRAY_SIZE', 'M_ARRAY_PARAM', 'M_UNINIT_PTR', 'M_NULL_DEREF',
  'M_DANGLING', 'M_USE_AFTER_FREE', 'M_DOUBLE_FREE', 'M_SIZEOF_MALLOC', 'M_BOUNDS', 'M_LEAK', 'M_NO_BASE_CASE', 'M_NO_PROTOTYPE', 'M_ARG_COUNT',
  'M_SCOPE', 'M_STAR_AMP', 'M_ARROW_DOT', 'M_STRING_TERM', 'M_NO_RETURN', 'M_INFINITE_LOOP', 'M_NO_RECURSION', 'M_CALL_ORDER', 'M_REUSE_HELPER',
  'M_PTR_ARITH', 'M_STRATEGY', 'M_UNINIT_VAR', 'M_UNDECLARED', 'M_INT_DIV',
]
export function sortPatterns(ids: string[]) {
  const rank = (x: string) => { const i = PATTERN_PRIORITY.indexOf(x); return i < 0 ? 999 : i }
  return [...new Set(ids)].filter((x) => PATTERN[x]).sort((a, b) => rank(a) - rank(b))
}
