import random
import sys

META = dict(
    key="tree-height", title="Height of a tree", difficulty="easy", topics=["trees"],
    similar="https://leetcode.com/problems/maximum-depth-of-binary-tree/",
    constraints=["1 <= n <= 900", "nodes are numbered 0 to n-1 and node 0 is the root"],
    statement="""
A family tree is stored as a binary tree: every person has at most two children. The **height** of the tree is
the number of people on the longest path that starts at the root and goes down to a person with no children.

**Input**
The first line has `n`, the number of nodes. Then `n` lines follow. Line `i` (counting from 0) has two integers,
the left child and the right child of node `i`, or `-1` where there is no child.

**Output**
Print the height of the tree.
""",
)

SAMPLES = [
    ("3\n1 2\n-1 -1\n-1 -1\n", "The root has two leaf children, so the longest path has 2 people."),
    ("4\n1 -1\n2 -1\n3 -1\n-1 -1\n", "A chain of four people has height 4."),
]


def tree(rng, n, lean):
    """A random binary tree on n nodes. `lean` near 1 makes a long thin tree."""
    left = [-1] * n
    right = [-1] * n
    open_slots = [(0, "l"), (0, "r")]
    for v in range(1, n):
        if rng.random() < lean and open_slots:
            i = len(open_slots) - 1
        else:
            i = rng.randrange(len(open_slots))
        parent, side = open_slots.pop(i)
        (left if side == "l" else right)[parent] = v
        open_slots += [(v, "l"), (v, "r")]
    return f"{n}\n" + "".join(f"{left[i]} {right[i]}\n" for i in range(n))


def hidden(rng):
    return [
        "1\n-1 -1\n", "2\n-1 1\n-1 -1\n", "2\n1 -1\n-1 -1\n",
        tree(rng, 7, 0.0), tree(rng, 50, 0.0), tree(rng, 50, 0.9), tree(rng, 300, 0.5),
        tree(rng, 900, 0.0), tree(rng, 900, 0.97), tree(rng, 850, 1.0),
    ]


def solve(text):
    data = text.split()
    n = int(data[0])
    kids = [(int(data[1 + 2 * i]), int(data[2 + 2 * i])) for i in range(n)]
    best = 0
    stack = [(0, 1)]
    while stack:
        node, depth = stack.pop()
        best = max(best, depth)
        for child in kids[node]:
            if child != -1:
                stack.append((child, depth + 1))
    return str(best) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
