// category: documented scope: an array of function pointers is not part of the interpreter's C subset
// expect: interpreter refuses at compile time with a clear message; GCC compiles
#include <stdio.h>
int twice(int v) { return v * 2; }
int square(int v) { return v * v; }
int main(void) {
    int (*ops[2])(int) = {twice, square};
    printf("%d %d\n", ops[0](5), ops[1](5));
    return 0;
}
