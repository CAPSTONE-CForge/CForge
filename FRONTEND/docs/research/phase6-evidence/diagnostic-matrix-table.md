| Sub-skill | Evidence channels | Diagnostic codes / patterns | Test-tagged activities | Diagnostic criteria | Items (diag / quick check) | Reinforcement pool | Prerequisite trigger (dependent objectives) | Reassessment | Probe: applied → named / other mistakes named as this | Level |
|---|---|---|---|---|---|---|---|---|---|---|
| 1.1.prototype | diagnostic, test-tag, check | E_NO_PROTOTYPE (M_NO_PROTOTYPE) | 9 | 9 | 2 / 1 | 8 | 22 | quick check | 1 failed → 0 / 0 | fully |
| 1.1.signature-match | diagnostic, test-tag, check | E_ARG_COUNT, harness:E_ARG_COUNT (M_ARG_COUNT) | 1 | 1 | 0 / 1 | 4 | 22 | quick check | — / 0 | fully |
| 1.1.declaration-parts | test-tag | — | 1 | 0 | 0 / 1 | 4 | 22 | quick check | 1 failed → 0 / 0 | partially |
| 1.2.use-params | test-tag, divergence | — | 19 | 0 | 1 / 1 | 15 | 21 | quick check | 26 failed → 11 / 3 | fully |
| 1.2.numeric-types | diagnostic, test-tag, divergence | — (M_INT_DIV) | 1 | 0 | 1 / 1 | 4 | 21 | quick check | 0 failed → 0 / 0 | fully |
| 1.2.loop-progress | diagnostic, test-tag | E_STEP_LIMIT (M_INFINITE_LOOP) | 2 | 0 | 0 / 1 | 8 | 21 | quick check | 73 failed → 69 / 0 | fully |
| 1.3.call-order | diagnostic, test-tag, check, divergence | — (M_CALL_ORDER) | 6 | 1 | 1 / 1 | 6 | 20 | quick check | 14 failed → 13 / 0 | fully |
| 1.3.nested-calls | test-tag | — | 7 | 0 | 1 / 1 | 8 | 20 | quick check | 1 failed → 0 / 0 | partially |
| 1.3.reuse-helpers | diagnostic, test-tag, check, divergence | — (M_REUSE_HELPER) | 7 | 4 | 0 / 1 | 12 | 20 | quick check | — / 0 | fully |
| 1.4.store-return | diagnostic, test-tag, check | W_UNUSED_RETURN (M_RET_IGNORED) | 5 | 3 | 1 / 1 | 6 | 18 | quick check | 1 failed → 0 / 1 | fully |
| 1.4.return-not-print | diagnostic, test-tag, check, divergence | — (M_PRINT_NOT_RETURN) | 17 | 3 | 1 / 1 | 13 | 18 | quick check | 179 failed → 59 / 0 | fully |
| 1.4.all-paths-return | diagnostic, divergence | W_NO_RETURN, W_NO_RETURN_VALUE (M_NO_RETURN) | 0 | 0 | 0 / 1 | 7 | 18 | quick check | 156 failed → 155 / 0 | fully |
| 1.4.void-result | diagnostic, test-tag, check | E_VOID_USE, harness:E_VOID_USE (M_RET_VOID) | 3 | 1 | 0 / 1 | 4 | 18 | quick check | 13 failed → 1 / 0 | fully |
| 1.5.local-scope | diagnostic, test-tag, check | E_SCOPE, E_UNDECLARED (M_SCOPE, M_UNDECLARED) | 14 | 1 | 1 / 1 | 11 | 18 | quick check | 3 failed → 2 / 11 | fully |
| 1.5.init-before-use | diagnostic, test-tag | W_UNINIT_READ (M_UNINIT_VAR) | 11 | 0 | 0 / 1 | 12 | 18 | quick check | 87 failed → 86 / 1 | fully |
| 1.5.lifetime | test-tag, check, divergence | — | 6 | 1 | 1 / 1 | 5 | 18 | quick check | 7 failed → 6 / 0 | fully |
| 1.6.base-case | diagnostic, test-tag, divergence | E_STACK_OVERFLOW (M_NO_BASE_CASE) | 9 | 0 | 2 / 0 | 7 | 0 | own objective | 45 failed → 4 / 2 | fully |
| 1.6.smaller-call | test-tag, divergence | — | 7 | 0 | 1 / 0 | 5 | 0 | own objective | 5 failed → 0 / 0 | fully |
| 1.6.uses-recursion | diagnostic, test-tag, check | — (M_NO_RECURSION) | 5 | 4 | 0 / 0 | 5 | 0 | own objective | — / 0 | fully |
| 3.1.address-of | diagnostic, test-tag, check | E_ARG_NOT_ADDRESS, E_SCANF_NOT_ADDRESS (M_ADDR_MISSING) | 12 | 1 | 0 / 1 | 9 | 14 | quick check | 24 failed → 21 / 0 | fully |
| 3.1.deref-write | diagnostic, test-tag, check, divergence | E_INT_TO_PTR (M_DEREF_MISSING) | 24 | 2 | 1 / 1 | 21 | 14 | quick check | 41 failed → 31 / 3 | fully |
| 3.1.init-pointer | diagnostic, test-tag, check | E_UNINIT_PTR (M_UNINIT_PTR) | 3 | 1 | 0 / 1 | 5 | 14 | quick check | 2 failed → 0 / 0 | fully |
| 3.1.value-vs-address | diagnostic, test-tag, check | E_ARG_IS_ADDRESS, E_PTR_TO_INT, E_DEREF_NONPTR, E_PRINTF_TYPE (M_ADDR_EXTRA, M_STAR_AMP) | 1 | 1 | 1 / 1 | 4 | 14 | quick check | 1 failed → 0 / 17 | fully |
| 3.2.ptr-arith | diagnostic, test-tag, check, divergence | — (M_PTR_ARITH) | 22 | 2 | 2 / 1 | 18 | 5 | quick check | 2 failed → 1 / 0 | fully |
| 3.2.bounds | diagnostic, test-tag, check, divergence | E_OUT_OF_BOUNDS (M_BOUNDS) | 10 | 1 | 0 / 1 | 9 | 5 | quick check | 42 failed → 41 / 35 | fully |
| 3.3.alloc-size | diagnostic, test-tag, check, divergence | W_MALLOC_NO_SIZEOF (M_SIZEOF_MALLOC) | 21 | 2 | 2 / 1 | 16 | 3 | quick check | 13 failed → 12 / 0 | fully |
| 3.3.free-once | diagnostic, test-tag, check, divergence | E_DOUBLE_FREE, E_FREE_INVALID, W_LEAK (M_DOUBLE_FREE, M_LEAK) | 24 | 8 | 0 / 1 | 18 | 3 | quick check | 10 failed → 8 / 1 | fully |
| 3.3.no-use-after-free | diagnostic, test-tag | E_USE_AFTER_FREE (M_USE_AFTER_FREE) | 9 | 0 | 0 / 1 | 7 | 3 | quick check | 2 failed → 0 / 0 | fully |
| 3.4.ptr-levels | diagnostic, test-tag, divergence | E_PTR_LEVEL (M_PTR_LEVEL) | 9 | 0 | 1 / 0 | 7 | 0 | own objective | 2 failed → 2 / 6 | fully |
| 3.4.change-callers-pointer | diagnostic, test-tag, check, divergence | harness:E_PTR_LEVEL, harness:E_ARG_IS_ADDRESS (3.4) (M_DOUBLE_PTR) | 3 | 2 | 1 / 0 | 5 | 0 | own objective | 8 failed → 8 / 3 | fully |
| 3.5.null-guard | diagnostic, test-tag | E_NULL_DEREF (M_NULL_DEREF) | 5 | 0 | 1 / 1 | 4 | 1 | quick check | 5 failed → 2 / 2 | fully |
| 3.5.no-dangling | diagnostic, test-tag | E_DANGLING, W_RETURN_LOCAL_ADDR (M_DANGLING) | 3 | 0 | 0 / 1 | 5 | 1 | quick check | — / 0 | fully |
| 3.5.read-fault | test-tag | — | 7 | 0 | 1 / 1 | 6 | 1 | quick check | 2 failed → 0 / 0 | partially |
| 2.1.copy-semantics | diagnostic, test-tag, check, divergence | harness:E_ARG_IS_ADDRESS, harness:E_ARG_IS_ADDRESS (M_COPY) | 4 | 1 | 2 / 1 | 7 | 7 | quick check | 3 failed → 0 / 0 | fully |
| 2.1.return-new-value | test-tag | — | 10 | 0 | 0 / 1 | 8 | 7 | quick check | 3 failed → 0 / 0 | partially |
| 2.1.value-or-address | diagnostic, test-tag, check | harness:E_ARG_NOT_ADDRESS (M_STRATEGY) | 7 | 2 | 0 / 1 | 14 | 7 | quick check | — / 0 | fully |
| 2.2.pass-address | test-tag, check | — | 21 | 5 | 2 / 1 | 16 | 5 | quick check | 1 failed → 0 / 0 | fully |
| 2.2.write-through-param | test-tag, divergence | — | 16 | 0 | 0 / 1 | 14 | 5 | quick check | 1 failed → 0 / 2 | fully |
| 2.2.pointer-and-return | test-tag | — | 9 | 0 | 0 / 1 | 6 | 5 | quick check | 1 failed → 0 / 0 | partially |
| 2.3.const-readonly | diagnostic, test-tag | W_DISCARD_CONST (M_CONST_MISSING) | 9 | 0 | 1 / 0 | 7 | 0 | own objective | 1 failed → 1 / 0 | fully |
| 2.3.no-write-const | diagnostic, test-tag, check | E_CONST_ASSIGN (M_CONST_WRITE) | 7 | 6 | 1 / 0 | 5 | 0 | own objective | — / 0 | fully |
| 2.4.pass-size | diagnostic, test-tag, check | — (M_ARRAY_SIZE) | 5 | 2 | 0 / 1 | 6 | 1 | quick check | 45 failed → 0 / 0 | fully |
| 2.4.string-terminator | diagnostic, test-tag | E_NO_TERMINATOR, E_STR_LITERAL (M_STRING_TERM) | 5 | 0 | 1 / 1 | 4 | 1 | quick check | 4 failed → 0 / 0 | fully |
| 2.4.array-is-pointer | diagnostic, test-tag, divergence | — (M_ARRAY_PARAM) | 5 | 0 | 1 / 1 | 5 | 1 | quick check | 2 failed → 2 / 1 | fully |
| 2.5.struct-pointer | diagnostic, test-tag, divergence | harness:E_TYPE, harness:E_ARG_IS_ADDRESS (2.5) (M_STRUCT_COPY) | 8 | 0 | 2 / 1 | 4 | 1 | quick check | 1 failed → 0 / 0 | fully |
| 2.5.arrow-dot | diagnostic, test-tag, divergence | E_ARROW, E_DOT (M_ARROW_DOT) | 6 | 0 | 0 / 1 | 7 | 1 | quick check | 18 failed → 17 / 1 | fully |
| 2.6.pass-function | diagnostic, test-tag, check | E_FNPTR_CALLED (M_FNPTR) | 9 | 4 | 1 / 0 | 7 | 0 | own objective | 1 failed → 0 / 0 | fully |
| 2.6.call-callback | diagnostic, test-tag, divergence | — (M_CALLBACK) | 9 | 0 | 1 / 0 | 7 | 0 | own objective | 1 failed → 0 / 0 | fully |
