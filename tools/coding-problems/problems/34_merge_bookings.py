import sys

META = dict(
    key="merge-bookings", title="Merge room bookings", difficulty="medium", topics=["greedy", "arrays"],
    similar="https://leetcode.com/problems/merge-intervals/",
    constraints=["1 <= n <= 20000", "0 <= start <= end <= 1000000000"],
    statement="""
A hall keeps a list of bookings, each from a start time to an end time. Bookings that **overlap or touch**
(one ends exactly when another starts) can be shown as one longer booking. Merge the list as far as possible.

**Input**
The first line has `n`. Then `n` lines follow, each with the start and the end of one booking, in any order.

**Output**
Print the merged bookings, one per line as `start end`, sorted by start time.
""",
)

SAMPLES = [
    ("4\n1 3\n8 10\n2 6\n15 18\n", "1-3 and 2-6 overlap and become 1-6; the others stand alone."),
    ("3\n5 7\n1 5\n7 9\n", "Bookings that only touch are merged too: 1-5, 5-7 and 7-9 become 1-9."),
]


def hidden(rng):
    def case(spans):
        return f"{len(spans)}\n" + "".join(f"{a} {b}\n" for a, b in spans)

    def spans(n, top, width):
        out = []
        for _ in range(n):
            a = rng.randint(0, top)
            out.append((a, min(10**9, a + rng.randint(0, width))))
        return out

    return [
        case([(5, 5)]), case([(1, 2), (3, 4)]), case([(1, 10), (2, 3), (4, 5)]), case([(4, 5), (1, 10), (2, 3)]),
        case([(0, 0), (0, 0)]), case([(1, 4), (4, 5)]), case(spans(30, 100, 10)), case(spans(1000, 100000, 50)),
        case(spans(2800, 10**9, 100000)), case(spans(3500, 10**6, 200)), case([(2 * i, 2 * i + 1) for i in range(2800)]),
    ]


def solve(text):
    data = text.split()
    n = int(data[0])
    spans = sorted((int(data[1 + 2 * i]), int(data[2 + 2 * i])) for i in range(n))
    merged = []
    for a, b in spans:
        if merged and a <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], b)
        else:
            merged.append([a, b])
    return "\n".join(f"{a} {b}" for a, b in merged) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
