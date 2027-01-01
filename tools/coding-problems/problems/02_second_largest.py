import sys

META = dict(
    key="second-largest", title="Second largest value", difficulty="easy", topics=["arrays"],
    similar="https://leetcode.com/problems/kth-largest-element-in-an-array/",
    constraints=["1 <= n <= 100000", "-1000000000 <= each number <= 1000000000"],
    statement="""
A quiz has `n` scores. The runner-up is the player whose score is the second highest among the **different**
scores, so two players on the top score do not make a runner-up.

**Input**
The first line has `n`. The second line has the `n` scores.

**Output**
Print the second highest distinct score. If every score is the same, print `-1`.
""",
)

SAMPLES = [
    ("5\n4 9 9 2 7\n", "The distinct scores are 9, 7, 4 and 2, so the second highest is 7."),
    ("3\n5 5 5\n", "Only one distinct score exists, so the answer is -1."),
]


def hidden(rng):
    def case(values):
        return f"{len(values)}\n{' '.join(map(str, values))}\n"

    tests = [
        case([1]), case([1, 2]), case([2, 1]), case([-5, -5, -9]), case([0, 0, 0, 0, 0, 1]),
        case([1000000000, -1000000000]), case([3, 3, 2, 2, 1, 1]),
    ]
    for n in (30, 3000, 4500):
        tests.append(case([rng.randint(-10**9, 10**9) for _ in range(n)]))
    return tests


def solve(text):
    data = text.split()
    n = int(data[0])
    values = sorted(set(map(int, data[1:1 + n])), reverse=True)
    return (str(values[1]) if len(values) > 1 else "-1") + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
