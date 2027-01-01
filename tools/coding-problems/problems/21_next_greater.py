import sys

META = dict(
    key="next-greater", title="Next taller person", difficulty="medium", topics=["stack"],
    similar="https://leetcode.com/problems/next-greater-element-i/",
    constraints=["1 <= n <= 20000", "1 <= each height <= 1000000000"],
    statement="""
People stand in a queue facing the back. For each person, find the first person **behind** them (later in the
queue) who is strictly taller.

**Input**
The first line has `n`. The second line has the `n` heights, from the front of the queue to the back.

**Output**
Print `n` numbers separated by spaces. For each person print the height of the first taller person behind them,
or `-1` if nobody behind is taller.
""",
)

SAMPLES = [
    ("5\n4 5 2 25 7\n", "After 4 comes 5, after 5 comes 25, after 2 comes 25, and nobody is taller than 25 or 7."),
    ("3\n9 9 9\n", "Equal heights are not taller."),
]


def hidden(rng):
    def case(values):
        return f"{len(values)}\n{' '.join(map(str, values))}\n"

    tests = [case([1]), case([1, 2]), case([2, 1]), case([1, 2, 3, 4, 5]), case([5, 4, 3, 2, 1]), case([3, 1, 3, 1, 3]),
             case([1000000000, 1, 1000000000])]
    tests.append(case([rng.randint(1, 100) for _ in range(200)]))
    tests.append(case([rng.randint(1, 10**9) for _ in range(4800)]))
    tests.append(case(list(range(1, 4500))))
    tests.append(case(list(range(4500, 0, -1))))
    return tests


def solve(text):
    data = text.split()
    n = int(data[0])
    h = list(map(int, data[1:1 + n]))
    answer = [-1] * n
    stack = []
    for i, v in enumerate(h):
        while stack and h[stack[-1]] < v:
            answer[stack.pop()] = v
        stack.append(i)
    return " ".join(map(str, answer)) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
