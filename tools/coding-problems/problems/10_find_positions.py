import sys
from bisect import bisect_left

META = dict(
    key="find-positions", title="Find the shelf position", difficulty="easy", topics=["binary-search"],
    similar="https://leetcode.com/problems/binary-search/",
    constraints=["1 <= n <= 100000", "1 <= q <= 100000", "the n numbers are sorted and all different"],
    statement="""
A library numbers its books in increasing order, and no number is used twice. For each of `q` requests, say where
on the shelf the requested number stands.

**Input**
The first line has `n`. The second line has the `n` sorted numbers. The third line has `q`. The fourth line has the
`q` requested numbers.

**Output**
Print `q` lines. For each request print its position counting from 0, or `-1` if the number is not on the shelf.
""",
)

SAMPLES = [
    ("5\n2 4 8 16 32\n3\n8 3 32\n", "8 is at position 2, 3 is missing and 32 is at position 4."),
    ("1\n10\n2\n10 11\n", "A shelf with one book."),
]


def hidden(rng):
    def case(shelf, asks):
        return f"{len(shelf)}\n{' '.join(map(str, shelf))}\n{len(asks)}\n{' '.join(map(str, asks))}\n"

    tests = [
        case([1], [1]), case([1], [0, 2]), case([1, 2], [1, 2, 3]), case([-5, 0, 5], [-5, 0, 5, -6, 6]),
        case(list(range(0, 100, 2)), list(range(0, 100))),
    ]
    big = sorted(rng.sample(range(-10**9, 10**9), 2500))
    tests.append(case(big, [rng.choice(big) for _ in range(1000)] + [rng.randint(-10**9, 10**9) for _ in range(1000)]))
    tests.append(case(big, big))
    tests.append(case(big[:10], [big[9], big[0], big[5] + 1]))
    return tests


def solve(text):
    data = text.split()
    n = int(data[0])
    shelf = list(map(int, data[1:1 + n]))
    q = int(data[1 + n])
    out = []
    for x in map(int, data[2 + n:2 + n + q]):
        i = bisect_left(shelf, x)
        out.append(str(i if i < n and shelf[i] == x else -1))
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
