// category: integer and floating arithmetic, conversions
#include <stdio.h>
int main(void) {
    printf("%d %d %d %d\n", 7 / 2, -7 / 2, 7 % 3, -7 % 3);
    printf("%d %d\n", 7 / -2, 7 % -3);
    double d = 7 / 2;
    double e = 7 / 2.0;
    printf("%f %f %.3f\n", d, e, 1.0 / 3);
    int i = (int)3.99, j = (int)-3.99;
    printf("%d %d\n", i, j);
    char c = 'A' + 2;
    printf("%c %d\n", c, c);
    unsigned int u = 3000000000u;
    printf("%u\n", u);
    printf("%d\n", (5 > 3) + (2 == 2) + !0);
    int k = 0; int r = (k != 0) && (10 / k > 1);
    printf("short-circuit %d\n", r);
    return 0;
}
