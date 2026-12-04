// category: printf conversions the interpreter accepts
#include <stdio.h>
int main(void) {
    printf("[%5d][%-5d][%05d][%+d][% d]\n", 42, 42, 42, 42, 42);
    printf("[%05d][%+d][%5d]\n", -42, -42, -42);
    printf("[%8.3f][%-8.2f][%.0f][%.1f]\n", 3.14159, 2.5, 2.5, 0.25);
    printf("[%.2f][%.2f][%.0f][%.0f]\n", 0.125, 0.375, 0.5, 1.5);
    printf("[%e][%.2e][%e]\n", 12345.678, 0.000123, -5.0);
    printf("[%g][%g][%g][%g]\n", 100000.0, 1000000.0, 0.0001, 0.00001);
    printf("[%g][%g][%.3g]\n", 3.5, 1234567.0, 3.14159);
    printf("[%u][%x][%X]\n", (unsigned)-1, 255, 255);
    printf("[%s][%.3s][%8s][%-8s]\n", "hello", "hello", "hi", "hi");
    printf("[%c%c][%%]\n", 'o', 'k');
    return 0;
}
