// category: parameter passing, double pointers, returning through pointers
#include <stdio.h>
#include <stdlib.h>
void byValue(int v) { v = 99; }
void byPointer(int *v) { *v = 99; }
int divmod(int a, int b, int *rem) { *rem = a % b; return a / b; }
void allocate(int **out, int n) { *out = malloc(n * sizeof(int)); for (int i = 0; i < n; i++) (*out)[i] = i + 1; }
void reset(int **p) { free(*p); *p = NULL; }
int sum(const int *a, int n) { int s = 0; for (int i = 0; i < n; i++) s += a[i]; return s; }
int main(void) {
    int a = 1, b = 1;
    byValue(a); byPointer(&b);
    int r; int q = divmod(17, 5, &r);
    printf("%d %d %d %d\n", a, b, q, r);
    int *arr = NULL;
    allocate(&arr, 4);
    printf("%d %d\n", arr[3], sum(arr, 4));
    reset(&arr);
    printf("%s\n", arr == NULL ? "reset" : "dangling");
    int x = 3; int *px = &x; int **ppx = &px;
    **ppx = 8;
    printf("%d\n", x);
    return 0;
}
