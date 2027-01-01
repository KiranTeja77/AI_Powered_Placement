import sys

META = dict(
    key="sum-of-evens", title="Sum of the even numbers", difficulty="easy", topics=["arrays"],
    similar="https://leetcode.com/problems/sum-of-even-numbers-after-queries/",
    constraints=["1 <= n <= 100000", "-1000000 <= each number <= 1000000"],
    statement="""
A shop records the change in its cash drawer after every sale. Only the sales that changed the drawer by an
even amount are sent to the accountant. Add up those amounts.

**Input**
The first line has the number of sales `n`. The second line has `n` integers, the changes.

**Output**
Print the sum of the even integers. If there are none, print `0`.
""",
)

SAMPLES = [
    ("5\n1 2 3 4 6\n", "The even numbers are 2, 4 and 6, and they add up to 12."),
    ("3\n-2 7 -4\n", "Negative numbers count too: -2 and -4 are even, so the answer is -6."),
]


def hidden(rng):
    def case(values):
        return f"{len(values)}\n{' '.join(map(str, values))}\n"

    tests = [
        case([7]), case([8]), case([0, 0, 0]), case([1, 3, 5, 7, 9]), case([-1000000, 1000000, 999999]),
        case([2, -2, 2, -2, 3]),
    ]
    for n in (50, 1000, 5000):
        tests.append(case([rng.randint(-1000000, 1000000) for _ in range(n)]))
    return tests


def solve(text):
    data = text.split()
    n = int(data[0])
    return str(sum(v for v in map(int, data[1:1 + n]) if v % 2 == 0)) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
