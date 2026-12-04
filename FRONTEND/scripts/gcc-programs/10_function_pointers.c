// category: function pointers and callbacks
#include <stdio.h>
int twice(int v) { return v * 2; }
int square(int v) { return v * v; }
int negate(int v) { return -v; }
void apply(int *a, int n, int (*f)(int)) { for (int i = 0; i < n; i++) a[i] = f(a[i]); }
int fold(const int *a, int n, int start, int (*op)(int, int)) { int acc = start; for (int i = 0; i < n; i++) acc = op(acc, a[i]); return acc; }
int add(int x, int y) { return x + y; }
int maxOf(int x, int y) { return x > y ? x : y; }
int main(void) {
    int a[4] = {1, -2, 3, 4};
    int (*op)(int) = twice;
    printf("%d ", op(5));
    op = square; printf("%d ", op(5));
    op = negate; printf("%d\n", op(5));
    apply(a, 4, square);
    printf("%d %d %d\n", a[1], fold(a, 4, 0, add), fold(a, 4, -100, maxOf));
    int (*f)(int) = &twice;
    printf("%d %d\n", f(21), (*f)(4));
    return 0;
}
