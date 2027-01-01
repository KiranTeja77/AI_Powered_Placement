import sys

META = dict(
    key="step-ways", title="Ways to climb the steps", difficulty="easy", topics=["dp"],
    similar="https://leetcode.com/problems/climbing-stairs/",
    constraints=["0 <= n <= 100000"],
    statement="""
A child climbs a staircase of `n` steps. Each move goes up 1, 2 or 3 steps. Count the different sequences of
moves that reach exactly step `n`. The order of the moves matters: 1 then 2 is different from 2 then 1.

**Input**
One integer `n`.

**Output**
Print the number of ways, modulo 1000000007.
""",
)

SAMPLES = [
    ("4\n", "The 7 ways are 1111, 112, 121, 211, 22, 13 and 31."),
    ("0\n", "Standing at the bottom already counts as one way: make no moves."),
]


def hidden(rng):
    return [f"{n}\n" for n in (1, 2, 3, 5, 10, 30, 100, 1000, 50000, 100000)]


def solve(text):
    n = int(text.split()[0])
    mod = 10**9 + 7
    ways = [0] * (n + 4)
    ways[0] = 1
    for i in range(1, n + 1):
        ways[i] = (ways[i - 1] + (ways[i - 2] if i >= 2 else 0) + (ways[i - 3] if i >= 3 else 0)) % mod
    return str(ways[n]) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
