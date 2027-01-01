import sys

META = dict(
    key="level-order", title="Print a tree level by level", difficulty="medium", topics=["trees"],
    similar="https://leetcode.com/problems/binary-tree-level-order-traversal/",
    constraints=["1 <= n <= 900", "nodes are numbered 0 to n-1, node 0 is the root", "-1000000 <= value <= 1000000"],
    statement="""
A binary tree stores a number in every node. Print the numbers one level at a time: first the root, then its
children from left to right, then the children of those, and so on.

**Input**
The first line has `n`. Then `n` lines follow. Line `i` (counting from 0) has three integers: the value of node `i`,
its left child and its right child. A missing child is `-1`.

**Output**
Print one line for each level, with the values of that level from left to right separated by spaces.
""",
)

SAMPLES = [
    ("5\n10 1 2\n20 3 -1\n30 -1 4\n40 -1 -1\n50 -1 -1\n", "Level 0 is 10, level 1 is 20 30, level 2 is 40 50."),
    ("1\n7 -1 -1\n", "A single node."),
]


def tree(rng, n, lean):
    left = [-1] * n
    right = [-1] * n
    slots = [(0, "l"), (0, "r")]
    for v in range(1, n):
        i = len(slots) - 1 if rng.random() < lean else rng.randrange(len(slots))
        parent, side = slots.pop(i)
        (left if side == "l" else right)[parent] = v
        slots += [(v, "l"), (v, "r")]
    values = [rng.randint(-1000000, 1000000) for _ in range(n)]
    return f"{n}\n" + "".join(f"{values[i]} {left[i]} {right[i]}\n" for i in range(n))


def hidden(rng):
    return [
        "2\n1 -1 1\n2 -1 -1\n", "2\n1 1 -1\n2 -1 -1\n", tree(rng, 3, 0), tree(rng, 15, 0), tree(rng, 100, 0.3),
        tree(rng, 400, 0), tree(rng, 900, 0.5), tree(rng, 850, 1.0), tree(rng, 900, 0.95), tree(rng, 63, 0),
    ]


def solve(text):
    data = text.split()
    n = int(data[0])
    nodes = [tuple(map(int, data[1 + 3 * i:4 + 3 * i])) for i in range(n)]
    level = [0]
    lines = []
    while level:
        lines.append(" ".join(str(nodes[v][0]) for v in level))
        nxt = []
        for v in level:
            for child in nodes[v][1:]:
                if child != -1:
                    nxt.append(child)
        level = nxt
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
