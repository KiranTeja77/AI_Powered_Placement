import sys

META = dict(
    key="distinct-sorted", title="Remove repeated values", difficulty="easy", topics=["two-pointers"],
    similar="https://leetcode.com/problems/remove-duplicates-from-sorted-array/",
    constraints=["1 <= n <= 20000", "the numbers are sorted in non-decreasing order"],
    statement="""
A sorted list of roll numbers has some numbers written more than once. List each different number once, keeping
the order.

**Input**
The first line has `n`. The second line has the `n` sorted numbers.

**Output**
On the first line print `k`, how many different numbers there are. On the second line print those `k` numbers
separated by spaces.
""",
)

SAMPLES = [
    ("7\n1 1 2 3 3 3 8\n", "There are four different numbers: 1, 2, 3 and 8."),
    ("3\n5 5 5\n", "One number, repeated."),
]


def hidden(rng):
    def case(values):
        return f"{len(values)}\n{' '.join(map(str, values))}\n"

    tests = [case([7]), case([1, 2, 3]), case([-3, -3, -1, -1, 0, 0]), case([1, 1]), case([0] * 50)]
    for n, spread in ((100, 20), (3000, 1000), (4000, 10**9), (6000, 3)):
        tests.append(case(sorted(rng.randint(-spread, spread) for _ in range(n))))
    return tests


def solve(text):
    data = text.split()
    n = int(data[0])
    out = []
    for v in data[1:1 + n]:
        if not out or out[-1] != v:
            out.append(v)
    return f"{len(out)}\n{' '.join(out)}\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
