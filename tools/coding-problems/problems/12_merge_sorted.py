import sys

META = dict(
    key="merge-sorted", title="Merge two sorted lists", difficulty="easy", topics=["two-pointers"],
    similar="https://leetcode.com/problems/merge-sorted-array/",
    constraints=["0 <= n, m <= 20000", "both lists are sorted in increasing order", "-1000000000 <= each number <= 1000000000"],
    statement="""
Two classes each have their marks sorted from lowest to highest. Combine them into one sorted list.

**Input**
The first line has `n` and `m`, the sizes of the two lists. The second line has the `n` numbers of the first list
and the third line has the `m` numbers of the second list. A list of size 0 is an empty line.

**Output**
Print the `n + m` numbers in increasing order on one line, separated by spaces. If both lists are empty, print an
empty line.
""",
)

SAMPLES = [
    ("3 3\n1 4 9\n2 3 10\n", "Taking the smaller front number each time gives 1 2 3 4 9 10."),
    ("0 2\n\n5 6\n", "The first list is empty."),
]


def hidden(rng):
    def case(a, b):
        return f"{len(a)} {len(b)}\n{' '.join(map(str, a))}\n{' '.join(map(str, b))}\n"

    tests = [
        case([], []), case([1], []), case([], [1]), case([1, 1, 1], [1, 1]), case([1, 2, 3], [4, 5, 6]),
        case([4, 5, 6], [1, 2, 3]), case([-5, 0, 5], [-5, 0, 5]),
    ]
    for n, m in ((100, 50), (2500, 2500), (1, 4000)):
        tests.append(case(sorted(rng.randint(-10**9, 10**9) for _ in range(n)),
                          sorted(rng.randint(-10**9, 10**9) for _ in range(m))))
    return tests


def solve(text):
    lines = text.split("\n")
    n, m = map(int, lines[0].split())
    a = list(map(int, lines[1].split())) if n else []
    b = list(map(int, lines[2].split())) if m else []
    return " ".join(map(str, sorted(a + b))) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
