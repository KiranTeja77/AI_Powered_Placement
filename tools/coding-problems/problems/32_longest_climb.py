import sys
from bisect import bisect_left

META = dict(
    key="longest-climb", title="Longest rising sequence", difficulty="medium", topics=["dp"],
    similar="https://leetcode.com/problems/longest-increasing-subsequence/",
    constraints=["1 <= n <= 3000", "-1000000000 <= each number <= 1000000000"],
    statement="""
A hiker writes down the height of `n` checkpoints in order. She wants to pick some of them, keeping their order,
so that every picked height is **strictly higher** than the one before. The picked checkpoints need not be next to
each other.

**Input**
The first line has `n`. The second line has the `n` heights.

**Output**
Print the largest number of checkpoints she can pick.
""",
)

SAMPLES = [
    ("8\n5 2 8 6 3 6 9 7\n", "For example 2, 3, 6, 9 is a rising sequence of length 4, and no longer one exists."),
    ("4\n4 4 4 4\n", "Equal heights are not higher, so only one can be picked."),
]


def hidden(rng):
    def case(values):
        return f"{len(values)}\n{' '.join(map(str, values))}\n"

    return [
        case([1]), case([1, 2]), case([2, 1]), case([1, 2, 3, 4, 5]), case([5, 4, 3, 2, 1]), case([1, 3, 2, 4, 3, 5]),
        case([rng.randint(-100, 100) for _ in range(100)]), case([rng.randint(-10**9, 10**9) for _ in range(1200)]),
        case(list(range(1200))), case(list(range(3000, 0, -1))), case([rng.randint(1, 20) for _ in range(1200)]),
    ]


def solve(text):
    data = text.split()
    n = int(data[0])
    tails = []
    for v in map(int, data[1:1 + n]):
        i = bisect_left(tails, v)
        if i == len(tails):
            tails.append(v)
        else:
            tails[i] = v
    return str(len(tails)) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
