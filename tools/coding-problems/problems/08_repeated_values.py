import sys
from collections import Counter

META = dict(
    key="repeated-values", title="Values that repeat", difficulty="easy", topics=["hashing"],
    similar="https://leetcode.com/problems/contains-duplicate/",
    constraints=["1 <= n <= 200000", "-1000000000 <= each number <= 1000000000"],
    statement="""
A ticket scanner reads `n` ticket numbers. Count how many **different** numbers were scanned at least twice.

**Input**
The first line has `n`. The second line has the `n` numbers.

**Output**
Print how many distinct numbers appear two or more times.
""",
)

SAMPLES = [
    ("6\n4 4 7 9 9 9\n", "Both 4 and 9 repeat, and 7 does not, so the answer is 2."),
    ("4\n1 2 3 4\n", "Nothing repeats."),
]


def hidden(rng):
    def case(values):
        return f"{len(values)}\n{' '.join(map(str, values))}\n"

    tests = [case([5]), case([5, 5]), case([1, 1, 1, 1, 1]), case([1, 2, 1, 2, 3, 3, 4]), case([-1, 1, -1, 1]),
             case([1000000000, -1000000000, 1000000000])]
    tests.append(case([rng.randint(1, 100) for _ in range(500)]))
    tests.append(case([rng.randint(-10**9, 10**9) for _ in range(4800)]))
    tests.append(case([rng.randint(1, 10000) for _ in range(8000)]))
    tests.append(case(list(range(4000)) * 2))
    return tests


def solve(text):
    data = text.split()
    n = int(data[0])
    counts = Counter(data[1:1 + n])
    return str(sum(1 for c in counts.values() if c >= 2)) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
