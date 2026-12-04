// category: documented limit: execution step budget (200000 steps guard against infinite loops)
// expect: interpreter stops with E_STEP_LIMIT; GCC finishes (about 22000 recursive calls)
#include <stdio.h>
int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
int main(void) { printf("%d\n", fib(20)); return 0; }
