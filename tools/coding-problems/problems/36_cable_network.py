import sys

META = dict(
    key="cable-network", title="Cheapest cable network", difficulty="hard", topics=["graphs", "greedy"],
    similar="https://leetcode.com/problems/min-cost-to-connect-all-points/",
    constraints=["1 <= n <= 20000", "0 <= m <= 50000", "1 <= cost <= 1000000"],
    statement="""
A college wants to connect `n` buildings with cables so that any building can reach any other, possibly through
other buildings. There are `m` possible cables, each joining two buildings and having a cost. Choose cables so
that all buildings are connected and the **total cost is as small as possible**.

**Input**
The first line has `n` and `m`. Then `m` lines follow, each with two buildings `u` and `v` (numbered 1 to n) and the
cost of the cable between them.

**Output**
Print the smallest total cost. If the buildings cannot all be connected with the cables on offer, print `-1`.
""",
)

SAMPLES = [
    ("4 5\n1 2 3\n2 3 1\n3 4 4\n1 4 2\n1 3 5\n", "Use 2-3 (1), 1-4 (2) and 1-2 (3): total 6."),
    ("3 1\n1 2 5\n", "Building 3 has no cable at all."),
]


def hidden(rng):
    def case(n, edges):
        return f"{n} {len(edges)}\n" + "".join(f"{u} {v} {w}\n" for u, v, w in edges)

    def connected(n, extra, top):
        edges = [(rng.randint(1, i - 1), i, rng.randint(1, top)) for i in range(2, n + 1)]
        for _ in range(extra):
            u, v = rng.sample(range(1, n + 1), 2)
            edges.append((u, v, rng.randint(1, top)))
        rng.shuffle(edges)
        return edges

    split = connected(400, 600, 1000) + [(u + 400, v + 400, w) for u, v, w in connected(400, 600, 1000)]
    return [
        case(1, []), case(2, []), case(2, [(1, 2, 7), (1, 2, 3)]), case(3, [(1, 2, 1), (2, 3, 1), (1, 3, 1)]),
        case(5, [(1, 2, 9), (3, 4, 9)]), case(20, connected(20, 30, 50)), case(300, connected(300, 900, 100)),
        case(800, split), case(1400, connected(1400, 2200, 10**6)), case(1400, connected(1400, 2200, 5)),
        case(2200, connected(2200, 1300, 10**6)),
    ]


def solve(text):
    data = text.split()
    n, m = int(data[0]), int(data[1])
    edges = sorted((int(data[4 + 3 * i]), int(data[2 + 3 * i]), int(data[3 + 3 * i])) for i in range(m))
    parent = list(range(n + 1))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    total = used = 0
    for w, u, v in edges:
        ru, rv = find(u), find(v)
        if ru != rv:
            parent[ru] = rv
            total += w
            used += 1
    return str(total if used == n - 1 else -1) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
