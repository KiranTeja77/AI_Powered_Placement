import sys

META = dict(
    key="zero-sum-triples", title="Triples that cancel out", difficulty="medium", topics=["two-pointers", "arrays"],
    similar="https://leetcode.com/problems/3sum/",
    constraints=["3 <= n <= 1500", "-100000 <= each number <= 100000"],
    statement="""
A ledger has `n` entries, positive for money in and negative for money out. Count the different sets of three
entries (taken from three different positions) that add up to exactly zero.

Two sets are the same if they have the same three **values**, so `-1 0 1` found twice counts once.

**Input**
The first line has `n`. The second line has the `n` entries.

**Output**
Print the number of different value triples that sum to zero.
""",
)

SAMPLES = [
    ("6\n-1 0 1 2 -1 -4\n", "The two triples are (-1, 0, 1) and (-1, -1, 2)."),
    ("3\n1 2 3\n", "No three entries cancel."),
]


def hidden(rng):
    def case(values):
        return f"{len(values)}\n{' '.join(map(str, values))}\n"

    tests = [case([0, 0, 0]), case([0] * 10), case([1, -1, 0]), case([-2, 0, 1, 1, 2]), case([3, -1, -2, 4, -3, 1]),
             case([1, 1, -2, 1, 1, -2])]
    tests.append(case([rng.randint(-50, 50) for _ in range(300)]))
    tests.append(case([rng.randint(-100000, 100000) for _ in range(1500)]))
    tests.append(case([rng.randint(-5, 5) for _ in range(1500)]))
    tests.append(case(list(range(-700, 700))))
    return tests


def solve(text):
    data = text.split()
    n = int(data[0])
    a = sorted(map(int, data[1:1 + n]))
    count = 0
    for i in range(n - 2):
        if i and a[i] == a[i - 1]:
            continue
        lo, hi = i + 1, n - 1
        while lo < hi:
            total = a[i] + a[lo] + a[hi]
            if total < 0:
                lo += 1
            elif total > 0:
                hi -= 1
            else:
                count += 1
                lo += 1
                hi -= 1
                while lo < hi and a[lo] == a[lo - 1]:
                    lo += 1
    return str(count) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
