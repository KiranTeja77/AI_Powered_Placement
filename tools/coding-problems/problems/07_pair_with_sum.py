import sys
from bisect import bisect_right
from collections import defaultdict

META = dict(
    key="pair-with-sum", title="Two prices that add up", difficulty="easy", topics=["hashing", "arrays"],
    similar="https://leetcode.com/problems/two-sum/",
    constraints=["2 <= n <= 50000", "-1000000000 <= each number and target <= 1000000000"],
    statement="""
A gift card is worth exactly `target`. Pick two different items from the list whose prices add up to it.

There may be several pairs. Among all pairs of positions `i < j` whose prices sum to `target`, choose the one
with the smallest `i`, and if there is still a tie, the smallest `j`.

**Input**
The first line has `n` and `target`. The second line has the `n` prices.

**Output**
Print `i j`, the two positions counting from 1. If no pair works, print `none`.
""",
)

SAMPLES = [
    ("4 9\n2 7 11 15\n", "Positions 1 and 2 hold 2 and 7, which add up to 9."),
    ("5 6\n3 3 2 4 1\n", "Positions 1 and 2 (3 + 3) come before positions 3 and 4 (2 + 4), because 1 is the smallest first position."),
    ("3 100\n1 2 3\n", "No two prices reach 100."),
]


def hidden(rng):
    def case(target, values):
        return f"{len(values)} {target}\n{' '.join(map(str, values))}\n"

    tests = [
        case(0, [5, -5]), case(10, [5, 5]), case(10, [5]), case(7, [1, 2, 3, 4]), case(-3, [-1, -2, 0, 4]),
        case(2000000000, [1000000000, 1000000000, 5]),
    ]
    big = [rng.randint(-10**9, 10**9) for _ in range(4800)]
    tests.append(case(big[100] + big[4000], big))
    tests.append(case(123456789123, big))
    small = [rng.randint(-20, 20) for _ in range(60)]
    tests.append(case(rng.randint(-30, 30), small))
    return tests


def solve(text):
    data = text.split()
    n, target = int(data[0]), int(data[1])
    a = list(map(int, data[2:2 + n]))
    where = defaultdict(list)
    for i, v in enumerate(a):
        where[v].append(i)
    for i, v in enumerate(a):
        positions = where.get(target - v)
        if not positions:
            continue
        k = bisect_right(positions, i)
        if k < len(positions):
            return f"{i + 1} {positions[k] + 1}\n"
    return "none\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
