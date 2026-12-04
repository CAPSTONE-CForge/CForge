// category: functions, prototypes, scope, static lifetime
#include <stdio.h>
int add(int a, int b);
static int counter(void) { static int n = 0; n++; return n; }
int g = 10;
int shadow(int g) { return g * 2; }
int main(void) {
    int x = 3;
    { int x = 7; printf("inner %d\n", x); }
    printf("outer %d add %d\n", x, add(x, 4));
    counter(); counter();
    printf("counter %d global %d shadow %d\n", counter(), g, shadow(5));
    return 0;
}
int add(int a, int b) { return a + b; }
