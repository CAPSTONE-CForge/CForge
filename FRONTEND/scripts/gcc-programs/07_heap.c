// category: malloc, calloc, realloc, free
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
int *range(int n) { int *a = malloc(n * sizeof(int)); for (int i = 0; i < n; i++) a[i] = i * i; return a; }
int main(void) {
    int *a = range(5);
    printf("%d %d\n", a[2], a[4]);
    a = realloc(a, 8 * sizeof(int));
    for (int i = 5; i < 8; i++) a[i] = -i;
    printf("%d %d\n", a[4], a[7]);
    free(a);
    int *z = calloc(4, sizeof(int));
    printf("%d %d\n", z[0], z[3]);
    free(z);
    char *s = malloc(6);
    strcpy(s, "heap!");
    printf("%s\n", s);
    free(s);
    int *m = malloc(3 * sizeof(int));
    memset(m, 0, 3 * sizeof(int));
    printf("%d\n", m[1]);
    free(m);
    return 0;
}
