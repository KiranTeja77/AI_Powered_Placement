import sys

META = dict(
    key="fewest-coins", title="Fewest coins for an amount", difficulty="medium", topics=["dp"],
    similar="https://leetcode.com/problems/coin-change/",
    constraints=["1 <= n <= 50", "1 <= each coin <= 10000", "0 <= amount <= 10000"],
    statement="""
A country has `n` kinds of coins, with an unlimited supply of each. Pay **exactly** `amount` using as few coins as
possible. The coins are not always a set where taking the biggest coin first is best.

**Input**
The first line has `n` and `amount`. The second line has the `n` coin values.

**Output**
Print the smallest number of coins, or `-1` if the amount cannot be paid exactly.
""",
)

SAMPLES = [
    ("3 12\n1 5 10\n", "10 + 1 + 1 is three coins."),
    ("2 7\n4 6\n", "No mix of 4s and 6s adds up to 7."),
    ("3 6\n1 3 4\n", "3 + 3 is two coins; taking the biggest coin first (4 + 1 + 1) would use three."),
]


def hidden(rng):
    def case(amount, coins):
        return f"{len(coins)} {amount}\n{' '.join(map(str, coins))}\n"

    return [
        case(0, [5]), case(1, [2]), case(5, [5]), case(9, [2]), case(11, [1, 2, 5]), case(30, [25, 10, 1]),
        case(63, [1, 5, 10, 21, 25]), case(10000, [1]), case(9999, [2, 5000]), case(10000, [9973, 7, 13, 101]),
        case(10000, rng.sample(range(1, 10001), 50)), case(7777, rng.sample(range(50, 400), 40)),
    ]


def solve(text):
    data = text.split()
    n, amount = int(data[0]), int(data[1])
    coins = list(map(int, data[2:2 + n]))
    inf = float("inf")
    best = [0] + [inf] * amount
    for total in range(1, amount + 1):
        for c in coins:
            if c <= total and best[total - c] + 1 < best[total]:
                best[total] = best[total - c] + 1
    return str(best[amount] if best[amount] != inf else -1) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
