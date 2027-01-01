import sys

META = dict(
    key="days-to-warmer", title="Days until it gets warmer", difficulty="medium", topics=["stack", "arrays"],
    similar="https://leetcode.com/problems/daily-temperatures/",
    constraints=["1 <= n <= 20000", "-50 <= each temperature <= 60"],
    statement="""
A weather station records the noon temperature for `n` days in a row. For each day, work out how many days you
must wait until a **strictly warmer** day arrives.

**Input**
The first line has `n`. The second line has the `n` temperatures.

**Output**
Print `n` numbers separated by spaces. For each day print the number of days until a warmer day, or `0` if no
warmer day follows.
""",
)

SAMPLES = [
    ("6\n30 25 27 31 29 35\n", "Day 1 waits 3 days for 31, day 2 waits 1 day for 27, and the last day never sees a warmer one."),
    ("4\n20 20 20 20\n", "Equal is not warmer."),
]


def hidden(rng):
    def case(values):
        return f"{len(values)}\n{' '.join(map(str, values))}\n"

    tests = [case([0]), case([1, 2]), case([2, 1]), case([-50, 60]), case([60, -50]), case([1, 2, 3, 4, 5, 6]),
             case([6, 5, 4, 3, 2, 1])]
    tests.append(case([rng.randint(-50, 60) for _ in range(300)]))
    tests.append(case([rng.randint(-50, 60) for _ in range(8000)]))
    tests.append(case(list(range(-50, 61)) * 60))
    tests.append(case(list(range(60, -51, -1)) * 60))
    return tests


def solve(text):
    data = text.split()
    n = int(data[0])
    t = list(map(int, data[1:1 + n]))
    wait = [0] * n
    stack = []
    for i, v in enumerate(t):
        while stack and t[stack[-1]] < v:
            j = stack.pop()
            wait[j] = i - j
        stack.append(i)
    return " ".join(map(str, wait)) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
