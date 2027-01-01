import sys

META = dict(
    key="widest-tank", title="Widest water tank", difficulty="medium", topics=["two-pointers", "greedy"],
    similar="https://leetcode.com/problems/container-with-most-water/",
    constraints=["2 <= n <= 20000", "0 <= each height <= 1000000"],
    statement="""
Walls of different heights stand in a row, one unit apart. Choose two walls and imagine a tank between them: its
width is the distance between the walls and its height is the **shorter** of the two walls. Find the largest
area `width * height` that any pair of walls can make.

**Input**
The first line has `n`. The second line has the `n` wall heights.

**Output**
Print the largest area.
""",
)

SAMPLES = [
    ("5\n3 1 4 1 5\n", "Walls 1 and 5 (heights 3 and 5) are 4 apart: 4 * 3 = 12."),
    ("2\n7 7\n", "Two walls one apart: 1 * 7 = 7."),
]


def hidden(rng):
    def case(values):
        return f"{len(values)}\n{' '.join(map(str, values))}\n"

    tests = [case([0, 0]), case([1, 0]), case([5, 1, 1, 1, 5]), case([1, 2, 3, 4, 5]), case([5, 4, 3, 2, 1]),
             case([1000000] * 6), case([0, 1000000, 0])]
    tests.append(case([rng.randint(0, 1000000) for _ in range(20)]))
    tests.append(case([rng.randint(0, 1000000) for _ in range(6000)]))
    tests.append(case(sorted(rng.randint(0, 1000000) for _ in range(6000))))
    tests.append(case(sorted((rng.randint(0, 1000000) for _ in range(6000)), reverse=True)))
    return tests


def solve(text):
    data = text.split()
    n = int(data[0])
    h = list(map(int, data[1:1 + n]))
    lo, hi = 0, n - 1
    best = 0
    while lo < hi:
        best = max(best, (hi - lo) * min(h[lo], h[hi]))
        if h[lo] < h[hi]:
            lo += 1
        else:
            hi -= 1
    return str(best) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
