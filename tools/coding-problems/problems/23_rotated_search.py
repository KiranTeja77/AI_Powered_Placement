import sys

META = dict(
    key="rotated-search", title="Search a rotated list", difficulty="medium", topics=["binary-search"],
    similar="https://leetcode.com/problems/search-in-rotated-sorted-array/",
    constraints=["1 <= n <= 100000", "all numbers are different", "-1000000000 <= each number <= 1000000000"],
    statement="""
A list of different numbers was sorted in increasing order, and then its front part was moved to the back, so
`10 20 30 40 50` might have become `40 50 10 20 30`. You are given such a list and one number to find.

Your solution should not read every number: a program that takes time proportional to `log n` is expected.

**Input**
The first line has `n` and the number to find, `target`. The second line has the `n` numbers of the rotated list.

**Output**
Print the position of `target` counting from 0, or `-1` if it is not in the list.
""",
)

SAMPLES = [
    ("5 10\n40 50 10 20 30\n", "10 sits at position 2."),
    ("4 7\n3 4 1 2\n", "7 is not in the list."),
]


def hidden(rng):
    def rotated(n, shift):
        base = sorted(rng.sample(range(-10**9, 10**9), n))
        return base[shift:] + base[:shift]

    def case(target, values):
        return f"{len(values)} {target}\n{' '.join(map(str, values))}\n"

    tests = [case(1, [1]), case(2, [1]), case(0, [1, 2]), case(2, [2, 1]), case(5, [5, 6, 7, 1, 2, 3, 4])]
    for n, shift in ((10, 0), (10, 9), (1000, 371), (5000, 3000), (5000, 1)):
        values = rotated(n, shift)
        tests.append(case(rng.choice(values), values))
    values = rotated(5000, 2000)
    tests.append(case(values[0] + 1 if values[0] + 1 not in values else values[0] - 1, values))
    return tests[:13]


def solve(text):
    data = text.split()
    n, target = int(data[0]), int(data[1])
    a = list(map(int, data[2:2 + n]))
    lo, hi = 0, n - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if a[mid] == target:
            return str(mid) + "\n"
        if a[lo] <= a[mid]:
            if a[lo] <= target < a[mid]:
                hi = mid - 1
            else:
                lo = mid + 1
        else:
            if a[mid] < target <= a[hi]:
                lo = mid + 1
            else:
                hi = mid - 1
    return "-1\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
