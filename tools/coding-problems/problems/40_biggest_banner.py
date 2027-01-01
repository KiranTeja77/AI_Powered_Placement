import sys

META = dict(
    key="biggest-banner", title="Biggest rectangular banner", difficulty="hard", topics=["stack", "arrays"],
    similar="https://leetcode.com/problems/largest-rectangle-in-histogram/",
    constraints=["1 <= n <= 20000", "0 <= each height <= 1000000000"],
    statement="""
A skyline is a row of `n` buildings, each one unit wide, with given heights and no gaps between them. A banner is a
rectangle that must fit **completely inside the skyline**: it can cover several neighbouring buildings, and its
height cannot be more than the shortest building it covers.

Find the largest area of such a rectangle.

**Input**
The first line has `n`. The second line has the `n` building heights.

**Output**
Print the largest area. It can be larger than what fits in 32 bits.
""",
)

SAMPLES = [
    ("6\n2 1 5 6 2 3\n", "The buildings of height 5 and 6 side by side allow a banner of height 5 and width 2: area 10."),
    ("3\n4 4 4\n", "All three buildings: 3 * 4 = 12."),
]


def hidden(rng):
    def case(values):
        return f"{len(values)}\n{' '.join(map(str, values))}\n"

    return [
        case([0]), case([7]), case([0, 0, 0]), case([1, 2, 3, 4, 5]), case([5, 4, 3, 2, 1]), case([2, 4, 2, 4, 2]),
        case([1000000000] * 10), case([rng.randint(0, 20) for _ in range(60)]),
        case([rng.randint(0, 10**9) for _ in range(4800)]), case([rng.randint(0, 5) for _ in range(6000)]),
        case(list(range(1, 4000))), case(list(range(4000, 0, -1))),
    ]


def solve(text):
    data = text.split()
    n = int(data[0])
    h = list(map(int, data[1:1 + n])) + [0]
    stack = []
    best = 0
    for i, height in enumerate(h):
        while stack and h[stack[-1]] >= height:
            top = h[stack.pop()]
            left = stack[-1] if stack else -1
            best = max(best, top * (i - left - 1))
        stack.append(i)
    return str(best) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
