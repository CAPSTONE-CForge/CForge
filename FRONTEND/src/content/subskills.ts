// Sub-skill catalogue. Sub-skills are the unit of diagnosis and remediation; objectives are the unit of reporting.
// Only the 17 technical objectives own sub-skills. Integrated objectives (1.7, 1.8, 3.6, 3.7, 2.7, 2.8) combine them.
// Content needs instructor review.
import type { ObjectiveId, SubSkillId } from '../services/api/types'

export type SubSkill = {
  id: SubSkillId
  objective: ObjectiveId
  label: string
  explanation: string
  guidingQuestion: string
  foundation?: SubSkillId
  demo?: string
}

const S = (id: SubSkillId, label: string, explanation: string, guidingQuestion: string, extra: Partial<SubSkill> = {}): SubSkill => ({
  id,
  objective: id.split('.').slice(0, 2).join('.') as ObjectiveId,
  label,
  explanation,
  guidingQuestion,
  ...extra,
})

export const SUBSKILLS: SubSkill[] = [
  // ---------------- 1.1 Function Declaration and Prototyping
  S('1.1.prototype', 'declares a function before calling it', 'The compiler reads the file from top to bottom. A call that appears before any declaration of the function is an error in modern C. A prototype (return type, name, parameter types, semicolon) announces the function early.', 'What one line could announce this function above the place where it is called?', { demo: 'functions/proto' }),
  S('1.1.signature-match', 'calls a function with the arguments its declaration lists', 'The call must pass as many arguments as the prototype lists, of matching types, in the same order.', 'How many parameters does the prototype list, and what type is each one?', { demo: 'functions/proto' }),
  S('1.1.declaration-parts', 'tells a prototype, a definition and a call apart', 'A prototype ends with a semicolon and has no body. A definition has a body in { }. A call uses the name with arguments.', 'Which of these lines gives the function its body, and which only promises it exists?'),
  // ---------------- 1.2 Function Definition and Implementation
  S('1.2.use-params', 'computes the result from its parameters', 'A function body works only with its parameters (and its own locals). The same body must give the right answer for any valid arguments.', 'If you called the function with the first test values by hand, what should come out — and does your body compute exactly that?', { demo: 'functions/body' }),
  S('1.2.numeric-types', 'keeps the precision the result needs', 'When both sides of / are integers, C throws the fraction away. Use a double operand (for example 2.0) when the result needs decimals.', 'Which operand could be a double so the division keeps its decimals?'),
  S('1.2.loop-progress', 'makes loops move toward their exit condition', 'A loop ends only when its condition becomes false. Something in the body must change a variable in the condition.', 'Which variable in the loop condition changes inside the loop body?'),
  // ---------------- 1.3 Function Invocation and Control Flow
  S('1.3.call-order', 'follows the order in which calls run and return', 'At a call, the caller pauses. The called function runs to its end (or return), its frame is removed, and the caller continues right after the call.', 'Which function is running when that line is printed, and who called it?', { demo: 'functions/order' }),
  S('1.3.nested-calls', 'evaluates nested calls from the inside out', 'In f(g(x)), g runs first and its result becomes the argument of f.', 'Which call has to finish first so the outer call has its argument?', { demo: 'functions/order' }),
  S('1.3.reuse-helpers', 'calls the given helper functions instead of repeating their work', 'Control should flow through the helper functions the task provides, passing each one the right arguments.', 'Which helper should run first, and what does it hand to the next one?'),
  // ---------------- 1.4 Return Values and Void Functions
  S('1.4.store-return', 'stores or uses a returned value', 'A returned value travels back to the caller. If nothing stores or uses it, it is lost the moment the call finishes.', 'After the call, which variable should hold the value the function gave back?', { demo: 'functions/retprint' }),
  S('1.4.return-not-print', 'returns a result instead of printing it', 'printf only shows text on the screen. The caller receives nothing it can calculate with. return hands the value back.', 'Does the caller need to see the value, or to use it?', { demo: 'functions/retprint' }),
  S('1.4.all-paths-return', 'returns a value on every path', 'If execution reaches the end of a non-void function without return, the caller receives garbage.', 'Follow each if/else branch: does every one end with a return?'),
  S('1.4.void-result', 'does not use the result of a void function', 'A void function gives nothing back, so its call cannot be stored or used in an expression.', 'Should this function return a value instead of only printing it?', { demo: 'functions/retprint' }),
  // ---------------- 1.5 Variable Scope and Lifetime
  S('1.5.local-scope', 'uses a variable only where it is visible', 'A local variable belongs to one function or block. Another function cannot see it — pass the value as a parameter instead.', 'Where is this variable declared, and is that place visible from here?', { demo: 'functions/scope' }),
  S('1.5.init-before-use', 'gives a variable a value before reading it', 'A local variable starts with garbage until it is assigned.', 'What value should this variable start with?'),
  S('1.5.lifetime', 'predicts when local, static and global variables exist', 'Locals disappear when their block or function ends. Globals live for the whole program. A static local keeps its value between calls.', 'When this function returns, which of its variables still exist?', { demo: 'functions/scope' }),
  // ---------------- 1.6 Basic Recursion and Base-Case Termination
  S('1.6.base-case', 'has a reachable base case', 'Each call adds a frame. Without a base case that is actually reached, frames pile up until the stack overflows.', 'For which input should the function stop calling itself and return directly?', { demo: 'functions/rec' }),
  S('1.6.smaller-call', 'makes each recursive call move toward the base case', 'Every recursive call must use an input that is closer to the base case than the current one.', 'Is the argument of the recursive call smaller (or closer to the stop) than the current input?', { demo: 'functions/rec' }),
  S('1.6.uses-recursion', 'solves the problem with a recursive call', 'This skill practises recursion: the function solves a smaller version of the same problem by calling itself.', 'What smaller version of the same problem could the function solve by calling itself?'),
  // ---------------- 3.1 Pointer Declaration, Initialization, and Dereferencing
  S('3.1.address-of', 'gets an address with &', '&x is the address of x. A pointer (or a pointer parameter) needs an address; passing x itself hands over a copy of its value, and a number is not an address.', 'Which operator gives you the address of a variable?', { demo: 'pointers/aim' }),
  S('3.1.deref-write', 'changes a value through *p', 'p holds an address. *p is the box at that address. Writing p = 10 tries to put a number into the pointer; *p = 10 changes the box the arrow points to.', 'Do you want to change where the arrow points, or the value at the end of the arrow?', { demo: 'pointers/aim' }),
  S('3.1.init-pointer', 'initializes a pointer before using it', 'A pointer declared without a value holds a garbage address. Give it a valid address (&x, an array, malloc) or NULL before using it.', 'Which variable should this pointer point to before it is used?', { demo: 'pointers/break' }),
  S('3.1.value-vs-address', 'tells a value (x, *p) from an address (&x, p)', '& gives an address; * follows an address to the value. Using one where the other belongs changes the meaning completely.', 'Read each & and * on the line aloud: “address of” or “value at”?', { demo: 'pointers/aim' }),
  // ---------------- 3.2 Pointer Arithmetic and Array Traversal
  S('3.2.ptr-arith', 'moves through an array with pointer arithmetic', 'p + 1 is the next element (sizeof(element) bytes further), and a[i] means *(a + i).', 'How would you reach element i using only the array name and +?', { demo: 'pointers/arith' }),
  S('3.2.bounds', 'stays inside the array bounds', 'Valid indexes are 0 to n - 1 (pointers a to a + n - 1). One step further reads or writes memory you do not own.', 'For an array of n elements, what is the last valid index — does your loop ever go past it?', { demo: 'pointers/arith' }),
  // ---------------- 3.3 Dynamic Memory Allocation and Deallocation
  S('3.3.alloc-size', 'requests n * sizeof(type) bytes', 'malloc counts bytes, not elements. n ints need n * sizeof(int) bytes.', 'How many bytes does one element take, and how many elements do you need?', { demo: 'pointers/heap' }),
  S('3.3.free-once', 'frees every heap block exactly once', 'Heap blocks live until free. Forgetting free leaks memory; freeing the same block twice corrupts the heap.', 'Where is the last place this block is used? Free it once, after that.', { demo: 'pointers/heap' }),
  S('3.3.no-use-after-free', 'stops using a block after free', 'After free the block belongs to the system again, and every pointer to it is dangling.', 'Can you read the value you need before freeing the block?', { demo: 'pointers/heap' }),
  // ---------------- 3.4 Double Pointers and Multi-Level Indirection
  S('3.4.ptr-levels', 'matches pointer levels (int * vs int **)', 'int * and int ** are different types. Count the stars and ampersands on both sides of an assignment or a call.', 'How many arrows separate this expression from the final int?', { demo: 'pointers/dbl' }),
  S('3.4.change-callers-pointer', 'changes the caller’s pointer through int **', 'To change which address the caller’s pointer holds, the function needs the pointer’s address (int **) and must assign *pp.', 'After the function returns, which pointer should hold the new address?', { demo: 'pointers/dbl' }),
  // ---------------- 3.5 Debugging Memory Faults and Invalid Dereferences
  S('3.5.null-guard', 'checks for NULL before dereferencing', 'NULL means “points to nothing”. Following it crashes the program, so check it first.', 'What should the function do when the pointer is NULL?', { demo: 'pointers/break' }),
  S('3.5.no-dangling', 'never uses the address of a variable that no longer exists', 'Locals die when their function returns, and a pointer to them becomes dangling. Memory that must outlive the function belongs on the heap (or with the caller).', 'Does the box this pointer points to still exist at this step?', { demo: 'pointers/break' }),
  S('3.5.read-fault', 'locates a memory fault from the error and the memory diagram', 'Each fault has a cause you can see in the memory diagram: no address yet, NULL, a dead frame, a freed block, or a step past the end.', 'At the failing step, where does the arrow point, and does that box still exist?', { demo: 'pointers/break' }),
  // ---------------- 2.1 Pass-by-Value Mechanics
  S('2.1.copy-semantics', 'predicts that a parameter is a separate copy', 'C passes copies. Changing a plain parameter changes only the function’s copy, which disappears when the function ends.', 'Is the box you change inside the function the caller’s box, or a copy in the function’s frame?', { demo: 'params/value' }),
  S('2.1.return-new-value', 'returns the new value instead of changing a copy', 'When a function computes one new value for the caller, it can return it, and the caller stores it.', 'How could the function hand the new value back to the caller?', { demo: 'params/value' }),
  S('2.1.value-or-address', 'chooses a value or an address parameter from what must change', 'One result → return it. A change the caller must see → a pointer parameter. Read-only data → a value or a const pointer.', 'What must be different for the caller after the call?', { demo: 'params/copy' }),
  // ---------------- 2.2 Simulated Pass-by-Reference Using Pointers
  S('2.2.pass-address', 'passes &var to an int * parameter', 'A pointer parameter needs the address of the caller’s variable, so the call passes &var.', 'Does the call hand over the variable’s value or its address?', { foundation: '3.1.address-of', demo: 'params/copy' }),
  S('2.2.write-through-param', 'writes *param, not param', 'Inside the function, *param = … changes the caller’s variable. param = … only changes the local copy of the address.', 'In the memory diagram, does your assignment change the arrow or the box it points to?', { foundation: '3.1.deref-write', demo: 'params/copy' }),
  S('2.2.pointer-and-return', 'combines a pointer parameter with a return value', 'A function can change the caller’s variable through a pointer and also return a separate value, which the caller must store.', 'Which result comes back through the pointer, and which through return?', { foundation: '1.4.store-return' }),
  // ---------------- 2.3 Read-Only Access with Const-Qualified Pointer Parameters
  S('2.3.const-readonly', 'marks read-only pointer parameters const', 'const T *p promises the function will only read *p. Use it when the function must not change the caller’s data.', 'Does this function need to change the data, or only read it?', { demo: 'params/const' }),
  S('2.3.no-write-const', 'does not write through a const pointer', 'Writing through a const pointer is a compile error. Compute into a local variable instead.', 'Which line writes through the const pointer, and could it write to a local instead?', { demo: 'params/const' }),
  // ---------------- 2.4 Passing Arrays and Null-Terminated Strings
  S('2.4.pass-size', 'passes the array size separately', 'An array parameter is really a pointer. sizeof inside the function gives the pointer size (8), so the caller passes the number of elements.', 'How does the function know how many elements there are?', { demo: 'params/arr' }),
  S('2.4.string-terminator', 'relies on the \\0 terminator', 'C strings end at \\0. Loops over a string stop there, and a copied string needs its \\0.', 'Where does this string end in memory?', { demo: 'params/arr' }),
  S('2.4.array-is-pointer', 'knows an array parameter points to the caller’s elements', 'Only the address of the first element is passed, so changes to elements inside the function stay in the caller’s array.', 'After the call, which array holds the changed elements?', { foundation: '3.2.ptr-arith', demo: 'params/arr' }),
  // ---------------- 2.5 Passing Struct Instances by Value vs. Pointer
  S('2.5.struct-pointer', 'uses a struct pointer to change the caller’s struct', 'A struct parameter is a full copy. Pass a struct pointer and use -> when the caller’s struct must change.', 'Is the struct you change inside this function the caller’s, or a copy?', { demo: 'params/struct' }),
  S('2.5.arrow-dot', 'uses . with a struct and -> with a struct pointer', 'Use . with a struct value and -> with a pointer to a struct (p->x means (*p).x).', 'Is this name a struct, or a pointer to one?', { demo: 'params/struct' }),
  // ---------------- 2.6 Function Pointers as Callback Parameters
  S('2.6.pass-function', 'passes a function by name, not a call', 'square passes the function itself; square(3) runs it now and passes its result.', 'Should the function run now, or be handed over to run later?', { demo: 'params/cb' }),
  S('2.6.call-callback', 'declares and calls a function-pointer parameter', 'A parameter like int (*op)(int, int) holds a function’s address; inside, call it like op(a, b).', 'What does the callback take and return, and where do you call it?', { demo: 'params/cb' }),
]

export const SUBSKILL: Record<SubSkillId, SubSkill> = Object.fromEntries(SUBSKILLS.map((s) => [s.id, s]))
export const SUBSKILLS_BY_OBJECTIVE: Partial<Record<ObjectiveId, SubSkill[]>> = SUBSKILLS.reduce(
  (m, s) => ((m[s.objective] ??= []).push(s), m),
  {} as Partial<Record<ObjectiveId, SubSkill[]>>,
)
