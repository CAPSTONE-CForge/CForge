import { build, must, not, type Spec } from '../dsl'

const P11: Spec[] = [
  { d: 'e', k: 'trace', t: 'Promise, Body, Call', s: 'A shop app announces a helper with a prototype, then uses it in main before its body appears.', task: 'Predict the exact output of this program.', ref: `
#include <stdio.h>

int twice(int x);

int main(void) {
    printf("%d\\n", twice(4));
    printf("%d\\n", twice(10) + 1);
    return 0;
}

int twice(int x) {
    return x * 2;
}` },
  { d: 'e', t: 'Missing Prototype: square', s: 'A geometry tool calls square() from main, but square is defined at the bottom of the file.', task: 'Add the one-line prototype so the program compiles. Do not move the function.', mode: 'program', starter: `#include <stdio.h>

// Add the prototype for square here

int main(void) {
    printf("%d\\n", square(7));
    return 0;
}

int square(int n) {
    return n * n;
}`, ref: `
#include <stdio.h>
int square(int n);
int main(void) {
    printf("%d\\n", square(7));
    return 0;
}
int square(int n) {
    return n * n;
}`, checks: [must('^\\s*int\\s+square\\s*\\([^)]*\\)\\s*;', 'A prototype for square must appear above main.', 'M_NO_PROTOTYPE')] },
  { d: 'e', t: 'Prototype for a void Greeting', s: 'A kiosk prints a greeting using a function that returns nothing.', task: 'Write the prototype for greet so main can call it.', mode: 'program', starter: `#include <stdio.h>

// prototype for greet goes here

int main(void) {
    greet('A');
    greet('B');
    return 0;
}

void greet(char section) {
    printf("Welcome to section %c\\n", section);
}`, ref: `
#include <stdio.h>
void greet(char section);
int main(void) {
    greet('A');
    greet('B');
    return 0;
}
void greet(char section) {
    printf("Welcome to section %c\\n", section);
}`, checks: [must('^\\s*void\\s+greet\\s*\\(\\s*char[^)]*\\)\\s*;', 'Write a prototype: void greet(char ...);', 'M_NO_PROTOTYPE')] },
  { d: 'e', k: 'trace', t: 'Which Line Runs First?', s: 'A report prints a header from main and a line from a helper.', task: 'Predict the exact output.', ref: `
#include <stdio.h>

void line(int n);

int main(void) {
    printf("start\\n");
    line(2);
    printf("end\\n");
    return 0;
}

void line(int n) {
    printf("line %d\\n", n);
}` },
  { d: 'e', t: 'Prototype with Two Doubles', s: 'A grading tool averages two exam scores with a helper defined after main.', task: 'Add the prototype for average.', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    printf("%.1f\\n", average(80.0, 91.0));
    return 0;
}

double average(double a, double b) {
    return (a + b) / 2;
}`, ref: `
#include <stdio.h>
double average(double a, double b);
int main(void) {
    printf("%.1f\\n", average(80.0, 91.0));
    return 0;
}
double average(double a, double b) {
    return (a + b) / 2;
}`, checks: [must('^\\s*double\\s+average\\s*\\(\\s*double[^)]*,\\s*double[^)]*\\)\\s*;', 'Prototype must be: double average(double, double);', 'M_NO_PROTOTYPE')] },
  { d: 'm', k: 'fix', t: 'Broken Prototype', s: 'A teammate wrote prototypes for a parking fee calculator, but the file does not compile.', task: 'Fix the prototype line so the program compiles and prints the fees.', mode: 'program', starter: `#include <stdio.h>

int fee(int hours)

int main(void) {
    printf("%d\\n", fee(1));
    printf("%d\\n", fee(4));
    return 0;
}

int fee(int hours) {
    if (hours <= 2) return 40;
    return 40 + (hours - 2) * 20;
}`, ref: `
#include <stdio.h>
int fee(int hours);
int main(void) {
    printf("%d\\n", fee(1));
    printf("%d\\n", fee(4));
    return 0;
}
int fee(int hours) {
    if (hours <= 2) return 40;
    return 40 + (hours - 2) * 20;
}` },
  { d: 'm', t: 'Two Prototypes: max2 and min2', s: 'A thermostat compares readings with two helpers placed after main.', task: 'Write both prototypes.', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    printf("%d %d\\n", max2(18, 24), min2(18, 24));
    printf("%d %d\\n", max2(-3, -9), min2(-3, -9));
    return 0;
}

int max2(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}

int min2(int a, int b) {
    if (a < b) {
        return a;
    }
    return b;
}`, ref: `
#include <stdio.h>
int max2(int a, int b);
int min2(int a, int b);
int main(void) {
    printf("%d %d\\n", max2(18, 24), min2(18, 24));
    printf("%d %d\\n", max2(-3, -9), min2(-3, -9));
    return 0;
}
int max2(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}
int min2(int a, int b) {
    if (a < b) {
        return a;
    }
    return b;
}`, checks: [must('^\\s*int\\s+max2\\s*\\([^)]*\\)\\s*;', 'Missing prototype for max2.', 'M_NO_PROTOTYPE'), must('^\\s*int\\s+min2\\s*\\([^)]*\\)\\s*;', 'Missing prototype for min2.', 'M_NO_PROTOTYPE')] },
  { d: 'm', k: 'fix', t: 'Call Does Not Match the Prototype', s: 'A rectangle tool’s call passes the wrong number of arguments.', task: 'Fix the call in main (not the function) so it matches the prototype and prints the area of a 6 by 3 rectangle.', mode: 'program', starter: `#include <stdio.h>

int area(int w, int h);

int main(void) {
    printf("%d\\n", area(6));
    return 0;
}

int area(int w, int h) {
    return w * h;
}`, ref: `
#include <stdio.h>
int area(int w, int h);
int main(void) {
    printf("%d\\n", area(6, 3));
    return 0;
}
int area(int w, int h) {
    return w * h;
}`, checks: [must('area\\s*\\(\\s*6\\s*,\\s*3\\s*\\)', 'Call area with both width and height.', 'M_ARG_COUNT')] },
  { d: 'm', t: 'Declare, Then Define isEven', s: 'A raffle tool marks even ticket numbers. main is given; write the prototype above it and the definition below it.', task: 'Write int isEven(int n) — returns 1 for even, 0 for odd — with a prototype above main and the definition after main.', mode: 'program', starter: `#include <stdio.h>

// 1) prototype here

int main(void) {
    printf("%d %d %d\\n", isEven(10), isEven(7), isEven(0));
    return 0;
}

// 2) definition here
`, ref: `
#include <stdio.h>
int isEven(int n);
int main(void) {
    printf("%d %d %d\\n", isEven(10), isEven(7), isEven(0));
    return 0;
}
int isEven(int n) {
    return n % 2 == 0;
}`, checks: [must('^\\s*int\\s+isEven\\s*\\([^)]*\\)\\s*;', 'Add the prototype above main.', 'M_NO_PROTOTYPE')] },
  { d: 'm', k: 'fix', t: 'Missing Return Type', s: 'A volume calculator’s definition lost its return type.', task: 'Fix the definition (and prototype if needed) so it compiles and prints 27 and 64.', mode: 'program', starter: `#include <stdio.h>

int cube(int x);

int main(void) {
    printf("%d\\n", cube(3));
    printf("%d\\n", cube(4));
    return 0;
}

cube(int x) {
    return x * x * x;
}`, ref: `
#include <stdio.h>
int cube(int x);
int main(void) {
    printf("%d\\n", cube(3));
    printf("%d\\n", cube(4));
    return 0;
}
int cube(int x) {
    return x * x * x;
}` },
  { d: 'h', t: 'Temperature Converter Module', s: 'main is given. It uses a converter and a printer that do not exist yet.', task: 'Write prototypes above main and definitions below it: double toFahrenheit(double c) returns c * 9 / 5 + 32; void printTemp(double c) prints "<c>C = <f>F" with one decimal place each (use toFahrenheit).', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    printTemp(0.0);
    printTemp(37.5);
    printf("%.1f\\n", toFahrenheit(-40.0));
    return 0;
}
`, ref: `
#include <stdio.h>
double toFahrenheit(double c);
void printTemp(double c);
int main(void) {
    printTemp(0.0);
    printTemp(37.5);
    printf("%.1f\\n", toFahrenheit(-40.0));
    return 0;
}
double toFahrenheit(double c) {
    return c * 9 / 5 + 32;
}
void printTemp(double c) {
    printf("%.1fC = %.1fF\\n", c, toFahrenheit(c));
}`, checks: [must('^\\s*double\\s+toFahrenheit\\s*\\([^)]*\\)\\s*;', 'Prototype for toFahrenheit is missing.', 'M_NO_PROTOTYPE'), must('^\\s*void\\s+printTemp\\s*\\([^)]*\\)\\s*;', 'Prototype for printTemp is missing.', 'M_NO_PROTOTYPE')] },
  { d: 'h', t: 'Library Fine Calculator', s: 'A library system calculates late fines. main is fixed.', task: 'Declare and define int fine(int daysLate, int isMember): 0 if not late; otherwise 5 per day, halved (integer division) for members.', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    printf("%d %d %d %d\\n", fine(0, 0), fine(3, 0), fine(3, 1), fine(7, 1));
    return 0;
}
`, ref: `
#include <stdio.h>
int fine(int daysLate, int isMember);
int main(void) {
    printf("%d %d %d %d\\n", fine(0, 0), fine(3, 0), fine(3, 1), fine(7, 1));
    return 0;
}
int fine(int daysLate, int isMember) {
    if (daysLate <= 0) return 0;
    if (isMember) return daysLate * 5 / 2;
    return daysLate * 5;
}`, checks: [must('^\\s*int\\s+fine\\s*\\([^)]*\\)\\s*;', 'A prototype for fine must appear before main.', 'M_NO_PROTOTYPE')] },
  { d: 'h', t: 'Three Helpers, One Order Total', s: 'A café till uses three helpers. main is fixed and comes first.', task: 'Declare and define: int subtotal(int price, int qty); int discount(int amount) (10% off, integer division, only when amount >= 500, else 0); int total(int price, int qty) using the other two.', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    printf("%d\\n", total(120, 2));
    printf("%d\\n", total(150, 4));
    printf("%d\\n", discount(1000));
    return 0;
}
`, ref: `
#include <stdio.h>
int subtotal(int price, int qty);
int discount(int amount);
int total(int price, int qty);
int main(void) {
    printf("%d\\n", total(120, 2));
    printf("%d\\n", total(150, 4));
    printf("%d\\n", discount(1000));
    return 0;
}
int subtotal(int price, int qty) {
    return price * qty;
}
int discount(int amount) {
    if (amount >= 500) return amount / 10;
    return 0;
}
int total(int price, int qty) {
    int s = subtotal(price, qty);
    return s - discount(s);
}`, checks: [must('^\\s*int\\s+total\\s*\\([^)]*\\)\\s*;', 'Prototype for total is missing.', 'M_NO_PROTOTYPE'), must('^\\s*int\\s+discount\\s*\\([^)]*\\)\\s*;', 'Prototype for discount is missing.', 'M_NO_PROTOTYPE'), must('^\\s*int\\s+subtotal\\s*\\([^)]*\\)\\s*;', 'Prototype for subtotal is missing.', 'M_NO_PROTOTYPE')] },
  { d: 'h', t: 'Grade Banner', s: 'An LMS prints a banner and a letter grade. main is fixed.', task: 'Declare and define char letter(int score) (A ≥ 90, B ≥ 80, C ≥ 70, else F) and void banner(const char *name, int score) printing "<name>: <letter>".', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    banner("Ana", 95);
    banner("Ben", 71);
    banner("Cy", 42);
    return 0;
}
`, ref: `
#include <stdio.h>
char letter(int score);
void banner(const char *name, int score);
int main(void) {
    banner("Ana", 95);
    banner("Ben", 71);
    banner("Cy", 42);
    return 0;
}
char letter(int score) {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    return 'F';
}
void banner(const char *name, int score) {
    printf("%s: %c\\n", name, letter(score));
}` },
  { d: 'h', t: 'Speed Check', s: 'A traffic camera module flags speeding. main is fixed.', task: 'Declare and define int overLimit(int speed, int limit) returning how many km/h over the limit (0 if not over), and void report(int speed, int limit) printing "OK" or "OVER by N".', mode: 'program', starter: `#include <stdio.h>

int main(void) {
    report(55, 60);
    report(82, 60);
    printf("%d\\n", overLimit(100, 80));
    return 0;
}
`, ref: `
#include <stdio.h>
int overLimit(int speed, int limit);
void report(int speed, int limit);
int main(void) {
    report(55, 60);
    report(82, 60);
    printf("%d\\n", overLimit(100, 80));
    return 0;
}
int overLimit(int speed, int limit) {
    if (speed > limit) return speed - limit;
    return 0;
}
void report(int speed, int limit) {
    int o = overLimit(speed, limit);
    if (o == 0) printf("OK\\n");
    else printf("OVER by %d\\n", o);
}` },
]

const P12: Spec[] = [
  { d: 'e', k: 'trace', t: 'Inside the Function Body', s: 'A pricing helper computes a value from two parameters.', task: 'Predict the output.', ref: `
#include <stdio.h>

int price(int base, int extra) {
    int p = base + extra * 2;
    return p;
}

int main(void) {
    printf("%d\\n", price(10, 3));
    printf("%d\\n", price(0, 5));
    return 0;
}` },
  { d: 'e', t: 'Rectangle Area', s: 'A tiling app needs the area of a room.', task: 'Complete area so it returns width times height.', ref: `
int area(int width, int height) {
    return width * height;
}`, tests: ['printf("%d\\n", area(4, 5));', 'printf("%d\\n", area(7, 1));', 'printf("%d\\n", area(0, 9));'] },
  { d: 'e', t: 'Celsius to Fahrenheit', s: 'A weather widget shows Fahrenheit.', task: 'Return c * 9 / 5 + 32 as a double.', ref: `
double toF(double c) {
    return c * 9 / 5 + 32;
}`, tests: ['printf("%.1f\\n", toF(100.0));', 'printf("%.1f\\n", toF(0.0));', 'printf("%.1f\\n", toF(-10.0));'] },
  { d: 'e', t: 'Adult Check', s: 'A ticket booth needs to know if a visitor is 18 or older.', task: 'Return 1 if age >= 18, otherwise 0.', ref: `
int isAdult(int age) {
    if (age >= 18) return 1;
    return 0;
}`, tests: ['printf("%d\\n", isAdult(18));', 'printf("%d\\n", isAdult(12));', 'printf("%d\\n", isAdult(40));'] },
  { d: 'e', k: 'trace', t: 'A Loop Inside a Function', s: 'A counter helper sums the numbers from 1 to n.', task: 'Predict the output.', ref: `
#include <stdio.h>

int sumTo(int n) {
    int s = 0;
    for (int i = 1; i <= n; i++) {
        s += i;
    }
    return s;
}

int main(void) {
    printf("%d\\n", sumTo(4));
    printf("%d\\n", sumTo(1));
    return 0;
}` },
  { d: 'm', t: 'Discounted Price', s: 'An online store applies a percentage discount.', task: 'Return price minus percent% of price (as a double).', ref: `
double discounted(double price, int percent) {
    return price - price * percent / 100.0;
}`, tests: ['printf("%.2f\\n", discounted(200.0, 25));', 'printf("%.2f\\n", discounted(99.5, 0));', 'printf("%.2f\\n", discounted(80.0, 10));'] },
  { d: 'm', t: 'Largest of Three', s: 'A quiz-free leaderboard picks the best of three scores.', task: 'Return the largest of a, b and c.', ref: `
int max3(int a, int b, int c) {
    int m = a;
    if (b > m) m = b;
    if (c > m) m = c;
    return m;
}`, tests: ['printf("%d\\n", max3(3, 9, 4));', 'printf("%d\\n", max3(-1, -5, -2));', 'printf("%d\\n", max3(7, 7, 2));', 'printf("%d\\n", max3(1, 2, 30));'] },
  { d: 'm', t: 'Count Digits', s: 'A form validator checks how many digits a PIN has.', task: 'Return how many digits n has (n ≥ 0; 0 has 1 digit).', ref: `
int countDigits(int n) {
    int c = 1;
    while (n >= 10) {
        n = n / 10;
        c++;
    }
    return c;
}`, tests: ['printf("%d\\n", countDigits(4096));', 'printf("%d\\n", countDigits(0));', 'printf("%d\\n", countDigits(99));', 'printf("%d\\n", countDigits(100000));'] },
  { d: 'm', k: 'fix', t: 'The Average Loses Decimals', s: 'A gradebook average of 3 scores is off for 80, 85, 86.', task: 'Fix the body so it returns the exact average as a double.', starter: `double avg3(int a, int b, int c) {
    return (a + b + c) / 3;
}`, ref: `
double avg3(int a, int b, int c) {
    return (a + b + c) / 3.0;
}`, tests: ['printf("%.2f\\n", avg3(80, 85, 86));', 'printf("%.2f\\n", avg3(90, 90, 90));', 'printf("%.2f\\n", avg3(1, 2, 2));'], checks: [] },
  { d: 'm', k: 'fix', t: 'Wrong Operator in BMI', s: 'A health app’s BMI is far too large.', task: 'BMI = weight / (height * height). Fix the body.', starter: `double bmi(double weightKg, double heightM) {
    return weightKg / heightM * heightM;
}`, ref: `
double bmi(double weightKg, double heightM) {
    return weightKg / (heightM * heightM);
}`, tests: ['printf("%.1f\\n", bmi(70.0, 1.75));', 'printf("%.1f\\n", bmi(50.0, 1.6));', 'printf("%.1f\\n", bmi(90.0, 1.8));'] },
  { d: 'h', t: 'Letter Grade', s: 'A registrar converts scores to letters.', task: "Write char grade(int score): 'A' for 90+, 'B' for 80–89, 'C' for 70–79, 'D' for 60–69, 'F' below 60.", ref: `
char grade(int score) {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    return 'F';
}`, tests: ['printf("%c\\n", grade(95));', 'printf("%c%c%c\\n", grade(89), grade(70), grade(60));', 'printf("%c\\n", grade(59));', 'printf("%c\\n", grade(100));'] },
  { d: 'h', t: 'Integer Power', s: 'A calculator app has no pow for integers.', task: 'Write int power(int base, int exp) for exp ≥ 0 using a loop.', ref: `
int power(int base, int exp) {
    int r = 1;
    for (int i = 0; i < exp; i++) r *= base;
    return r;
}`, tests: ['printf("%d\\n", power(2, 10));', 'printf("%d\\n", power(5, 0));', 'printf("%d\\n", power(-3, 3));', 'printf("%d\\n", power(7, 2));'] },
  { d: 'h', t: 'Greatest Common Divisor', s: 'A fraction simplifier needs the GCD.', task: 'Write int gcd(int a, int b) for positive a, b (loop, Euclid’s method).', ref: `
int gcd(int a, int b) {
    while (b != 0) {
        int t = a % b;
        a = b;
        b = t;
    }
    return a;
}`, tests: ['printf("%d\\n", gcd(12, 18));', 'printf("%d\\n", gcd(17, 5));', 'printf("%d\\n", gcd(100, 75));', 'printf("%d\\n", gcd(8, 8));'] },
  { d: 'h', t: 'Leap Year Rule', s: 'A calendar app must know leap years.', task: 'Write int isLeap(int y): divisible by 4, except centuries, unless divisible by 400.', ref: `
int isLeap(int y) {
    if (y % 400 == 0) return 1;
    if (y % 100 == 0) return 0;
    return y % 4 == 0;
}`, tests: ['printf("%d\\n", isLeap(2024));', 'printf("%d %d\\n", isLeap(1900), isLeap(2000));', 'printf("%d\\n", isLeap(2023));', 'printf("%d\\n", isLeap(2400));'] },
  { d: 'h', t: 'Shipping Cost Tiers', s: 'A courier charges by weight in kg.', task: 'Write int shipping(int kg): up to 1 kg → 50; up to 5 kg → 50 + 20 per kg above 1; above 5 kg → 130 + 15 per kg above 5.', ref: `
int shipping(int kg) {
    if (kg <= 1) return 50;
    if (kg <= 5) return 50 + (kg - 1) * 20;
    return 130 + (kg - 5) * 15;
}`, tests: ['printf("%d\\n", shipping(1));', 'printf("%d\\n", shipping(3));', 'printf("%d\\n", shipping(5));', 'printf("%d\\n", shipping(10));'] },
]

const P13: Spec[] = [
  { d: 'e', k: 'trace', t: 'Jump In, Come Back', s: 'Logging calls show the order in which functions run.', task: 'Predict the output.', ref: `
#include <stdio.h>

void b(void) {
    printf("b\\n");
}

void a(void) {
    printf("a1\\n");
    b();
    printf("a2\\n");
}

int main(void) {
    printf("m1\\n");
    a();
    printf("m2\\n");
    return 0;
}` },
  { d: 'e', k: 'trace', t: 'Nested Calls in One Line', s: 'A calculator nests calls inside a printf.', task: 'Predict the output.', ref: `
#include <stdio.h>

int add(int x, int y) {
    return x + y;
}

int twice(int x) {
    return add(x, x);
}

int main(void) {
    printf("%d\\n", add(twice(3), 1));
    printf("%d\\n", twice(add(2, 2)));
    return 0;
}` },
  { d: 'e', t: 'Perimeter Using a Helper', s: 'A fence planner must reuse the given add helper.', task: 'Complete perimeter by calling add (do not use + directly in perimeter).', ref: `
// @given
int add(int x, int y) {
    return x + y;
}

int perimeter(int w, int h) {
    return add(add(w, h), add(w, h));
}`, tests: ['printf("%d\\n", perimeter(3, 4));', 'printf("%d\\n", perimeter(10, 1));'], checks: [must('perimeter[\\s\\S]*add\\s*\\(', 'perimeter must call the add helper.', 'M_REUSE_HELPER')] },
  { d: 'e', t: 'Print a Row of Stars', s: 'A rating widget prints stars with a given helper.', task: 'Complete printRating so it calls star() n times, then prints a newline.', ref: `
// @given
void star(void) {
    printf("*");
}

void printRating(int n) {
    for (int i = 0; i < n; i++) star();
    printf("\\n");
}`, tests: ['printRating(3);', 'printRating(5);\nprintRating(0);'], checks: [must('printRating[\\s\\S]*star\\s*\\(\\s*\\)', 'printRating must call star().', 'M_REUSE_HELPER')] },
  { d: 'e', k: 'trace', t: 'A Call Inside an if', s: 'A door controller calls a check only sometimes.', task: 'Predict the output.', ref: `
#include <stdio.h>

int check(int code) {
    printf("checking %d\\n", code);
    return code == 42;
}

int main(void) {
    int locked = 1;
    if (locked) {
        if (check(7)) printf("open\\n");
        else printf("denied\\n");
    }
    if (check(42)) printf("open\\n");
    return 0;
}` },
  { d: 'm', t: 'Total from Three Values', s: 'A cart sums three item prices with a given two-number helper.', task: 'Write total3 using only calls to add.', ref: `
// @given
int add(int x, int y) {
    return x + y;
}

int total3(int a, int b, int c) {
    return add(add(a, b), c);
}`, tests: ['printf("%d\\n", total3(1, 2, 3));', 'printf("%d\\n", total3(100, -40, 5));', 'printf("%d\\n", total3(0, 0, 9));'], checks: [must('total3[\\s\\S]*add\\s*\\(', 'total3 must call add.', 'M_REUSE_HELPER')] },
  { d: 'm', t: 'Clamp a Score', s: 'A game keeps scores between 0 and 100 using helpers.', task: 'Write clampScore using the given max2 and min2 so the result is between 0 and 100.', ref: `
// @given
int max2(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}

// @given
int min2(int a, int b) {
    if (a < b) {
        return a;
    }
    return b;
}

int clampScore(int s) {
    return min2(max2(s, 0), 100);
}`, tests: ['printf("%d\\n", clampScore(50));', 'printf("%d\\n", clampScore(-20));', 'printf("%d\\n", clampScore(130));'] },
  { d: 'm', k: 'fix', t: 'Steps in the Wrong Order', s: 'A recipe printer should show steps 1, 2, 3 in order.', task: 'Fix the order of calls in main so the output is correct. Do not change the functions.', mode: 'program', starter: `#include <stdio.h>

void boil(void) {
    printf("1 boil water\\n");
}

void add(void) {
    printf("2 add noodles\\n");
}

void serve(void) {
    printf("3 serve\\n");
}

int main(void) {
    serve();
    boil();
    add();
    return 0;
}`, ref: `
#include <stdio.h>
void boil(void) {
    printf("1 boil water\\n");
}
void add(void) {
    printf("2 add noodles\\n");
}
void serve(void) {
    printf("3 serve\\n");
}
int main(void) {
    boil();
    add();
    serve();
    return 0;
}` },
  { d: 'm', t: 'Apply a Step Twice', s: 'A savings planner applies the same monthly step twice.', task: 'Write applyTwice(x) that returns step(step(x)) using the given step.', ref: `
// @given
int step(int x) {
    return x * 2 + 1;
}

int applyTwice(int x) {
    return step(step(x));
}`, tests: ['printf("%d\\n", applyTwice(1));', 'printf("%d\\n", applyTwice(0));', 'printf("%d\\n", applyTwice(10));'] },
  { d: 'm', k: 'fix', t: 'The Helper Never Runs', s: 'A login counter never increases.', task: 'The function is never called. Fix main so it calls countLogin twice and prints 2.', mode: 'program', starter: `#include <stdio.h>

int logins = 0;

void countLogin(void) {
    logins++;
}

int main(void) {
    countLogin;
    countLogin;
    printf("%d\\n", logins);
    return 0;
}`, ref: `
#include <stdio.h>
int logins = 0;
void countLogin(void) {
    logins++;
}
int main(void) {
    countLogin();
    countLogin();
    printf("%d\\n", logins);
    return 0;
}` },
  { d: 'h', t: 'Final Bill Pipeline', s: 'A restaurant bill passes through three steps.', task: 'Write int subtotal(int price, int qty), int withService(int amount) (+10%, integer division) and int finalBill(int price, int qty) that calls the first two in order.', ref: `
int subtotal(int price, int qty) {
    return price * qty;
}

int withService(int amount) {
    return amount + amount / 10;
}

int finalBill(int price, int qty) {
    return withService(subtotal(price, qty));
}`, tests: ['printf("%d\\n", finalBill(100, 3));', 'printf("%d\\n", finalBill(55, 2));', 'printf("%d %d\\n", subtotal(9, 9), withService(1000));'] },
  { d: 'h', t: 'Count Primes with a Helper', s: 'A math club counts primes below a limit.', task: 'Write int isPrime(int n) and int countPrimes(int limit) that counts primes from 2 to limit (inclusive) by calling isPrime.', ref: `
int isPrime(int n) {
    if (n < 2) return 0;
    for (int d = 2; d * d <= n; d++) {
        if (n % d == 0) return 0;
    }
    return 1;
}

int countPrimes(int limit) {
    int c = 0;
    for (int i = 2; i <= limit; i++) {
        if (isPrime(i)) c++;
    }
    return c;
}`, tests: ['printf("%d\\n", countPrimes(10));', 'printf("%d\\n", countPrimes(1));', 'printf("%d %d\\n", isPrime(97), isPrime(91));', 'printf("%d\\n", countPrimes(50));'], checks: [must('countPrimes[\\s\\S]*isPrime\\s*\\(', 'countPrimes must call isPrime.', 'M_REUSE_HELPER')] },
  { d: 'h', t: 'Command Dispatcher', s: 'A robot reads a command code and calls the right action.', task: "Write int forward(int pos, int n), int back(int pos, int n) and int run(int pos, char cmd, int n) that calls forward for 'F', back for 'B', and returns pos unchanged for anything else.", ref: `
int forward(int pos, int n) {
    return pos + n;
}

int back(int pos, int n) {
    return pos - n;
}

int run(int pos, char cmd, int n) {
    if (cmd == 'F') return forward(pos, n);
    if (cmd == 'B') return back(pos, n);
    return pos;
}`, tests: ["printf(\"%d\\n\", run(0, 'F', 5));", "printf(\"%d\\n\", run(10, 'B', 3));", "printf(\"%d\\n\", run(4, 'X', 9));", "printf(\"%d\\n\", run(run(0, 'F', 8), 'B', 2));"] },
  { d: 'h', t: 'Loyalty Points', s: 'A coffee chain awards points through helper calls.', task: 'Write int basePoints(int pesos) (1 point per 20 pesos), int bonus(int points) (double points if points >= 10, else no bonus — returns the bonus only) and int totalPoints(int pesos).', ref: `
int basePoints(int pesos) {
    return pesos / 20;
}

int bonus(int points) {
    if (points >= 10) return points;
    return 0;
}

int totalPoints(int pesos) {
    int p = basePoints(pesos);
    return p + bonus(p);
}`, tests: ['printf("%d\\n", totalPoints(100));', 'printf("%d\\n", totalPoints(250));', 'printf("%d %d\\n", basePoints(39), bonus(3));'] },
  { d: 'h', t: 'Water Bill Tiers', s: 'A utility charges by tiers using helper functions.', task: 'Write int tier1(int m3) (first 10 m³ at 20 each), int tier2(int m3) (anything above 10 at 35 each) and int bill(int m3) = tier1 + tier2.', ref: `
int tier1(int m3) {
    if (m3 > 10) return 10 * 20;
    return m3 * 20;
}

int tier2(int m3) {
    if (m3 > 10) return (m3 - 10) * 35;
    return 0;
}

int bill(int m3) {
    return tier1(m3) + tier2(m3);
}`, tests: ['printf("%d\\n", bill(8));', 'printf("%d\\n", bill(10));', 'printf("%d\\n", bill(15));', 'printf("%d\\n", bill(0));'] },
]

const P14: Spec[] = [
  { d: 'e', k: 'trace', t: 'Return or Print?', s: 'Two helpers look similar but behave differently.', task: 'Predict the output.', ref: `
#include <stdio.h>

int giveBack(int x) {
    return x + 1;
}

void show(int x) {
    printf("show %d\\n", x + 1);
}

int main(void) {
    int r = giveBack(5);
    show(5);
    printf("r = %d\\n", r * 10);
    return 0;
}` },
  { d: 'e', t: 'Make It Return, Not Print', s: 'A price helper prints the doubled price, but the cart needs to add it to other values.', task: 'Change doubleIt so it returns the value instead of printing it.', starter: `void doubleIt(int x) {
    printf("%d\\n", x * 2);
}`, ref: `
int doubleIt(int x) {
    return x * 2;
}`, tests: ['printf("%d\\n", doubleIt(4) + 1);', 'printf("%d\\n", doubleIt(10) * 3);'], checks: [not('doubleIt[\\s\\S]*printf', 'doubleIt should return the value, not print it.', 'M_PRINT_NOT_RETURN')] },
  { d: 'e', t: 'Store the Returned Value', s: 'A thermostat reads a sensor, but the reading is lost.', task: 'In main, store the value returned by readSensor in a variable named reading so the printf works.', mode: 'program', starter: `#include <stdio.h>

int readSensor(void) {
    return 27;
}

int main(void) {
    readSensor();
    printf("reading=%d\\n", reading);
    return 0;
}`, ref: `
#include <stdio.h>
int readSensor(void) {
    return 27;
}
int main(void) {
    int reading = readSensor();
    printf("reading=%d\\n", reading);
    return 0;
}`, checks: [must('reading\\s*=\\s*readSensor\\s*\\(', 'Store the returned value: int reading = readSensor();', 'M_RET_IGNORED')] },
  { d: 'e', k: 'trace', t: 'A void Function Returns Nothing', s: 'A greeter prints and then returns nothing.', task: 'Predict the output.', ref: `
#include <stdio.h>

void hello(int times) {
    for (int i = 0; i < times; i++) printf("hi ");
    printf("\\n");
    return;
}

int main(void) {
    hello(2);
    hello(1);
    printf("done\\n");
    return 0;
}` },
  { d: 'e', t: 'A void Score Display', s: 'A scoreboard only needs to show text.', task: 'Write showScore so it prints "Score: <s>" and a newline. It returns nothing.', ref: `
void showScore(int s) {
    printf("Score: %d\\n", s);
}`, tests: ['showScore(10);', 'showScore(0);\nshowScore(250);'] },
  { d: 'm', t: 'Max of Two, Used in Math', s: 'A delivery app picks the longer of two times and adds 5 minutes of buffer.', task: 'Write maxOf so the tests can use the result in arithmetic.', ref: `
int maxOf(int a, int b) {
    if (a > b) return a;
    return b;
}`, tests: ['printf("%d\\n", maxOf(12, 30) + 5);', 'printf("%d\\n", maxOf(-2, -8) * 2);', 'printf("%d\\n", maxOf(4, 4));'], checks: [not('maxOf[\\s\\S]*printf', 'Return the value; let the caller print it.', 'M_PRINT_NOT_RETURN')] },
  { d: 'm', k: 'fix', t: 'A Path With No return', s: 'An access checker sometimes returns garbage.', task: 'Fix the function so every path returns a value (1 for allowed, 0 otherwise).', starter: `int allowed(int level) {
    if (level >= 3) {
        return 1;
    }
}`, ref: `
int allowed(int level) {
    if (level >= 3) {
        return 1;
    }
    return 0;
}`, tests: ['printf("%d\\n", allowed(5));', 'printf("%d\\n", allowed(1));', 'printf("%d\\n", allowed(3));'] },
  { d: 'm', k: 'fix', t: 'The Result Is Thrown Away', s: 'A bank app calls applyFee but the balance never changes.', task: 'applyFee returns the new balance. Fix main (not the function) so balance is updated and the output becomes 950.', mode: 'program', starter: `#include <stdio.h>

int applyFee(int balance) {
    return balance - 50;
}

int main(void) {
    int balance = 1000;
    applyFee(balance);
    printf("%d\\n", balance);
    return 0;
}`, ref: `
#include <stdio.h>
int applyFee(int balance) {
    return balance - 50;
}
int main(void) {
    int balance = 1000;
    balance = applyFee(balance);
    printf("%d\\n", balance);
    return 0;
}`, checks: [must('balance\\s*=\\s*applyFee', 'Assign the returned value back: balance = applyFee(balance);', 'M_RET_IGNORED')] },
  { d: 'm', t: 'Average of Three as double', s: 'A sensor hub averages three readings.', task: 'Write average3 returning the exact average as a double.', ref: `
double average3(double a, double b, double c) {
    return (a + b + c) / 3;
}`, tests: ['printf("%.2f\\n", average3(1.0, 2.0, 4.0));', 'printf("%.2f\\n", average3(10.0, 10.0, 10.0));', 'printf("%.2f\\n", average3(-1.0, 0.0, 1.0));'] },
  { d: 'm', t: 'Absolute Difference', s: 'A fitness tracker compares two step counts.', task: 'Return how far apart a and b are (always ≥ 0) without using abs().', ref: `
int absDiff(int a, int b) {
    if (a > b) return a - b;
    return b - a;
}`, tests: ['printf("%d\\n", absDiff(10, 3));', 'printf("%d\\n", absDiff(3, 10));', 'printf("%d\\n", absDiff(-5, 5));'], checks: [not('abs\\s*\\(', 'Do not use abs(); compute it yourself.')] },
  { d: 'h', t: 'Count Vowels', s: 'A word game scores the vowels in a word.', task: 'Write int countVowels(const char *s) that returns how many of a, e, i, o, u (lowercase) are in s.', ref: `
int countVowels(const char *s) {
    int c = 0;
    for (int i = 0; s[i] != '\\0'; i++) {
        char ch = s[i];
        if (ch == 'a' || ch == 'e' || ch == 'i' || ch == 'o' || ch == 'u') c++;
    }
    return c;
}`, tests: ['printf("%d\\n", countVowels("banana"));', 'printf("%d\\n", countVowels("rhythm"));', 'printf("%d\\n", countVowels("education"));', 'printf("%d\\n", countVowels(""));'], checks: [not('countVowels[\\s\\S]*printf', 'countVowels must return the count, not print it.', 'M_PRINT_NOT_RETURN')] },
  { d: 'h', t: 'Sign of a Number', s: 'A finance tool marks gains, losses and no change.', task: 'Write int sign(int x) returning -1, 0 or 1.', ref: `
int sign(int x) {
    if (x > 0) return 1;
    if (x < 0) return -1;
    return 0;
}`, tests: ['printf("%d\\n", sign(42));', 'printf("%d %d\\n", sign(-7), sign(0));', 'printf("%d\\n", sign(-1) + sign(1));'] },
  { d: 'h', t: 'Report and Total', s: 'An inventory screen needs a value and a printout.', task: 'Write int stockValue(int qty, int price) returning qty * price, and void printStock(const char *name, int qty, int price) printing "<name>: <value>" using stockValue.', ref: `
int stockValue(int qty, int price) {
    return qty * price;
}

void printStock(const char *name, int qty, int price) {
    printf("%s: %d\\n", name, stockValue(qty, price));
}`, tests: ['printStock("pens", 10, 12);', 'printf("%d\\n", stockValue(3, 7) + stockValue(1, 1));', 'printStock("ink", 0, 99);'] },
  { d: 'h', t: 'Sum of Digits', s: 'A checksum adds the digits of an ID.', task: 'Write int sumDigits(int n) for n ≥ 0.', ref: `
int sumDigits(int n) {
    int s = 0;
    while (n > 0) {
        s += n % 10;
        n /= 10;
    }
    return s;
}`, tests: ['printf("%d\\n", sumDigits(1234));', 'printf("%d\\n", sumDigits(0));', 'printf("%d\\n", sumDigits(9999));'] },
  { d: 'h', t: 'Validate a PIN', s: 'An ATM checks a 4-digit PIN.', task: 'Write int validPin(int pin): returns 1 only if pin is between 1000 and 9999 and not 1234; otherwise 0. Use early returns.', ref: `
int validPin(int pin) {
    if (pin < 1000 || pin > 9999) return 0;
    if (pin == 1234) return 0;
    return 1;
}`, tests: ['printf("%d\\n", validPin(4821));', 'printf("%d %d\\n", validPin(1234), validPin(999));', 'printf("%d\\n", validPin(10000));', 'printf("%d\\n", validPin(9999));'] },
]

const P15: Spec[] = [
  { d: 'e', k: 'trace', t: 'Same Name, Different Boxes', s: 'Two functions each have a variable called count.', task: 'Predict the output.', ref: `
#include <stdio.h>

void bump(void) {
    int count = 100;
    count++;
    printf("bump %d\\n", count);
}

int main(void) {
    int count = 1;
    bump();
    printf("main %d\\n", count);
    return 0;
}` },
  { d: 'e', k: 'trace', t: 'A static Counter', s: 'A page tracks visits with a static local.', task: 'Predict the output.', ref: `
#include <stdio.h>

int visit(void) {
    static int n = 0;
    n++;
    return n;
}

int main(void) {
    visit();
    visit();
    printf("%d\\n", visit());
    return 0;
}` },
  { d: 'e', k: 'fix', t: 'Using Another Function’s Variable', s: 'addBonus tries to read bonus, which lives only in main.', task: 'Fix addBonus so it receives the bonus as a second parameter, and update the call in main.', mode: 'program', starter: `#include <stdio.h>

int addBonus(int score) {
    return score + bonus;
}

int main(void) {
    int bonus = 15;
    printf("%d\\n", addBonus(70));
    return 0;
}`, ref: `
#include <stdio.h>
int addBonus(int score, int bonus) {
    return score + bonus;
}
int main(void) {
    int bonus = 15;
    printf("%d\\n", addBonus(70, bonus));
    return 0;
}` },
  { d: 'e', t: 'A Global Counter', s: 'A vending machine counts sales in a global variable.', task: 'Complete sell() so it adds 1 to the global sales.', ref: `
int sales = 0;

void sell(void) {
    sales++;
}`, tests: ['sell();\nsell();\nprintf("%d\\n", sales);', 'printf("%d\\n", sales);\nsell();\nprintf("%d\\n", sales);'] },
  { d: 'e', k: 'trace', t: 'Block Scope in a Loop', s: 'A loop has its own temporary variable.', task: 'Predict the output.', ref: `
#include <stdio.h>

int main(void) {
    int total = 0;
    for (int i = 1; i <= 3; i++) {
        int sq = i * i;
        total += sq;
    }
    printf("%d\\n", total);
    return 0;
}` },
  { d: 'm', t: 'Ticket Numbers with static', s: 'A queue machine hands out 1, 2, 3, ...', task: 'Write nextTicket() using a static local so each call returns the next number, starting at 1.', ref: `
int nextTicket(void) {
    static int t = 0;
    t++;
    return t;
}`, tests: ['printf("%d\\n", nextTicket());', 'nextTicket();\nnextTicket();\nprintf("%d\\n", nextTicket());'], checks: [{ ...must('static\\s+int', 'Use a static local variable.', 'M_SCOPE'), skills: ['1.5.lifetime'] }, not('^int\\s+\\w+\\s*=?[^;(]*;\\s*$', 'Do not use a global variable here; use static inside the function.', 'M_SCOPE')] },
  { d: 'm', k: 'fix', t: 'Shadowed Total', s: 'A cart total stays 0 even though items are added.', task: 'A second total is declared inside the loop and hides the outer one. Fix it so the function returns the real sum.', starter: `int cartTotal(int a, int b, int c) {
    int total = 0;
    for (int i = 0; i < 3; i++) {
        int total = 0;
        if (i == 0) total += a;
        if (i == 1) total += b;
        if (i == 2) total += c;
    }
    return total;
}`, ref: `
int cartTotal(int a, int b, int c) {
    int total = 0;
    for (int i = 0; i < 3; i++) {
        if (i == 0) total += a;
        if (i == 1) total += b;
        if (i == 2) total += c;
    }
    return total;
}`, tests: ['printf("%d\\n", cartTotal(10, 20, 30));', 'printf("%d\\n", cartTotal(5, 0, 1));', 'printf("%d\\n", cartTotal(-1, -1, -1));'] },
  { d: 'm', t: 'Reset a Global Total', s: 'A POS keeps a running total in a global.', task: 'Write void addSale(int amount) and void resetTotal(void) that work on the global total.', ref: `
int total = 0;

void addSale(int amount) {
    total += amount;
}

void resetTotal(void) {
    total = 0;
}`, tests: ['addSale(50);\naddSale(25);\nprintf("%d\\n", total);', 'addSale(9);\nresetTotal();\naddSale(1);\nprintf("%d\\n", total);', 'resetTotal();\nprintf("%d\\n", total);'] },
  { d: 'm', k: 'fix', t: 'Sum Restarts Every Loop', s: 'A step counter always returns only the last day.', task: 'Fix the scope of sum so the function returns the total of 1..days steps of 1000 each.', starter: `int totalSteps(int days) {
    int sum;
    for (int d = 1; d <= days; d++) {
        sum = 0;
        sum += 1000;
    }
    return sum;
}`, ref: `
int totalSteps(int days) {
    int sum = 0;
    for (int d = 1; d <= days; d++) {
        sum += 1000;
    }
    return sum;
}`, tests: ['printf("%d\\n", totalSteps(3));', 'printf("%d\\n", totalSteps(1));', 'printf("%d\\n", totalSteps(0));'] },
  { d: 'm', t: 'Count Calls', s: 'A logger reports how many times it was used.', task: 'Write int logCall(void) that returns how many times it has been called so far (1 on the first call).', ref: `
int logCall(void) {
    static int calls = 0;
    calls++;
    return calls;
}`, tests: ['logCall();\nprintf("%d\\n", logCall());', 'for (int i = 0; i < 4; i++) logCall();\nprintf("%d\\n", logCall());'] },
  { d: 'h', t: 'Running Average', s: 'A sensor reports one reading at a time.', task: 'Write double runningAvg(int x) that returns the average of all values passed so far (use static locals).', ref: `
double runningAvg(int x) {
    static int sum = 0;
    static int count = 0;
    sum += x;
    count++;
    return 1.0 * sum / count;
}`, tests: ['printf("%.2f\\n", runningAvg(10));', 'runningAvg(10);\nprintf("%.2f\\n", runningAvg(20));', 'runningAvg(1);\nrunningAvg(2);\nprintf("%.2f\\n", runningAvg(3));'] },
  { d: 'h', t: 'ID Generator', s: 'A registration system gives each student an ID starting at 1001.', task: 'Write int newId(void) that returns 1001, 1002, ... on successive calls.', ref: `
int newId(void) {
    static int id = 1000;
    id++;
    return id;
}`, tests: ['printf("%d\\n", newId());', 'newId();\nprintf("%d\\n", newId());', 'newId(); newId(); newId();\nprintf("%d\\n", newId());'] },
  { d: 'h', t: 'Piggy Bank', s: 'A piggy bank remembers its balance between deposits.', task: 'Write int deposit(int amount) that adds amount (ignore negative amounts) to a balance kept between calls and returns the new balance.', ref: `
int deposit(int amount) {
    static int balance = 0;
    if (amount > 0) balance += amount;
    return balance;
}`, tests: ['printf("%d\\n", deposit(100));', 'deposit(50);\nprintf("%d\\n", deposit(-20));', 'deposit(5);\ndeposit(5);\nprintf("%d\\n", deposit(0));'] },
  { d: 'h', t: 'Longest Streak', s: 'A habit tracker receives 1 for a done day and 0 for a missed day.', task: 'Write int streak(int done) that returns the current streak length (reset to 0 on a missed day).', ref: `
int streak(int done) {
    static int s = 0;
    if (done) s++;
    else s = 0;
    return s;
}`, tests: ['streak(1);\nprintf("%d\\n", streak(1));', 'streak(1);\nstreak(0);\nprintf("%d\\n", streak(1));', 'printf("%d\\n", streak(0));'] },
  { d: 'h', t: 'Level Timer with a Global Limit', s: 'A game has a global time limit and a per-call tick counter.', task: 'Given the global limit, write int tick(void) that counts calls with a static local and returns 1 while the count is ≤ limit, 0 after that.', ref: `
int limit = 3;

int tick(void) {
    static int used = 0;
    used++;
    return used <= limit;
}`, tests: ['printf("%d\\n", tick());', 'tick();\ntick();\nprintf("%d\\n", tick());', 'tick(); tick(); tick();\nprintf("%d\\n", tick());'] },
]

const P16: Spec[] = [
  { d: 'e', k: 'trace', t: 'Factorial Frames', s: 'Watch frames pile up and come back.', task: 'Predict the output.', ref: `
#include <stdio.h>

int fact(int n) {
    if (n <= 1) return 1;
    return n * fact(n - 1);
}

int main(void) {
    printf("%d\\n", fact(4));
    printf("%d\\n", fact(1));
    return 0;
}` },
  { d: 'e', k: 'trace', t: 'Countdown', s: 'A rocket countdown prints before and after the recursive call.', task: 'Predict the output.', ref: `
#include <stdio.h>

void count(int n) {
    if (n == 0) {
        printf("go\\n");
        return;
    }
    printf("%d\\n", n);
    count(n - 1);
}

int main(void) {
    count(3);
    return 0;
}` },
  { d: 'e', k: 'fix', t: 'Add the Base Case', s: 'sumTo calls itself forever and crashes.', task: 'Add a base case so sumTo(0) returns 0.', starter: `int sumTo(int n) {
    return n + sumTo(n - 1);
}`, ref: `
int sumTo(int n) {
    if (n <= 0) return 0;
    return n + sumTo(n - 1);
}`, tests: ['printf("%d\\n", sumTo(4));', 'printf("%d\\n", sumTo(0));', 'printf("%d\\n", sumTo(10));'] },
  { d: 'e', t: 'Recursive Power', s: 'A calculator computes base^exp recursively.', task: 'Complete power: power(b, 0) is 1; otherwise b * power(b, exp - 1).', ref: `
int power(int b, int exp) {
    if (exp == 0) return 1;
    return b * power(b, exp - 1);
}`, tests: ['printf("%d\\n", power(2, 5));', 'printf("%d\\n", power(9, 0));', 'printf("%d\\n", power(3, 3));'], checks: [must('power[\\s\\S]*power\\s*\\(', 'power must call itself.', 'M_NO_RECURSION')] },
  { d: 'e', t: 'Print Down to One', s: 'A launch screen prints n, n-1, ..., 1.', task: 'Complete printDown recursively (print each number on its own line).', ref: `
void printDown(int n) {
    if (n < 1) return;
    printf("%d\\n", n);
    printDown(n - 1);
}`, tests: ['printDown(3);', 'printDown(1);\nprintDown(0);'], checks: [must('printDown[\\s\\S]*printDown\\s*\\(', 'printDown must call itself.', 'M_NO_RECURSION'), not('\\b(for|while)\\b', 'Use recursion instead of a loop.', 'M_NO_RECURSION')] },
  { d: 'm', t: 'Fibonacci', s: 'A nature simulation needs Fibonacci numbers.', task: 'Write fib(n) recursively: fib(0)=0, fib(1)=1.', ref: `
int fib(int n) {
    if (n < 2) return n;
    return fib(n - 1) + fib(n - 2);
}`, tests: ['printf("%d\\n", fib(6));', 'printf("%d %d\\n", fib(0), fib(1));', 'printf("%d\\n", fib(12));'], checks: [not('\\b(for|while)\\b', 'Use recursion instead of a loop.', 'M_NO_RECURSION')] },
  { d: 'm', t: 'Sum of Digits, Recursively', s: 'A checksum uses recursion.', task: 'Write sumDigits(n) for n ≥ 0 without loops.', ref: `
int sumDigits(int n) {
    if (n < 10) return n;
    return n % 10 + sumDigits(n / 10);
}`, tests: ['printf("%d\\n", sumDigits(472));', 'printf("%d\\n", sumDigits(5));', 'printf("%d\\n", sumDigits(10001));'], checks: [not('\\b(for|while)\\b', 'Use recursion instead of a loop.', 'M_NO_RECURSION')] },
  { d: 'm', k: 'fix', t: 'Wrong Base Case', s: 'countDown(n) returns how many steps reach 0, but crashes for odd numbers.', task: 'The function subtracts 2 each time. Fix the base case so it also stops for odd numbers (return the number of steps until n ≤ 0).', starter: `int steps(int n) {
    if (n == 0) return 0;
    return 1 + steps(n - 2);
}`, ref: `
int steps(int n) {
    if (n <= 0) return 0;
    return 1 + steps(n - 2);
}`, tests: ['printf("%d\\n", steps(6));', 'printf("%d\\n", steps(5));', 'printf("%d\\n", steps(0));'] },
  { d: 'm', t: 'Print Digits in Reverse', s: 'A display shows an ID backwards.', task: 'Write void reverseDigits(int n) that prints the digits of n (n ≥ 0) in reverse order, then nothing else (no newline).', ref: `
void reverseDigits(int n) {
    printf("%d", n % 10);
    if (n >= 10) reverseDigits(n / 10);
}`, tests: ['reverseDigits(1234);\nprintf("\\n");', 'reverseDigits(7);\nprintf("\\n");', 'reverseDigits(120);\nprintf("\\n");'] },
  { d: 'm', k: 'fix', t: 'Moving the Wrong Way', s: 'countUp prints 1..n but crashes.', task: 'The recursive call moves away from the base case. Fix it.', starter: `void countUp(int i, int n) {
    if (i > n) return;
    printf("%d ", i);
    countUp(i - 1, n);
}`, ref: `
void countUp(int i, int n) {
    if (i > n) return;
    printf("%d ", i);
    countUp(i + 1, n);
}`, tests: ['countUp(1, 4);\nprintf("\\n");', 'countUp(3, 3);\nprintf("\\n");', 'countUp(5, 2);\nprintf("|\\n");'] },
  { d: 'h', t: 'Recursive GCD', s: 'A fraction tool simplifies with recursion.', task: 'Write int gcd(int a, int b) recursively (gcd(a, 0) = a).', ref: `
int gcd(int a, int b) {
    if (b == 0) return a;
    return gcd(b, a % b);
}`, tests: ['printf("%d\\n", gcd(48, 18));', 'printf("%d\\n", gcd(7, 0));', 'printf("%d\\n", gcd(17, 4));', 'printf("%d\\n", gcd(100, 10));'], checks: [not('\\b(for|while)\\b', 'Use recursion instead of a loop.', 'M_NO_RECURSION')] },
  { d: 'h', t: 'Count a Value in an Array', s: 'A survey counts how many answers equal a value.', task: 'Write int countIn(int a[], int n, int v) recursively (no loops).', ref: `
int countIn(int a[], int n, int v) {
    if (n == 0) return 0;
    return (a[n - 1] == v) + countIn(a, n - 1, v);
}`, tests: ['int a[] = {1, 3, 3, 7, 3};\nprintf("%d\\n", countIn(a, 5, 3));', 'int b[] = {2, 2};\nprintf("%d\\n", countIn(b, 2, 9));', 'int c[] = {5};\nprintf("%d\\n", countIn(c, 0, 5));'], checks: [not('\\b(for|while)\\b', 'Use recursion instead of a loop.', 'M_NO_RECURSION')] },
  { d: 'h', t: 'Palindrome Check', s: 'A word game checks palindromes.', task: 'Write int isPal(const char *s, int lo, int hi) recursively: 1 if s[lo..hi] reads the same both ways.', ref: `
int isPal(const char *s, int lo, int hi) {
    if (lo >= hi) return 1;
    if (s[lo] != s[hi]) return 0;
    return isPal(s, lo + 1, hi - 1);
}`, tests: ['printf("%d\\n", isPal("level", 0, 4));', 'printf("%d\\n", isPal("hello", 0, 4));', 'printf("%d\\n", isPal("a", 0, 0));', 'printf("%d\\n", isPal("abba", 0, 3));'] },
  { d: 'h', t: 'Binary Digits', s: 'A networking lesson prints numbers in binary.', task: 'Write void printBinary(int n) (n ≥ 0) printing its binary digits with recursion (0 prints "0").', ref: `
void printBinary(int n) {
    if (n >= 2) printBinary(n / 2);
    printf("%d", n % 2);
}`, tests: ['printBinary(5);\nprintf("\\n");', 'printBinary(0);\nprintf("\\n");', 'printBinary(10);\nprintf("\\n");', 'printBinary(255);\nprintf("\\n");'] },
  { d: 'h', t: 'Sum an Array Recursively', s: 'A payroll tool totals salaries.', task: 'Write int sumArr(int a[], int n) without loops.', ref: `
int sumArr(int a[], int n) {
    if (n <= 0) return 0;
    return a[0] + sumArr(a + 1, n - 1);
}`, tests: ['int a[] = {1, 2, 3, 4};\nprintf("%d\\n", sumArr(a, 4));', 'int b[] = {10};\nprintf("%d\\n", sumArr(b, 1));', 'int c[] = {5, -5, 7};\nprintf("%d\\n", sumArr(c, 3));'], checks: [not('\\b(for|while)\\b', 'Use recursion instead of a loop.', 'M_NO_RECURSION')] },
]

const P17: Spec[] = [
  { d: 'e', t: 'Two-Function Tip Calculator', s: 'Split a tip program into two small functions.', task: 'Write int tip(int bill) (15%, integer division) and int totalWithTip(int bill) that uses tip.', ref: `
int tip(int bill) {
    return bill * 15 / 100;
}

int totalWithTip(int bill) {
    return bill + tip(bill);
}`, tests: ['printf("%d\\n", totalWithTip(200));', 'printf("%d %d\\n", tip(100), totalWithTip(0));'] },
  { d: 'e', t: 'Even Counter', s: 'Count even numbers using a helper.', task: 'Write int isEven(int n) and int countEven(int a[], int n) that calls isEven.', ref: `
int isEven(int n) {
    return n % 2 == 0;
}

int countEven(int a[], int n) {
    int c = 0;
    for (int i = 0; i < n; i++) {
        if (isEven(a[i])) c++;
    }
    return c;
}`, tests: ['int a[] = {1, 2, 4, 7};\nprintf("%d\\n", countEven(a, 4));', 'int b[] = {3};\nprintf("%d\\n", countEven(b, 1));'], checks: [must('countEven[\\s\\S]*isEven\\s*\\(', 'countEven must reuse isEven.', 'M_REUSE_HELPER')] },
  { d: 'e', t: 'Box Volume', s: 'A packaging tool reuses an area helper.', task: 'Write int area(int w, int l) and int volume(int w, int l, int h) that calls area.', ref: `
int area(int w, int l) {
    return w * l;
}

int volume(int w, int l, int h) {
    return area(w, l) * h;
}`, tests: ['printf("%d\\n", volume(2, 3, 4));', 'printf("%d %d\\n", area(5, 5), volume(1, 1, 1));'] },
  { d: 'e', t: 'Hours and Pay', s: 'A payroll program separates rate logic.', task: 'Write int overtimeHours(int hours) (hours above 40) and int weeklyPay(int hours, int rate): normal hours at rate, overtime at 2 × rate.', ref: `
int overtimeHours(int hours) {
    if (hours > 40) return hours - 40;
    return 0;
}

int weeklyPay(int hours, int rate) {
    int ot = overtimeHours(hours);
    return (hours - ot) * rate + ot * rate * 2;
}`, tests: ['printf("%d\\n", weeklyPay(38, 100));', 'printf("%d\\n", weeklyPay(45, 100));'] },
  { d: 'e', t: 'Temperature Labels', s: 'A weather board labels temperatures.', task: 'Write int isHot(int c) (≥ 32) and void label(int c) printing "hot" or "ok" using isHot.', ref: `
int isHot(int c) {
    return c >= 32;
}

void label(int c) {
    if (isHot(c)) printf("hot\\n");
    else printf("ok\\n");
}`, tests: ['label(35);\nlabel(20);', 'printf("%d\\n", isHot(32));'] },
  { d: 'm', t: 'Grade Report', s: 'A class report is built from three helpers.', task: 'Write double average(int a[], int n), char letter(double avg) (A ≥ 90, B ≥ 80, C ≥ 70, else F) and void report(int a[], int n) printing "avg=<1 decimal> grade=<letter>".', ref: `
double average(int a[], int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    return 1.0 * s / n;
}

char letter(double avg) {
    if (avg >= 90) return 'A';
    if (avg >= 80) return 'B';
    if (avg >= 70) return 'C';
    return 'F';
}

void report(int a[], int n) {
    double avg = average(a, n);
    printf("avg=%.1f grade=%c\\n", avg, letter(avg));
}`, tests: ['int a[] = {90, 85, 100};\nreport(a, 3);', 'int b[] = {60, 70};\nreport(b, 2);', 'int c[] = {79, 81};\nprintf("%c\\n", letter(average(c, 2)));'] },
  { d: 'm', t: 'Password Strength', s: 'A sign-up form scores passwords.', task: 'Write int hasDigit(const char *s), int hasUpper(const char *s) and int strength(const char *s) = (length ≥ 8) + hasDigit + hasUpper.', ref: `
int hasDigit(const char *s) {
    for (int i = 0; s[i]; i++) {
        if (s[i] >= '0' && s[i] <= '9') return 1;
    }
    return 0;
}

int hasUpper(const char *s) {
    for (int i = 0; s[i]; i++) {
        if (s[i] >= 'A' && s[i] <= 'Z') return 1;
    }
    return 0;
}

int strength(const char *s) {
    return (strlen(s) >= 8) + hasDigit(s) + hasUpper(s);
}`, tests: ['printf("%d\\n", strength("password"));', 'printf("%d\\n", strength("Pass1234"));', 'printf("%d\\n", strength("ab1"));'] },
  { d: 'm', t: 'Electric Bill', s: 'A utility bill is built from tier and tax helpers.', task: 'Write int energyCost(int kwh) (first 100 kWh at 10, rest at 15), int tax(int amount) (12%, integer division) and int bill(int kwh).', ref: `
int energyCost(int kwh) {
    if (kwh <= 100) return kwh * 10;
    return 1000 + (kwh - 100) * 15;
}

int tax(int amount) {
    return amount * 12 / 100;
}

int bill(int kwh) {
    int c = energyCost(kwh);
    return c + tax(c);
}`, tests: ['printf("%d\\n", bill(50));', 'printf("%d\\n", bill(200));', 'printf("%d\\n", bill(0));'] },
  { d: 'm', t: 'Exam Statistics', s: 'An exam tool needs min, max and range.', task: 'Write int minOf(int a[], int n), int maxOf(int a[], int n) and int range(int a[], int n) = max − min.', ref: `
int minOf(int a[], int n) {
    int m = a[0];
    for (int i = 1; i < n; i++) if (a[i] < m) m = a[i];
    return m;
}

int maxOf(int a[], int n) {
    int m = a[0];
    for (int i = 1; i < n; i++) if (a[i] > m) m = a[i];
    return m;
}

int range(int a[], int n) {
    return maxOf(a, n) - minOf(a, n);
}`, tests: ['int a[] = {4, 9, 1, 7};\nprintf("%d\\n", range(a, 4));', 'int b[] = {5};\nprintf("%d\\n", range(b, 1));', 'int c[] = {-3, 3};\nprintf("%d %d\\n", minOf(c, 2), maxOf(c, 2));'] },
  { d: 'm', t: 'Parking Receipt', s: 'A parking system prints a receipt.', task: 'Write int hoursParked(int inMin, int outMin) (rounded up to whole hours), int fee(int hours) (30 per hour, max 200) and void receipt(int inMin, int outMin) printing "<hours>h <fee>".', ref: `
int hoursParked(int inMin, int outMin) {
    int m = outMin - inMin;
    return (m + 59) / 60;
}

int fee(int hours) {
    int f = hours * 30;
    if (f > 200) return 200;
    return f;
}

void receipt(int inMin, int outMin) {
    int h = hoursParked(inMin, outMin);
    printf("%dh %d\\n", h, fee(h));
}`, tests: ['receipt(0, 90);', 'receipt(60, 600);', 'receipt(10, 70);'] },
  { d: 'h', t: 'Student Ranking', s: 'Rank how many students beat a target average.', task: 'Write double avg3(int a, int b, int c), int passed(double avg) (≥ 75) and int countPassed(int s[][3], int n) — each row is one student’s three scores.', ref: `
double avg3(int a, int b, int c) {
    return (a + b + c) / 3.0;
}

int passed(double avg) {
    return avg >= 75;
}

int countPassed(int s[][3], int n) {
    int c = 0;
    for (int i = 0; i < n; i++) {
        if (passed(avg3(s[i][0], s[i][1], s[i][2]))) c++;
    }
    return c;
}`, tests: ['int s[3][3] = {{80, 70, 90}, {60, 60, 60}, {75, 75, 75}};\nprintf("%d\\n", countPassed(s, 3));', 'int t[1][3] = {{74, 75, 75}};\nprintf("%d\\n", countPassed(t, 1));', 'printf("%.2f\\n", avg3(1, 1, 2));'] },
  { d: 'h', t: 'Change Maker', s: 'A cashier returns change in 100, 50, 20 and 1 peso units.', task: 'Write int countUnits(int amount, int unit) (how many of that unit fit) and int coinsNeeded(int amount) (total units using 100, 50, 20 then 1).', ref: `
int countUnits(int amount, int unit) {
    return amount / unit;
}

int coinsNeeded(int amount) {
    int total = 0;
    int units[4] = {100, 50, 20, 1};
    for (int i = 0; i < 4; i++) {
        int c = countUnits(amount, units[i]);
        total += c;
        amount -= c * units[i];
    }
    return total;
}`, tests: ['printf("%d\\n", coinsNeeded(173));', 'printf("%d\\n", coinsNeeded(0));', 'printf("%d\\n", coinsNeeded(240));', 'printf("%d\\n", coinsNeeded(19));'] },
  { d: 'h', t: 'Text Analyzer', s: 'A writing tool reports word and letter counts.', task: 'Write int isLetter(char c), int countLetters(const char *s) and int countWords(const char *s) (words separated by single spaces; empty string has 0).', ref: `
int isLetter(char c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
}

int countLetters(const char *s) {
    int c = 0;
    for (int i = 0; s[i]; i++) if (isLetter(s[i])) c++;
    return c;
}

int countWords(const char *s) {
    int w = 0;
    int inWord = 0;
    for (int i = 0; s[i]; i++) {
        if (s[i] != ' ' && !inWord) {
            w++;
            inWord = 1;
        } else if (s[i] == ' ') {
            inWord = 0;
        }
    }
    return w;
}`, tests: ['printf("%d %d\\n", countWords("hello big world"), countLetters("hello big world"));', 'printf("%d\\n", countWords(""));', 'printf("%d %d\\n", countWords("C is fun"), countLetters("C2 is"));'] },
  { d: 'h', t: 'Loan Schedule', s: 'A lending app computes a balance after months of payments.', task: 'Write int interest(int balance) (2% per month, integer division), int afterMonth(int balance, int payment) and int balanceAfter(int balance, int payment, int months). The balance never goes below 0.', ref: `
int interest(int balance) {
    return balance * 2 / 100;
}

int afterMonth(int balance, int payment) {
    int b = balance + interest(balance) - payment;
    if (b < 0) return 0;
    return b;
}

int balanceAfter(int balance, int payment, int months) {
    for (int m = 0; m < months; m++) balance = afterMonth(balance, payment);
    return balance;
}`, tests: ['printf("%d\\n", balanceAfter(1000, 100, 2));', 'printf("%d\\n", balanceAfter(500, 1000, 1));', 'printf("%d\\n", balanceAfter(10000, 500, 6));'] },
  { d: 'h', t: 'Inventory Reorder', s: 'A store decides which items to reorder.', task: 'Write int needsReorder(int stock, int minStock), int reorderQty(int stock, int target) (target − stock, at least 0) and int totalReorder(int stock[], int n, int minStock, int target) summing reorder quantities for items that need reorder.', ref: `
int needsReorder(int stock, int minStock) {
    return stock < minStock;
}

int reorderQty(int stock, int target) {
    if (stock >= target) return 0;
    return target - stock;
}

int totalReorder(int stock[], int n, int minStock, int target) {
    int t = 0;
    for (int i = 0; i < n; i++) {
        if (needsReorder(stock[i], minStock)) t += reorderQty(stock[i], target);
    }
    return t;
}`, tests: ['int s[] = {2, 10, 0, 5};\nprintf("%d\\n", totalReorder(s, 4, 5, 12));', 'int t[] = {20, 30};\nprintf("%d\\n", totalReorder(t, 2, 5, 12));', 'printf("%d\\n", reorderQty(15, 10));'] },
]

const P18: Spec[] = [
  { d: 'e', k: 'trace', t: 'Trace Before You Fix', s: 'A counter returns a surprising value.', task: 'Predict the output.', ref: `
#include <stdio.h>

int add(int total, int x) {
    total = total + x;
    return total;
}

int main(void) {
    int total = 10;
    add(total, 5);
    printf("%d\\n", total);
    total = add(total, 5);
    printf("%d\\n", total);
    return 0;
}` },
  { d: 'e', k: 'fix', t: 'Early return Skips Work', s: 'A function should add all three numbers.', task: 'A return is in the wrong place. Fix it.', starter: `int sum3(int a, int b, int c) {
    int s = a;
    return s;
    s += b;
    s += c;
}`, ref: `
int sum3(int a, int b, int c) {
    int s = a;
    s += b;
    s += c;
    return s;
}`, tests: ['printf("%d\\n", sum3(1, 2, 3));', 'printf("%d\\n", sum3(0, 0, 7));'] },
  // Phase 5 completion (content 2026.12.3): the seeded defect was a stray semicolon after if, which no sub-skill of the
  // model describes; it is now a block-scoped redeclaration that hides the result (1.5.local-scope), same task and level.
  { d: 'e', k: 'fix', t: 'Discount Lost in a Block', s: 'A discount is computed but never reaches the result.', task: 'Fix the bug so the discount is applied only when amount ≥ 1000.', starter: `int pay(int amount) {
    int total = amount;
    if (amount >= 1000) {
        int total = amount - 100;
    }
    return total;
}`, ref: `
int pay(int amount) {
    int total = amount;
    if (amount >= 1000) {
        total = amount - 100;
    }
    return total;
}`, tests: ['printf("%d\\n", pay(500));', 'printf("%d\\n", pay(1500));'] },
  { d: 'e', k: 'trace', t: 'Which x?', s: 'A global and a local share a name.', task: 'Predict the output.', ref: `
#include <stdio.h>

int x = 5;

void show(void) {
    printf("%d\\n", x);
}

int main(void) {
    int x = 9;
    show();
    printf("%d\\n", x);
    return 0;
}` },
  { d: 'e', k: 'fix', t: 'Assignment Instead of Comparison', s: 'An alarm always rings.', task: 'Fix the condition so it returns 1 only when level equals 3.', starter: `int alarm(int level) {
    if (level = 3) return 1;
    return 0;
}`, ref: `
int alarm(int level) {
    if (level == 3) return 1;
    return 0;
}`, tests: ['printf("%d\\n", alarm(3));', 'printf("%d\\n", alarm(1));'] },
  { d: 'm', k: 'fix', t: 'Loop Never Ends', s: 'A countdown helper freezes the app.', task: 'Fix the loop so it returns how many steps it takes to go from n down to 0 by 1.', starter: `int stepsDown(int n) {
    int steps = 0;
    while (n > 0) {
        steps++;
    }
    return steps;
}`, ref: `
int stepsDown(int n) {
    int steps = 0;
    while (n > 0) {
        steps++;
        n--;
    }
    return steps;
}`, tests: ['printf("%d\\n", stepsDown(5));', 'printf("%d\\n", stepsDown(0));', 'printf("%d\\n", stepsDown(1));'] },
  { d: 'm', k: 'fix', t: 'Wrong Variable Returned', s: 'maxIndex returns the value instead of its position.', task: 'Fix it so it returns the index of the largest element.', starter: `int maxIndex(int a[], int n) {
    int best = 0;
    for (int i = 1; i < n; i++) {
        if (a[i] > a[best]) best = i;
    }
    return a[best];
}`, ref: `
int maxIndex(int a[], int n) {
    int best = 0;
    for (int i = 1; i < n; i++) {
        if (a[i] > a[best]) best = i;
    }
    return best;
}`, tests: ['int a[] = {3, 9, 2};\nprintf("%d\\n", maxIndex(a, 3));', 'int b[] = {7};\nprintf("%d\\n", maxIndex(b, 1));', 'int c[] = {1, 2, 3, 4};\nprintf("%d\\n", maxIndex(c, 4));'] },
  { d: 'm', k: 'fix', t: 'Counter Forgets Between Calls', s: 'A rate limiter should allow only 2 calls.', task: 'Fix allow() so it returns 1 for the first two calls and 0 after.', starter: `int allow(void) {
    int used = 0;
    used++;
    return used <= 2;
}`, ref: `
int allow(void) {
    static int used = 0;
    used++;
    return used <= 2;
}`, tests: ['printf("%d\\n", allow());', 'allow();\nprintf("%d\\n", allow());', 'allow(); allow();\nprintf("%d\\n", allow());'] },
  { d: 'm', k: 'fix', t: 'Missing Return in else', s: 'A tax helper returns garbage for small incomes.', task: 'Fix it so every path returns a value: 0 tax below 20000, otherwise 10% (integer division).', starter: `int tax(int income) {
    if (income >= 20000) {
        return income / 10;
    } else {
        int t = 0;
    }
}`, ref: `
int tax(int income) {
    if (income >= 20000) {
        return income / 10;
    } else {
        int t = 0;
        return t;
    }
}`, tests: ['printf("%d\\n", tax(50000));', 'printf("%d\\n", tax(1000));', 'printf("%d\\n", tax(20000));'] },
  { d: 'm', k: 'fix', t: 'Off by One in the Loop', s: 'The average of an array is wrong.', task: 'Fix the loop so it adds all n elements.', starter: `double avg(int a[], int n) {
    int s = 0;
    for (int i = 1; i < n; i++) s += a[i];
    return 1.0 * s / n;
}`, ref: `
double avg(int a[], int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += a[i];
    return 1.0 * s / n;
}`, tests: ['int a[] = {2, 4, 6};\nprintf("%.2f\\n", avg(a, 3));', 'int b[] = {10};\nprintf("%.2f\\n", avg(b, 1));', 'int c[] = {1, 2};\nprintf("%.2f\\n", avg(c, 2));'] },
  { d: 'h', k: 'fix', t: 'Grade Pipeline Bugs', s: 'A grading pipeline has two bugs: a lost return value and a wrong comparison.', task: 'Fix both functions so finalGrade returns the correct letter.', starter: `int curve(int score) {
    if (score > 100) return 100;
    score + 5;
    return score;
}

char finalGrade(int score) {
    int s = curve(score);
    if (s > 90) return 'A';
    if (s >= 80) return 'B';
    return 'C';
}`, ref: `
int curve(int score) {
    score = score + 5;
    if (score > 100) return 100;
    return score;
}

char finalGrade(int score) {
    int s = curve(score);
    if (s >= 90) return 'A';
    if (s >= 80) return 'B';
    return 'C';
}`, tests: ['printf("%c\\n", finalGrade(85));', 'printf("%c\\n", finalGrade(78));', 'printf("%c %d\\n", finalGrade(99), curve(99));', 'printf("%c\\n", finalGrade(60));'] },
  { d: 'h', k: 'fix', t: 'Recursive Sum Bugs', s: 'A recursive digit counter crashes and miscounts.', task: 'Fix digits(n) for n ≥ 0 (digits(0) = 1).', starter: `int digits(int n) {
    if (n == 0) return 0;
    return 1 + digits(n % 10);
}`, ref: `
int digits(int n) {
    if (n < 10) return 1;
    return 1 + digits(n / 10);
}`, tests: ['printf("%d\\n", digits(12345));', 'printf("%d\\n", digits(0));', 'printf("%d\\n", digits(9));', 'printf("%d\\n", digits(1000));'] },
  { d: 'h', k: 'fix', t: 'Scope and Return Mix-Up', s: 'A shopping helper uses a local that shadows the parameter and ignores a return value.', task: 'Fix both functions so totalWithFee returns price*qty plus a 20 fee for totals under 500.', starter: `int fee(int total) {
    if (total < 500) return 20;
    return 0;
}

int totalWithFee(int price, int qty) {
    int total = price * qty;
    {
        int total = 0;
        fee(total);
    }
    return total;
}`, ref: `
int fee(int total) {
    if (total < 500) return 20;
    return 0;
}

int totalWithFee(int price, int qty) {
    int total = price * qty;
    total = total + fee(total);
    return total;
}`, tests: ['printf("%d\\n", totalWithFee(100, 2));', 'printf("%d\\n", totalWithFee(100, 5));', 'printf("%d\\n", totalWithFee(1, 1));'] },
  { d: 'h', k: 'fix', t: 'Prime Checker Edge Cases', s: 'A prime checker says 1 and 4 are prime.', task: 'Fix isPrime.', starter: `int isPrime(int n) {
    for (int d = 2; d < n / 2; d++) {
        if (n % d == 0) return 0;
    }
    return 1;
}`, ref: `
int isPrime(int n) {
    if (n < 2) return 0;
    for (int d = 2; d * d <= n; d++) {
        if (n % d == 0) return 0;
    }
    return 1;
}`, tests: ['printf("%d %d\\n", isPrime(7), isPrime(4));', 'printf("%d\\n", isPrime(1));', 'printf("%d %d\\n", isPrime(2), isPrime(9));', 'printf("%d\\n", isPrime(97));'] },
  { d: 'h', k: 'fix', t: 'Calls in the Wrong Order', s: 'A money transfer applies the fee before checking the balance.', task: 'Fix transfer so it returns the new balance: if balance < amount + fee(amount), return balance unchanged; otherwise subtract amount and fee.', starter: `int fee(int amount) {
    return amount / 100 + 5;
}

int transfer(int balance, int amount) {
    balance = balance - fee(amount);
    if (balance < amount) return balance;
    return balance - amount;
}`, ref: `
int fee(int amount) {
    return amount / 100 + 5;
}

int transfer(int balance, int amount) {
    int cost = amount + fee(amount);
    if (balance < cost) return balance;
    return balance - cost;
}`, tests: ['printf("%d\\n", transfer(1000, 500));', 'printf("%d\\n", transfer(100, 98));', 'printf("%d\\n", transfer(10, 5));'] },
]

export const FUNCTIONS_BANK = [
  ...build('1.1', P11), ...build('1.2', P12), ...build('1.3', P13), ...build('1.4', P14),
  ...build('1.5', P15), ...build('1.6', P16), ...build('1.7', P17), ...build('1.8', P18),
]
