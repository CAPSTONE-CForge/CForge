// category: recursion
#include <stdio.h>
long fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }
int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
int gcd(int a, int b) { return b == 0 ? a : gcd(b, a % b); }
void countdown(int n) { if (n == 0) { printf("go\n"); return; } printf("%d ", n); countdown(n - 1); }
int sumDigits(int n) { return n < 10 ? n : n % 10 + sumDigits(n / 10); }
int main(void) {
    printf("%ld %d %d %d\n", fact(12), fib(15), gcd(84, 36), sumDigits(98765));
    countdown(5);
    return 0;
}
