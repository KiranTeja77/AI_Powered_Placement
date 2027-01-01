import sys

META = dict(
    key="best-window", title="Best stretch of days", difficulty="easy", topics=["arrays", "two-pointers"],
    similar="https://leetcode.com/problems/maximum-average-subarray-i/",
    constraints=["1 <= k <= n <= 20000", "-100000 <= each number <= 100000"],
    statement="""
A café writes down its profit for each of `n` days, and a loss is a negative number. The owner wants to know the
best run of exactly `k` days in a row.

**Input**
The first line has `n` and `k`. The second line has the `n` daily profits.

**Output**
Print the largest total profit over any `k` consecutive days.
""",
)

SAMPLES = [
    ("6 3\n2 -1 4 3 -2 1\n", "Days 3 to 5 give 4 + 3 - 2 = 5, the best of the runs of 3 days."),
    ("3 3\n-4 -2 -1\n", "Only one run exists, and it is a loss of 7."),
]


def hidden(rng):
    def case(k, values):
        return f"{len(values)} {k}\n{' '.join(map(str, values))}\n"

    tests = [case(1, [5]), case(1, [-5, -3, -9]), case(2, [1, 2]), case(3, [0, 0, 0, 0]), case(2, [-1, -1, -1, -1]),
             case(4, [100000] * 10)]
    for n, k in ((100, 7), (8000, 1), (8000, 4000), (8000, 8000), (8000, 5)):
        tests.append(case(k, [rng.randint(-100000, 100000) for _ in range(n)]))
    return tests


def solve(text):
    data = text.split()
    n, k = int(data[0]), int(data[1])
    a = list(map(int, data[2:2 + n]))
    window = sum(a[:k])
    best = window
    for i in range(k, n):
        window += a[i] - a[i - k]
        best = max(best, window)
    return str(best) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
