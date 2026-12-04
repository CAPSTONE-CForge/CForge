// category: scanf input
// stdin: 3\n4 5 6\n2.5\nword\n
#include <stdio.h>
int main(void) {
    int n; scanf("%d", &n);
    int s = 0;
    for (int i = 0; i < n; i++) { int v; scanf("%d", &v); s += v; }
    double d; scanf("%lf", &d);
    char w[16]; scanf("%15s", w);
    printf("%d %.2f %s\n", s, d * 2, w);
    int extra;
    printf("%d\n", scanf("%d", &extra));
    return 0;
}
