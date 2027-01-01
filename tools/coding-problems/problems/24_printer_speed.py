import sys

META = dict(
    key="printer-speed", title="Slowest printer that finishes in time", difficulty="medium",
    topics=["binary-search"],
    similar="https://leetcode.com/problems/koko-eating-bananas/",
    constraints=["1 <= n <= h <= 100000", "1 <= pages in a job <= 1000000000"],
    statement="""
An office has `n` print jobs. A printer prints `k` pages every hour and works on **one job at a time**: if a job
has fewer than `k` pages left it finishes that job and waits for the next hour to start another. So a job with
`p` pages takes `ceil(p / k)` hours.

The whole queue must be finished within `h` hours. Find the smallest whole speed `k` that manages it.

**Input**
The first line has `n` and `h`. The second line has the page counts of the `n` jobs.

**Output**
Print the smallest `k`.
""",
)

SAMPLES = [
    ("4 8\n30 11 23 4\n", "At speed 11 the jobs take 3 + 1 + 3 + 1 = 8 hours. At speed 10 they take 9 hours, which is too slow."),
    ("3 3\n5 5 5\n", "With one hour per job, each job must fit in one hour, so the speed is 5."),
]


def hidden(rng):
    def case(h, jobs):
        return f"{len(jobs)} {h}\n{' '.join(map(str, jobs))}\n"

    tests = [case(1, [1]), case(1, [10**9]), case(4, [5, 5, 5]), case(10, [5, 5, 5]), case(4, [1, 1, 1, 1]),
             case(5, [100, 1, 1, 1, 1])]
    tests.append(case(50, [rng.randint(1, 1000) for _ in range(30)]))
    tests.append(case(100000, [rng.randint(1, 10**9) for _ in range(4800)]))
    tests.append(case(12000, [rng.randint(1, 10**9) for _ in range(4800)]))
    tests.append(case(5300, [rng.randint(1, 1000) for _ in range(4800)]))
    tests.append(case(30000, [10**9] * 4800))
    return tests


def hours(jobs, k):
    return sum(-(-p // k) for p in jobs)


def solve(text):
    data = text.split()
    n, h = int(data[0]), int(data[1])
    jobs = list(map(int, data[2:2 + n]))
    lo, hi = 1, max(jobs)
    while lo < hi:
        mid = (lo + hi) // 2
        if hours(jobs, mid) <= h:
            hi = mid
        else:
            lo = mid + 1
    return str(lo) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
