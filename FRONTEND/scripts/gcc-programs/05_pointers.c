// category: pointers, address-of, dereference, pointer arithmetic
#include <stdio.h>
void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
int main(void) {
    int x = 5, y = 9;
    int *p = &x;
    *p = *p + 1;
    swap(&x, &y);
    printf("%d %d\n", x, y);
    int arr[5] = {10, 20, 30, 40, 50};
    int *q = arr;
    q += 2;
    printf("%d %d %d %d\n", *q, *(q + 1), q[-1], (int)(q - arr));
    int *end = arr + 5;
    int s = 0;
    for (int *it = arr; it < end; it++) s += *it;
    printf("sum %d\n", s);
    int *n = NULL;
    printf("%s\n", n == NULL ? "null" : "set");
    return 0;
}
