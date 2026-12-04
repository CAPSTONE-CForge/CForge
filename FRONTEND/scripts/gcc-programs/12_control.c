// category: control flow (switch, loops, break/continue, ternary)
#include <stdio.h>
const char *grade(int s) { switch (s / 10) { case 10: case 9: return "A"; case 8: return "B"; case 7: return "C"; default: return "F"; } }
int main(void) {
    for (int i = 0; i < 10; i++) { if (i % 2) continue; if (i > 6) break; printf("%d", i); }
    printf("\n");
    int n = 0; do { n += 3; } while (n < 10);
    int w = 100; while (w > 1) w /= 3;
    printf("%d %d %s %s %s\n", n, w, grade(95), grade(81), grade(12));
    return 0;
}
