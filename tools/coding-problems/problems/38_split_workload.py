import sys

META = dict(
    key="split-workload", title="Split the workload fairly", difficulty="hard", topics=["binary-search", "greedy"],
    similar="https://leetcode.com/problems/split-array-largest-sum/",
    constraints=["1 <= m <= n <= 20000", "0 <= each task <= 1000000"],
    statement="""
A row of `n` tasks must be shared among `m` workers. Each worker gets **one block of consecutive tasks** and every
worker gets at least one task. A worker's load is the total effort of their tasks.

Split the row so that the **heaviest load is as small as possible**.

**Input**
The first line has `n` and `m`. The second line has the effort of each of the `n` tasks, in order.

**Output**
Print the smallest possible value of the heaviest load.
""",
)

SAMPLES = [
    ("5 2\n7 2 5 10 8\n", "Split into 7 2 5 and 10 8: the loads are 14 and 18, so the heaviest is 18. No split does better."),
    ("4 4\n3 1 4 1\n", "One task each; the heaviest is 4."),
]


def hidden(rng):
    def case(m, tasks):
        return f"{len(tasks)} {m}\n{' '.join(map(str, tasks))}\n"

    return [
        case(1, [5]), case(1, [1, 2, 3, 4]), case(2, [1, 2, 3, 4]), case(4, [1, 2, 3, 4]), case(3, [0, 0, 0, 0]),
        case(2, [10, 1, 1, 1, 10]), case(5, [rng.randint(0, 100) for _ in range(40)]),
        case(10, [rng.randint(0, 10**6) for _ in range(2000)]), case(200, [rng.randint(0, 10**6) for _ in range(6000)]),
        case(1, [rng.randint(0, 10**6) for _ in range(6000)]), case(15000, [rng.randint(0, 10**6) for _ in range(6000)]),
        case(7, [10**6] * 6000),
    ]


def solve(text):
    data = text.split()
    n, m = int(data[0]), int(data[1])
    tasks = list(map(int, data[2:2 + n]))
    lo, hi = max(tasks), sum(tasks)
    while lo < hi:
        mid = (lo + hi) // 2
        parts, load = 1, 0
        for t in tasks:
            if load + t > mid:
                parts += 1
                load = t
            else:
                load += t
        if parts <= m:
            hi = mid
        else:
            lo = mid + 1
    return str(lo) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
