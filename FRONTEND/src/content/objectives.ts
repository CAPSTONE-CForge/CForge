import type { ModuleId, ObjectiveId } from '../services/api/types'
export type { ModuleId } from '../services/api/types'
/** Objective id ("specific objective"). Same type as ObjectiveId in the API contract. */
export type SOId = ObjectiveId

export type Objective = {
  id: SOId
  module: ModuleId
  title: string
  kind: 'technical' | 'integrated'
  /** Appendix B: genuine prerequisites (G). */
  genuine: SOId[]
  /** Appendix B: recommended sequencing gates (S), configurable (GATES below). */
  gates: SOId[]
  /** What must be satisfied before the objective opens (R9): genuine prerequisites and the enabled gates. */
  prereqs: SOId[]
  /** Objectives this objective's activities build on, as authored with the content (RELATED below). */
  related: SOId[]
  competencies: string[]
  what: string
  why: string
  next: string
  hints: [string, string, string]
}

export const MODULES: { id: ModuleId; title: string; stage: number; color: string; summary: string; why: string; next: string }[] = [
  {
    id: 'functions',
    title: 'Functions',
    stage: 1,
    color: 'sky',
    summary: 'Build, call and trace C functions: prototypes, definitions, control flow, return values, scope and recursion.',
    why: 'Every later topic runs inside functions. Pointers and parameter passing only make sense once you can follow how control and data move between frames.',
    next: 'Pointers reuse your understanding of variables, frames and scope to explain memory addresses.',
  },
  {
    id: 'pointers',
    title: 'Pointers',
    stage: 2,
    color: 'violet',
    summary: 'Work with addresses: declaring and dereferencing pointers, pointer arithmetic, the heap, double pointers and memory faults.',
    why: 'Pointers are how C reaches memory owned by someone else — another function, an array or the heap.',
    next: 'Parameter Passing combines functions and pointers: passing addresses so a function can change the caller’s data.',
  },
  {
    id: 'params',
    title: 'Parameter Passing',
    stage: 3,
    color: 'emerald',
    summary: 'Choose how data enters and leaves a function: copies, addresses, const, arrays, strings, structs and callbacks.',
    why: 'C always passes copies. Knowing what is copied — a value or an address — decides whether the caller’s data can change.',
    next: 'Integrated challenges ask you to combine all three modules in unfamiliar problems.',
  },
]

const H = (a: string, b: string, c: string): [string, string, string] => [a, b, c]

const DEFINED: Omit<Objective, 'prereqs' | 'related'>[] = [
  // ---------------- Functions
  {
    id: '1.1', module: 'functions', title: 'Function Declaration and Prototyping', kind: 'technical', genuine: [], gates: [],
    competencies: ['Tell a prototype, a definition and a call apart', 'Write a valid prototype (return type, name, parameter list, semicolon)'],
    what: 'You will tell apart a prototype (the promise that a function exists), a definition (its body) and a call (using it), and write prototypes that let main call functions defined later.',
    why: 'The compiler reads top to bottom. Without a prototype, calling a function that is defined further down is an error in modern C.',
    next: 'Once functions are declared correctly, you will write their bodies in SO 1.2.',
    hints: H('Look at where the function is called and where it is defined in the file.', 'The compiler reads from top to bottom. When it reaches the call, it has not seen the function yet.', 'What one line, ending in a semicolon, could you place above main so the compiler knows the return type and parameter types early?'),
  },
  {
    id: '1.2', module: 'functions', title: 'Function Definition and Implementation', kind: 'technical', genuine: ['1.1'], gates: [],
    competencies: ['Turn a requirement into a function body', 'Use parameters, expressions and control flow inside a function'],
    what: 'You will turn a written requirement into a working function body that uses its parameters and gives back the right result.',
    why: 'Most C programs are a set of small functions. Each must compute exactly what its name and parameters promise.',
    next: 'Next you will trace how control jumps between these functions (SO 1.3) and how results come back (SO 1.4).',
    hints: H('Re-read the requirement and list the inputs (parameters) and the single output.', 'Check the calculation: integer division drops decimals, and every path must reach a return.', 'If you called the function with the first test values by hand, what number should come out? Does your body compute exactly that?'),
  },
  {
    id: '1.3', module: 'functions', title: 'Function Invocation and Control Flow', kind: 'technical', genuine: ['1.1'], gates: ['1.2'],
    competencies: ['Predict the order in which lines run across calls', 'Call helper functions in the right order and with the right arguments'],
    what: 'You will follow the program as it jumps into a called function, runs it, and comes back to the exact place it left — including nested and conditional calls.',
    why: 'Reading code strictly top to bottom gives wrong predictions. Real execution follows calls and returns.',
    next: 'Scope (SO 1.5) and recursion (SO 1.6) depend on this picture of frames being created and removed.',
    hints: H('Use the visualizer and watch the call stack panel when a call happens.', 'Each call pushes a new frame; the caller pauses until the called function returns.', 'Which function is running at the step where the output appears? Who called it?'),
  },
  {
    id: '1.4', module: 'functions', title: 'Return Values and Void Functions', kind: 'technical', genuine: ['1.2', '1.3'], gates: [],
    competencies: ['Distinguish returning a value from printing it', 'Store and use a returned value', 'Choose void when nothing is returned'],
    what: 'You will separate returning a value (handing it back to the caller) from printing it (only showing it on screen), and use returned values correctly.',
    why: 'A function that prints instead of returning cannot be reused in calculations. A returned value that is not stored is lost.',
    next: 'Pointers (Module 2) and Parameter Passing (Module 3) build on knowing what a function gives back.',
    hints: H('Look at what the caller does with the result of the call.', 'printf only shows text; it does not give a value to the caller. A return value disappears if nobody stores or uses it.', 'After the call finishes, where does the value live in the caller? Is there a variable receiving it?'),
  },
  {
    id: '1.5', module: 'functions', title: 'Variable Scope and Lifetime', kind: 'technical', genuine: ['1.3'], gates: [],
    competencies: ['Decide where a variable can be used', 'Predict when a variable stops existing', 'Use local, global and static variables correctly'],
    what: 'You will decide where each variable can be used and how long it lives: locals die when their block or function ends, globals live all program long, and static locals keep their value between calls.',
    why: 'Same-named variables in different functions are different boxes. Mixing them up causes wrong values and, with pointers, dangling addresses.',
    next: 'Lifetime is the key idea behind dangling pointers in SO 3.5 and behind why pass-by-value cannot change the caller (SO 2.1).',
    hints: H('Check which function (and which block) each variable is declared in.', 'A variable declared inside a function or block is only visible there and disappears when it ends.', 'Could this function see that variable if it were in a different file? If not, how should the value get here?'),
  },
  {
    id: '1.6', module: 'functions', title: 'Basic Recursion and Base-Case Termination', kind: 'technical', genuine: ['1.3', '1.4', '1.5'], gates: [],
    competencies: ['Trace repeated calls and their frames', 'Write a base case that stops recursion', 'Make each call move toward the base case'],
    what: 'You will trace a function that calls itself, write a base case that stops it, and make every call move closer to that base case.',
    why: 'Without a correct base case each call adds a frame until the stack runs out (stack overflow).',
    next: 'Integrated objectives 1.7 and 1.8 combine recursion with the other function skills.',
    hints: H('Find the base case — the input that returns without calling the function again.', 'Check that each recursive call uses a smaller (or closer) input than the current one.', 'For the smallest test input, what should the function return immediately?'),
  },
  {
    id: '1.7', module: 'functions', title: 'Independent Modular Program Design', kind: 'integrated', genuine: ['1.2', '1.3', '1.4', '1.5'], gates: [],
    competencies: ['Split a problem into small reusable functions', 'Combine prototypes, definitions, calls, returns and scope'],
    what: 'You will split a problem into small, reusable functions and combine declaration, implementation, calls, returns and scope in one program.',
    why: 'Real programs are built from functions that each do one job. This is where the separate skills must work together.',
    next: 'Pointers extend modular design so functions can share and change memory.',
    hints: H('List the separate jobs in the problem; each job can be its own function.', 'Make each helper return its result instead of printing it, so the top function can combine them.', 'Which helper would you test first on its own? What should it return for the first sample?'),
  },
  {
    id: '1.8', module: 'functions', title: 'Efficient Control-Flow and Scope Reasoning', kind: 'integrated', genuine: ['1.3', '1.4', '1.5'], gates: [],
    competencies: ['Locate function-related bugs by reasoning, not trial and error', 'Fix control-flow, return and scope errors in few attempts'],
    what: 'You will find and fix function bugs by reasoning about control flow, return values and scope — aiming to fix them in few attempts.',
    why: 'Guess-and-run debugging wastes time and hides misconceptions. Tracing first leads to the real cause.',
    next: 'The same reasoning is reused when debugging memory faults in SO 3.5.',
    hints: H('Before changing code, step through it in the visualizer and find the first step where a value is wrong.', 'The bug is usually where a value is not returned, not stored, or comes from the wrong scope.', 'At the first wrong step, which variable did you expect to change, and which one changed instead?'),
  },
  // ---------------- Pointers
  {
    id: '3.1', module: 'pointers', title: 'Pointer Declaration, Initialization, and Dereferencing', kind: 'technical', genuine: [], gates: ['1.3', '1.5'],
    competencies: ['Tell an address from a stored value', 'Declare and initialize pointers with a valid address or NULL', 'Read and change a value through *p'],
    what: 'You will tell an address (&x) from a value (x), declare pointers, give them a valid address or NULL, and read or change the value they point to with *.',
    why: 'Every pointer bug starts with mixing up the pointer (an address) and the thing it points to (a value).',
    next: 'Pointer arithmetic (3.2), the heap (3.3) and passing addresses to functions (2.2) all use these three operators.',
    hints: H('Look at each * and & on the line and say what each one means here.', 'p holds an address; *p is the value stored at that address; &x is the address of x.', 'In the memory diagram, which box should change: the pointer box itself, or the box its arrow points to?'),
  },
  {
    id: '3.2', module: 'pointers', title: 'Pointer Arithmetic and Array Traversal', kind: 'technical', genuine: ['3.1'], gates: [],
    competencies: ['Move a pointer through array elements', 'Relate a[i] and *(a + i)', 'Stay inside array bounds'],
    what: 'You will move a pointer through an array, connect a[i] with *(a + i), and keep every access inside the array.',
    why: 'p + 1 moves to the next element, not the next byte. Going one step too far reads memory you do not own.',
    next: 'Dynamic arrays on the heap (3.3) and array parameters (2.4) rely on this.',
    hints: H('Check the loop condition that decides when the pointer stops.', 'p + 1 jumps sizeof(element) bytes. The last valid element is a + n - 1.', 'For an array of 3, which addresses are valid? Does your loop ever touch a + 3?'),
  },
  {
    id: '3.3', module: 'pointers', title: 'Dynamic Memory Allocation and Deallocation using malloc() and free()', kind: 'technical', genuine: ['3.1', '1.4'], gates: ['3.2'],
    competencies: ['Request the right size with malloc/calloc and sizeof', 'Check for NULL', 'Release memory with free exactly once'],
    what: 'You will request the right amount of heap memory with malloc or calloc and sizeof, check that it worked, and release it with free exactly once.',
    why: 'Heap memory lives until you free it. Wrong sizes overflow the block; forgetting free leaks memory; freeing twice crashes.',
    next: 'Double pointers (3.4) let functions hand newly allocated memory back to the caller.',
    hints: H('Look at the number passed to malloc and at where free is (or is not) called.', 'malloc counts bytes, not elements: n elements need n * sizeof(type). Every malloc needs one matching free.', 'How many bytes does your block need for the largest test? How many does your malloc request?'),
  },
  {
    id: '3.4', module: 'pointers', title: 'Double Pointers and Multi-Level Indirection', kind: 'technical', genuine: ['3.1'], gates: ['3.3'],
    competencies: ['Read int ** as a pointer to a pointer', 'Change a caller’s pointer through a double pointer'],
    what: 'You will read int ** as “a pointer to a pointer” and use it when a function must change which address a caller’s pointer holds.',
    why: 'Passing a pointer lets a function change the value it points to — but not the pointer itself. For that you need its address.',
    next: 'Memory fault debugging (3.5) and dynamic output parameters build on this.',
    hints: H('Count the levels: pp → p → value. Which level must change?', '*pp is the caller’s pointer; **pp is the final value. Assigning to pp only changes the local copy.', 'After the function returns, should the caller’s pointer hold a new address? Then which expression must you assign to?'),
  },
  {
    id: '3.5', module: 'pointers', title: 'Debugging Memory Faults and Invalid Dereferences', kind: 'technical', genuine: ['3.1', '3.2', '3.3', '1.5'], gates: [],
    competencies: ['Recognize uninitialized, NULL and dangling pointers', 'Fix out-of-bounds, use-after-free, double-free and leaks'],
    what: 'You will find and fix uninitialized, NULL and dangling pointers, out-of-bounds access, use-after-free, double free and memory leaks.',
    why: 'These faults may crash, or worse, silently produce wrong results. Knowing object lifetime is how you prevent them.',
    next: 'Integrated objectives 3.6 and 3.7 ask you to apply this independently in new problems.',
    hints: H('Run it and read the memory error: it names the pointer and what is wrong with it.', 'Ask: does this pointer hold a valid address right now — initialized, not NULL, not freed, and still alive?', 'At the failing step, where does the arrow point? Does that box still exist?'),
  },
  {
    id: '3.6', module: 'pointers', title: 'Independent Pointer and Memory Management', kind: 'integrated', genuine: ['3.2', '3.3'], gates: [],
    competencies: ['Combine pointers, pointer arithmetic and heap memory in complete solutions'],
    what: 'You will combine pointer declaration, pointer arithmetic and heap memory to build complete solutions on your own.',
    why: 'Real tasks need all memory skills at once, with no hints telling you which one applies.',
    next: 'Parameter Passing uses these skills to design function interfaces.',
    hints: H('Sketch the memory first: which blocks exist, who owns them, and who frees them.', 'Allocate with sizeof, walk with a pointer inside bounds, and free every block once.', 'At the end of the test, is every malloc matched by a free?'),
  },
  {
    id: '3.7', module: 'pointers', title: 'Transferable Memory-Model Reasoning', kind: 'integrated', genuine: ['3.3', '1.5'], gates: ['3.5'],
    competencies: ['Apply the memory model to unfamiliar problems', 'Reason about stack versus heap lifetime'],
    what: 'You will apply your picture of memory — addresses, lifetime, stack versus heap — to problems you have not seen before.',
    why: 'Transfer to new problems is the real test of understanding, not repeating a familiar exercise.',
    next: 'This reasoning is reused throughout Parameter Passing.',
    hints: H('Draw which variables are on the stack and which blocks are on the heap.', 'Stack variables die when their function returns; heap blocks live until freed.', 'Which memory must still exist after this function returns? Where should it live?'),
  },
  // ---------------- Parameter passing
  {
    id: '2.1', module: 'params', title: 'Pass-by-Value Mechanics', kind: 'technical', genuine: ['1.3', '1.5'], gates: ['3.1'],
    competencies: ['Predict that changing a parameter does not change the caller’s variable', 'Return a new value instead of expecting the original to change'],
    what: 'You will predict that a function receives a copy of each argument, so changing the parameter does not change the caller’s variable.',
    why: 'C always passes copies. Expecting the original to change is the most common parameter-passing misconception.',
    next: 'SO 2.2 shows how passing a copy of an address lets a function reach the original.',
    hints: H('Compare the box for the parameter with the box for the caller’s variable in the visualizer.', 'The parameter is a separate copy. When the function ends, the copy disappears.', 'If the caller needs the new value, how could the function hand it back?'),
  },
  {
    id: '2.2', module: 'params', title: 'Simulated Pass-by-Reference Using Pointers', kind: 'technical', genuine: ['2.1', '3.1'], gates: [],
    competencies: ['Pass an address with &', 'Change the caller’s variable through *param', 'Combine pointer parameters with return values'],
    what: 'You will pass a variable’s address with & and use *param inside the function so the caller’s variable really changes.',
    why: 'This is how C “returns” more than one value and how functions update data they do not own. Both halves (& in the call, * in the function) are needed.',
    next: 'Const (2.3), arrays (2.4) and structs (2.5) refine when and how to pass addresses.',
    hints: H('Check the call: does it pass the variable or its address?', 'The parameter type int * needs an address (&x). Inside, *p = ... changes the caller’s variable; p = ... only changes the local copy.', 'In the visualizer, does the parameter’s arrow point at the caller’s box?'),
  },
  {
    id: '2.3', module: 'params', title: 'Read-Only Access with Const-Qualified Parameters', kind: 'technical', genuine: ['2.2'], gates: [],
    competencies: ['Use const T * for data a function must not change', 'Decide between read-only and modifiable access'],
    what: 'You will mark pointer parameters const when the function must only read the data, and leave them non-const when it must change it.',
    why: 'const documents intent and lets the compiler stop accidental changes to the caller’s data.',
    next: 'Arrays and strings (2.4) are usually passed as const when only read.',
    hints: H('Decide whether the function should change the data or only read it.', 'const int *p means “I may read *p but not change it.” Writing through it is a compile error.', 'Does any line in your function write through the const pointer? Could it compute into a local instead?'),
  },
  {
    id: '2.4', module: 'params', title: 'Passing Arrays and Null-Terminated Strings', kind: 'technical', genuine: ['2.1', '3.2'], gates: [],
    competencies: ['Know that an array parameter is a pointer to the first element', 'Pass the size separately', 'Respect the \\0 terminator'],
    what: 'You will treat an array parameter as a pointer to its first element, pass the size separately, and handle the \\0 at the end of strings.',
    why: 'Because only the address is passed, changes to elements stay, and sizeof inside the function gives the pointer size, not the array size.',
    next: 'Integrated objective 2.7 asks you to choose array, pointer or value parameters yourself.',
    hints: H('Check how the function knows the number of elements.', 'Inside the function the array is just a pointer: sizeof gives 8. Pass n, or stop at \\0 for strings.', 'For the first test, how many elements are there, and where does your loop stop?'),
  },
  {
    id: '2.5', module: 'params', title: 'Passing Struct Instances by Value and Pointer', kind: 'technical', genuine: ['2.2'], gates: [],
    competencies: ['Predict that a struct parameter is a full copy', 'Use a struct pointer and -> to change the caller’s struct', 'Return a struct when building a new one'],
    what: 'You will predict that passing a struct copies the whole struct, and use a struct pointer with -> when the caller’s struct must change.',
    why: 'Struct copies look like the original but are separate. Using -> on a pointer reaches the real one.',
    next: 'Callbacks (2.6) and strategy selection (2.7) combine these choices.',
    hints: H('Check whether the function receives the struct or its address.', 'A struct parameter is a copy; changes vanish. With a pointer, use p->field to change the original.', 'In the visualizer, is the struct you change the caller’s struct or a copy inside the function frame?'),
  },
  {
    id: '2.6', module: 'params', title: 'Function Pointers as Callback Parameters', kind: 'technical', genuine: ['1.1', '2.1', '3.1'], gates: [],
    competencies: ['Declare a function-pointer parameter', 'Pass a function by name', 'Call a function through a pointer'],
    what: 'You will declare a function-pointer parameter, pass a function by name, and call it through the pointer to customize behaviour.',
    why: 'Callbacks let one function (like a sort or filter) work with many different rules.',
    next: 'Strategy selection (2.7) includes deciding when a callback is the right tool.',
    hints: H('Check how the function is passed in the call: with or without ( ).', 'Pass the function name (square), not a call (square(2)). Inside, call it like f(x).', 'What type does the parameter promise: what does the callback take and return?'),
  },
  {
    id: '2.7', module: 'params', title: 'Independent Parameter Strategy Selection', kind: 'integrated', genuine: ['2.2', '2.4'], gates: ['2.3', '2.5'],
    competencies: ['Choose value, pointer, const pointer, array or struct parameters from the requirements'],
    what: 'You will read a requirement and choose the parameter strategy yourself: value, pointer, const pointer, array, struct or a return value.',
    why: 'Real tasks do not say “use a pointer”. You must infer it from what must change and what must stay the same.',
    next: 'Integrated challenges combine this with heap memory and recursion.',
    hints: H('List what the caller gives the function and what must change afterwards.', 'One result → return it. Several results or a change to the caller → pointer parameters. Read-only bulk data → const pointer.', 'Look at how the tests call your function. What types do those arguments have?'),
  },
  {
    id: '2.8', module: 'params', title: 'Reduced Trial-and-Error Signature Adjustment', kind: 'integrated', genuine: ['2.2', '1.1'], gates: [],
    competencies: ['Fix parameter-passing errors by reasoning about copying and indirection', 'Match function signatures and calls in few attempts'],
    what: 'You will fix mismatches between function signatures and calls by reasoning about copies, addresses and indirection — in as few attempts as possible.',
    why: 'Randomly adding & or * until it compiles hides the misconception. Reasoning first fixes it for good.',
    next: 'This closes the Parameter Passing stage before integrated challenges.',
    hints: H('Read the compiler message: it names the argument and the types involved.', 'Match levels: an int * parameter needs &variable; an int parameter needs the value (*p if you hold a pointer).', 'What does the caller hold — a value or an address — and what does the parameter expect?'),
  },
]

/** Prerequisite Dependency Model configuration (FR-PDM-01, FR-PDM-04), fixed per release. The model itself is Appendix B
 *  of the SRS and requires instructor validation.
 *  - `disabled`: sequencing gates switched off, as `objective<gate` (for example '3.1<1.3'); none by default.
 *  - `satisfiedByDiagnosticFastTrack`: a gate also counts as satisfied when the skill check set the gate objective's
 *    fast-track flag. Off by default: the proposal unlocks later modules through fast-track verification, not through
 *    diagnostic results alone. */
export const GATES: { disabled: string[]; satisfiedByDiagnosticFastTrack: boolean } = { disabled: [], satisfiedByDiagnosticFastTrack: false }

/** Objectives whose sub-skills an objective's activities build on, as authored with the content. It is the scope of the
 *  activities' sub-skill tags and of the candidate weak prerequisites for a misconception signature (R7, FR-PDM-07; the
 *  proposal's signature catalog maps, for example, an ignored return value in an SO 2.2 task to SO 1.4, which Appendix B
 *  lists as contextual for 2.2). It is kept apart from the dependency model, which decides access (R9) only, so a
 *  change to the model or its gates never changes the content's tags or the remediation candidates. Researcher-defined;
 *  instructor review pending. */
const RELATED: Record<SOId, SOId[]> = {
  '1.1': [], '1.2': ['1.1'], '1.3': ['1.2'], '1.4': ['1.2'], '1.5': ['1.3'], '1.6': ['1.3', '1.4'], '1.7': ['1.1', '1.2', '1.3', '1.4', '1.5'], '1.8': ['1.3', '1.5'],
  '3.1': ['1.4', '1.5'], '3.2': ['3.1'], '3.3': ['3.1'], '3.4': ['3.1'], '3.5': ['3.1', '3.2', '3.3'], '3.6': ['3.2', '3.3'], '3.7': ['3.5'],
  '2.1': ['1.4', '1.5', '3.1'], '2.2': ['2.1', '3.1'], '2.3': ['2.2'], '2.4': ['2.1', '3.2'], '2.5': ['2.2'], '2.6': ['2.2', '1.3'], '2.7': ['2.2', '2.4', '2.5'], '2.8': ['2.2'],
}

export const OBJECTIVES: Objective[] = DEFINED.map((o) => {
  const gates = o.gates.filter((g) => !GATES.disabled.includes(`${o.id}<${g}`))
  return { ...o, gates, prereqs: [...o.genuine, ...gates], related: RELATED[o.id] }
})

export const OBJ = Object.fromEntries(OBJECTIVES.map((o) => [o.id, o])) as Record<SOId, Objective>
export const SEQUENCE: SOId[] = OBJECTIVES.map((o) => o.id)
