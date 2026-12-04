# Phase 6: CForge's C interpreter compared with GCC (NFR-REL-08)

Technical validation of the interpreter's output against a standard C compiler, on the programs CForge actually runs.
Engine engine-2026.12.7, content 2026.12.4, release `initial-207-hard-selected-1-substituted-1`, 4 December 2026.
Evidence: `phase6-evidence/gcc-comparison.txt`, with the full per-program data in `gcc-comparison.json` in the run
directory.

## 1. Method
- **Compiler:** GCC 13.2.0 (MSYS2 UCRT64, Windows 11), `-std=c11 -O0 -Wall -Wextra` (unused-* warnings off).
- **Programs (582):**
  - **Reference suite (568):** every released activity's reference solution, plus every integrated challenge and
    fixture-form task. Each is assembled with each of its tests' `main` exactly as the grader assembles it, and run
    with the test's input.
  - **Targeted extras (14)** in `FRONTEND/scripts/gcc-programs/`:
    - one per area: functions/scope/static, recursion, arithmetic and conversions, printf conversions, pointers,
      arrays and strings, heap, structs, parameter passing and double pointers, function pointers, scanf input,
      control flow;
    - two that document known limits (marked `// expect:`).
  - All extras are free of undefined behaviour.
- **Comparison:**
  - stdout compared byte for byte, then after the grader's own normalization;
  - runtime errors and compile errors compared by category;
  - GCC warnings recorded.
- **Rerun:** `npx tsx scripts/gcc-compare.ts <out-dir>` (GCC from `CFORGE_GCC`, default `C:/msys64/ucrt64/bin/gcc.exe`).

## 2. Results

| Set | Programs | Identical output | Both stop with a runtime error | Differs |
|---|---|---|---|---|
| Reference suite | 568 | 566 | 1 (3.5-E1: NULL dereference) | 1 (3.5-E2: intended undefined behaviour, see below) |
| Targeted extras | 14 | 12 | 0 | 2 documented limits |
| **Total** | **582** | **578** | **1** | **3** |

Every module agrees: SO 1.1–1.8, 3.1–3.7 and 2.1–2.8 are all identical, except the two SO 3.5 programs above.

### The three that are not identical
1. **3.5-E2 (use after free).**
   - The activity's reference demonstrates a use after free on purpose: SO 3.5 teaches reading memory faults.
   - GCC's executable happens to print a value, because the behaviour is undefined, and GCC itself warns "pointer 'p'
     used after 'free'".
   - The interpreter stops with "use after free". This is the intended, safer behaviour for a teaching tool. There is
     no defined C output to agree with.
2. **Extra 13 (step budget).**
   - About 22,000 recursive calls exceed the interpreter's 200,000-step guard against infinite loops, so the run stops
     with `E_STEP_LIMIT`. GCC finishes.
   - This guard is documented. No released activity comes near it.
3. **Extra 14 (array of function pointers).**
   - Outside the interpreter's C subset, so the interpreter refuses it at compile time with a clear message. GCC
     compiles it.
   - The supported language scope was **not** expanded (Phase 6 restriction).

### Defects found and fixed by the comparison (B6-19)
- **What differed:** the first run showed printf differences that the reference suite never exercised:
  - the `+` and space flags were ignored;
  - zero padding of negative numbers was wrong;
  - `%e` printed a one-digit exponent;
  - `%g` followed JavaScript's formatting;
  - `%u` printed negative 32-bit values as negative.
- **Fix:** all five corrected in `interpreter.ts`.
- **Tests:** `tests/phase6-gcc-printf.test.ts` pins them to GCC's output.
- **Effect on released content:** none. All 568 reference programs printed the same before and after.

### GCC warnings on identical programs
- **2.4-E2:** `sizeof` on an array parameter. This is the activity's intended teaching point (2.4.pass-size), and the
  printed result is the same.
- **Extra 09:** a parameter that is set but not used, which is part of the program's demonstration that a copy
  changes nothing.

## 3. Platform note
- **Rounding of exact ties:** Windows UCRT's printf rounds exact decimal ties away from zero, for example `%.1f` of
  2.25 gives `2.3`. The interpreter matches this.
- **Other C libraries:** glibc (Linux) rounds such ties to even (`2.2`).
- **Effect on the activities:** no released activity's expected output depends on such a tie. A Linux comparison was
  not run.

## 4. Conclusion for NFR-REL-08
- **Interpreter part: met.** NFR-REL-08 asks for 100% output and diagnostic-category agreement with GCC on the reference
  suite. Every program with defined behaviour agrees: 566 identical, and 1 where both stop with a fault. The single
  difference is a deliberate demonstration of undefined behaviour, which the interpreter reports as a memory fault.
- **Visualizer part: not independently verified.** The requirement's second part, agreement with independently
  verified reference traces, is checked only against the authors' expected traces (`tests/interpreter.test.ts`,
  visualizer tests). No independent trace oracle was used.
- **Traceability status:** NFR-REL-08 is therefore recorded as *validated for the interpreter, visualizer traces
  pending independent verification*.
- **What this is not:** agreement with GCC on the activities is not a claim about arbitrary C programs. The
  interpreter supports a documented subset of C.
