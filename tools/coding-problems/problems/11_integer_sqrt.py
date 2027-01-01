import math
import sys

META = dict(
    key="integer-sqrt", title="Whole part of a square root", difficulty="easy", topics=["binary-search"],
    similar="https://leetcode.com/problems/sqrtx/",
    constraints=["0 <= n <= 1000000000000000000"],
    statement="""
A tile maker wants the largest square floor that fits in `n` tiles. Find the biggest whole number `s` such that
`s * s` is not more than `n`.

Do not use floating-point square roots: they can be wrong for very large numbers.

**Input**
One integer `n`.

**Output**
Print `s`.
""",
)

SAMPLES = [
    ("17\n", "4 * 4 = 16 fits and 5 * 5 = 25 does not."),
    ("36\n", "6 * 6 is exactly 36."),
]


def hidden(rng):
    tests = [f"{n}\n" for n in (0, 1, 2, 3, 4, 10**18, 10**18 - 1, 999999999999999999 // 7)]
    for _ in range(3):
        root = rng.randint(1, 10**9)
        tests.append(f"{root * root + rng.choice([-1, 0, 1]) if root > 1 else 5}\n")
    return tests


def solve(text):
    return str(math.isqrt(int(text.split()[0]))) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
