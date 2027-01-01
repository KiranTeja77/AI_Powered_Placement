import sys

META = dict(
    key="common-ancestor", title="Nearest common manager", difficulty="medium", topics=["trees"],
    similar="https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/",
    constraints=["1 <= n <= 2000", "1 <= q <= 2000", "employee 0 is the head and every other employee has one manager with a smaller number"],
    statement="""
A company has `n` employees numbered from 0. Employee 0 is the head of the company. Every other employee `i` reports
to one manager `p[i]`, and `p[i]` is always smaller than `i`. A person counts as their own manager for this question.

For two employees, their **nearest common manager** is the person furthest from the head who is a manager (direct or
indirect) of both.

**Input**
The first line has `n` and `q`. The second line has `n - 1` numbers: the managers of employees 1 to n - 1. (It is an
empty line when `n` is 1.) Then `q` lines follow, each with two employees `u` and `v`.

**Output**
Print `q` lines, the nearest common manager for each pair.
""",
)

SAMPLES = [
    ("6 3\n0 0 1 1 2\n3 4\n3 5\n2 2\n", "3 and 4 both report to 1; 3 and 5 only meet at the head, 0; and a person is their own nearest manager."),
    ("1 1\n\n0 0\n", "A company of one."),
]


def hidden(rng):
    def case(n, q, parents, pairs):
        return f"{n} {q}\n{' '.join(map(str, parents))}\n" + "".join(f"{u} {v}\n" for u, v in pairs)

    def random_company(n, q, deep):
        parents = [rng.randint(max(0, i - 3), i - 1) if deep else rng.randint(0, i - 1) for i in range(1, n)]
        pairs = [(rng.randrange(n), rng.randrange(n)) for _ in range(q)]
        return case(n, q, parents, pairs)

    return [
        case(2, 2, [0], [(0, 1), (1, 1)]), case(3, 2, [0, 0], [(1, 2), (2, 1)]), case(3, 2, [0, 1], [(2, 1), (2, 0)]),
        random_company(30, 40, False), random_company(30, 40, True), random_company(500, 500, False),
        random_company(500, 500, True), random_company(1500, 1500, True), random_company(2000, 2000, False),
        case(2000, 2000, list(range(1999)), [(rng.randrange(2000), rng.randrange(2000)) for _ in range(2000)]),
    ]


def solve(text):
    lines = text.split("\n")
    n, q = map(int, lines[0].split())
    parent = [-1] + (list(map(int, lines[1].split())) if n > 1 else [])
    depth = [0] * n
    for i in range(1, n):
        depth[i] = depth[parent[i]] + 1
    out = []
    for line in lines[2:2 + q]:
        u, v = map(int, line.split())
        while depth[u] > depth[v]:
            u = parent[u]
        while depth[v] > depth[u]:
            v = parent[v]
        while u != v:
            u, v = parent[u], parent[v]
        out.append(str(u))
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
