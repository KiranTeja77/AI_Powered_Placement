import sys

META = dict(
    key="fewest-notes", title="Fewest notes and coins", difficulty="easy", topics=["greedy"],
    similar="https://leetcode.com/problems/coin-change/",
    constraints=["1 <= amount <= 1000000000"],
    statement="""
A cashier pays out `amount` rupees using notes and coins of 1, 2, 5, 10, 20, 50, 100, 200, 500 and 2000 rupees,
with as many of each as needed. Give the smallest possible number of notes and coins.

**Input**
One integer `amount`.

**Output**
Print the smallest number of notes and coins that add up to `amount`.
""",
)

SAMPLES = [
    ("93\n", "50 + 20 + 20 + 2 + 1 is five pieces, and no smaller set exists."),
    ("2000\n", "A single 2000 note."),
]


def hidden(rng):
    tests = [f"{n}\n" for n in (1, 3, 4, 6, 7, 9, 499, 1999, 2001, 1000000000, 999999999)]
    tests.append(f"{rng.randint(10**6, 10**9)}\n")
    return tests


def solve(text):
    amount = int(text.split()[0])
    count = 0
    for note in (2000, 500, 200, 100, 50, 20, 10, 5, 2, 1):
        count += amount // note
        amount %= note
    return str(count) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
