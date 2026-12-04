// category: arrays and strings
#include <stdio.h>
#include <string.h>
#include <ctype.h>
int count(const char *s, char c) { int n = 0; for (; *s; s++) if (*s == c) n++; return n; }
int main(void) {
    int m[2][3] = {{1, 2, 3}, {4, 5, 6}};
    int t = 0;
    for (int i = 0; i < 2; i++) for (int j = 0; j < 3; j++) t += m[i][j] * (i + 1);
    printf("matrix %d\n", t);
    char a[20] = "hello";
    char b[20];
    strcpy(b, a);
    strcat(b, " world");
    printf("%s %lu %d %d\n", b, (unsigned long)strlen(b), strcmp(a, b) < 0, strcmp("abc", "abc"));
    char c[8];
    strncpy(c, "abcdefghij", 7); c[7] = '\0';
    printf("%s %d\n", c, count("banana", 'a'));
    char w[] = "MiXeD 42";
    for (int i = 0; w[i]; i++) w[i] = isalpha(w[i]) ? tolower(w[i]) : w[i];
    printf("%s %d %d\n", w, toupper('q'), isdigit('7') != 0);
    char s[] = "abc";
    printf("%d\n", (int)sizeof(s));
    return 0;
}
