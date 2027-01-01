import sys

META = dict(
    key="backpack", title="Pack the backpack", difficulty="medium", topics=["dp"],
    similar="https://leetcode.com/problems/partition-equal-subset-sum/",
    constraints=["1 <= n <= 100", "1 <= capacity <= 10000", "1 <= weight <= 10000", "1 <= value <= 1000000"],
    statement="""
A trekker can carry at most `capacity` kilograms. There are `n` items, each with a weight and a value, and each item
can be taken **at most once**. Choose items with the largest total value whose total weight does not go over the
capacity.

**Input**
The first line has `n` and `capacity`. Then `n` lines follow, each with the weight and the value of one item.

**Output**
Print the largest total value that fits.
""",
)

SAMPLES = [
    ("4 10\n5 10\n4 40\n6 30\n3 50\n", "The items of weight 4 and 3 weigh 7 and are worth 40 + 50 = 90. No other choice that fits is worth more."),
    ("2 3\n5 100\n4 100\n", "Nothing fits."),
]


def hidden(rng):
    def case(capacity, items):
        return f"{len(items)} {capacity}\n" + "".join(f"{w} {v}\n" for w, v in items)

    return [
        case(1, [(1, 5)]), case(1, [(2, 5)]), case(10, [(5, 1), (5, 1)]), case(10, [(10, 7), (6, 5), (4, 5)]),
        case(50, [(10, 60), (20, 100), (30, 120)]),
        case(100, [(rng.randint(1, 60), rng.randint(1, 100)) for _ in range(20)]),
        case(1000, [(rng.randint(1, 300), rng.randint(1, 1000)) for _ in range(50)]),
        case(10000, [(rng.randint(1, 10000), rng.randint(1, 10**6)) for _ in range(100)]),
        case(10000, [(rng.randint(50, 500), rng.randint(1, 10**6)) for _ in range(100)]),
        case(9999, [(rng.randint(1, 9999), 1) for _ in range(100)]),
    ]


def solve(text):
    data = text.split()
    n, capacity = int(data[0]), int(data[1])
    best = [0] * (capacity + 1)
    for i in range(n):
        w, v = int(data[2 + 2 * i]), int(data[3 + 2 * i])
        for c in range(capacity, w - 1, -1):
            if best[c - w] + v > best[c]:
                best[c] = best[c - w] + v
    return str(best[capacity]) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
