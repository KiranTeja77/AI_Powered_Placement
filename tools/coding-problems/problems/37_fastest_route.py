import heapq
import sys

META = dict(
    key="fastest-route", title="Fastest route between cities", difficulty="hard", topics=["graphs"],
    similar="https://leetcode.com/problems/network-delay-time/",
    constraints=["2 <= n <= 20000", "0 <= m <= 60000", "1 <= time <= 1000000000"],
    statement="""
A bus company runs `m` one-way routes between `n` cities numbered 1 to `n`. Each route goes from one city to another
and takes a given number of minutes. You start in city 1 and want to reach city `n` as quickly as possible,
changing buses as often as you like.

**Input**
The first line has `n` and `m`. Then `m` lines follow, each with the starting city, the ending city and the minutes.

**Output**
Print the smallest total number of minutes from city 1 to city `n`, or `-1` if it cannot be reached. Totals can be
larger than what fits in 32 bits.
""",
)

SAMPLES = [
    ("4 5\n1 2 10\n1 3 3\n3 2 4\n2 4 5\n3 4 20\n", "1 to 3 (3), 3 to 2 (4), 2 to 4 (5): 12 minutes, better than 1 to 3 to 4 (23)."),
    ("3 2\n2 1 4\n2 3 4\n", "Routes only leave city 2, so city 3 cannot be reached from city 1."),
]


def hidden(rng):
    def case(n, edges):
        return f"{n} {len(edges)}\n" + "".join(f"{u} {v} {w}\n" for u, v, w in edges)

    def random_routes(n, m, top):
        edges = [(i, i + 1, rng.randint(1, top)) for i in range(1, n) if rng.random() < 0.9]
        while len(edges) < m:
            u, v = rng.sample(range(1, n + 1), 2)
            edges.append((u, v, rng.randint(1, top)))
        rng.shuffle(edges)
        return edges

    return [
        case(2, []), case(2, [(1, 2, 9)]), case(2, [(2, 1, 9)]), case(3, [(1, 2, 10**9), (2, 3, 10**9)]),
        case(4, [(1, 2, 1), (1, 2, 5), (2, 4, 1), (1, 4, 3)]), case(10, random_routes(10, 25, 20)),
        case(500, random_routes(500, 3000, 1000)), case(1300, random_routes(1300, 2800, 10**9)),
        case(1500, random_routes(1500, 3000, 10**9)), case(2500, [(i, i + 1, 10**9) for i in range(1, 2500)]),
        case(2500, [(i, i + 1, 1) for i in range(1, 2499)]),
    ]


def solve(text):
    data = text.split()
    n, m = int(data[0]), int(data[1])
    graph = [[] for _ in range(n + 1)]
    for i in range(m):
        u, v, w = int(data[2 + 3 * i]), int(data[3 + 3 * i]), int(data[4 + 3 * i])
        graph[u].append((v, w))
    dist = [None] * (n + 1)
    heap = [(0, 1)]
    while heap:
        d, u = heapq.heappop(heap)
        if dist[u] is not None:
            continue
        dist[u] = d
        for v, w in graph[u]:
            if dist[v] is None:
                heapq.heappush(heap, (d + w, v))
    return str(dist[n] if dist[n] is not None else -1) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
