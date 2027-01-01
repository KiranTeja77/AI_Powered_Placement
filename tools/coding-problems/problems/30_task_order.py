import heapq
import sys

META = dict(
    key="task-order", title="Order the tasks", difficulty="medium", topics=["graphs"],
    similar="https://leetcode.com/problems/course-schedule-ii/",
    constraints=["1 <= n <= 20000", "0 <= m <= 50000", "tasks are numbered 1 to n"],
    statement="""
A project has `n` tasks numbered 1 to `n`. Some tasks must be finished before others can start: a rule `a b` means
task `a` has to be done before task `b`. When several tasks are ready at the same time, the team always picks the
one with the **smallest number**.

**Input**
The first line has `n` and `m`. Then `m` lines follow, each with a rule `a b`.

**Output**
Print the order in which the tasks are done, separated by spaces. If the rules contradict each other so that no
order exists, print `impossible`.
""",
)

SAMPLES = [
    ("4 3\n1 3\n2 3\n3 4\n", "Tasks 1 and 2 are ready first; the smallest is 1, then 2, then 3 and 4."),
    ("3 3\n1 2\n2 3\n3 1\n", "Each task waits for another, so no order exists."),
]


def hidden(rng):
    def case(n, edges):
        return f"{n} {len(edges)}\n" + "".join(f"{a} {b}\n" for a, b in edges)

    def dag(n, m):
        perm = list(range(1, n + 1))
        rng.shuffle(perm)
        edges = set()
        while len(edges) < m:
            i, j = sorted(rng.sample(range(n), 2))
            edges.add((perm[i], perm[j]))
        return sorted(edges)

    edges = dag(2600, 6000)
    cyclic_small = dag(2600, 6000)
    cyclic_small.append((cyclic_small[0][1], cyclic_small[0][0]))
    return [
        case(1, []), case(3, []), case(2, [(2, 1)]), case(2, [(1, 2), (2, 1)]), case(5, [(5, 1), (4, 2), (3, 3)]),
        case(6, [(6, 5), (5, 4), (4, 3), (3, 2), (2, 1)]), case(10, dag(10, 15)), case(200, dag(200, 500)),
        case(2600, edges), case(2600, cyclic_small),
    ]


def solve(text):
    data = text.split()
    n, m = int(data[0]), int(data[1])
    out_edges = [[] for _ in range(n + 1)]
    waiting = [0] * (n + 1)
    for i in range(m):
        a, b = int(data[2 + 2 * i]), int(data[3 + 2 * i])
        out_edges[a].append(b)
        waiting[b] += 1
    ready = [v for v in range(1, n + 1) if waiting[v] == 0]
    heapq.heapify(ready)
    order = []
    while ready:
        v = heapq.heappop(ready)
        order.append(v)
        for w in out_edges[v]:
            waiting[w] -= 1
            if waiting[w] == 0:
                heapq.heappush(ready, w)
    return (" ".join(map(str, order)) if len(order) == n else "impossible") + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
