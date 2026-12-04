// category: structs (copy, pointer, arrow, nested, arrays of structs)
#include <stdio.h>
#include <string.h>
struct Point { int x; int y; };
struct Item { char name[12]; int qty; struct Point at; };
void move(struct Point *p, int dx) { p->x += dx; }
void moveCopy(struct Point p, int dx) { p.x += dx; }
struct Point mid(struct Point a, struct Point b) { struct Point m = { (a.x + b.x) / 2, (a.y + b.y) / 2 }; return m; }
int main(void) {
    struct Point p = {1, 2};
    move(&p, 5); moveCopy(p, 100);
    struct Point q = p; q.y = 50;
    printf("%d %d %d %d\n", p.x, p.y, q.x, q.y);
    struct Point m = mid(p, q);
    printf("mid %d %d\n", m.x, m.y);
    struct Item items[2];
    strcpy(items[0].name, "bolt"); items[0].qty = 3; items[0].at = p;
    strcpy(items[1].name, "nut"); items[1].qty = 7; items[1].at.x = 0; items[1].at.y = 0;
    struct Item *it = &items[1];
    it->qty *= 2;
    int total = 0;
    for (int i = 0; i < 2; i++) total += items[i].qty;
    printf("%s %s %d %d\n", items[0].name, it->name, total, items[0].at.x);
    return 0;
}
