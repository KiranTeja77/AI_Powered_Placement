import sys

META = dict(
    key="search-tree-check", title="Is it a search tree?", difficulty="medium", topics=["trees"],
    similar="https://leetcode.com/problems/validate-binary-search-tree/",
    constraints=["1 <= n <= 900", "nodes are numbered 0 to n-1, node 0 is the root", "-1000000000 <= value <= 1000000000"],
    statement="""
A binary tree is a **search tree** when, for every node, all values in its left subtree are **smaller** than the
node's value and all values in its right subtree are **larger**. Equal values are not allowed on either side.

Checking only a node against its own two children is not enough: the rule covers the whole subtree.

**Input**
The first line has `n`. Then `n` lines follow. Line `i` (counting from 0) has three integers: the value of node `i`,
its left child and its right child. A missing child is `-1`.

**Output**
Print `valid` if the tree is a search tree, otherwise `invalid`.
""",
)

SAMPLES = [
    ("3\n8 1 2\n4 -1 -1\n12 -1 -1\n", "4 is left of 8 and 12 is right of 8."),
    ("5\n10 1 2\n5 -1 -1\n15 3 4\n6 -1 -1\n20 -1 -1\n", "6 is in the right subtree of 10 but is smaller than 10, so the tree is invalid."),
]


def bst(rng, n, lean, corrupt):
    """A search tree of n nodes; with corrupt=True one value is moved out of place."""
    values = sorted(rng.sample(range(-10**9, 10**9), n))
    left = [-1] * n
    right = [-1] * n
    root = [None]

    def insert(key, index):
        if root[0] is None:
            root[0] = index
            return
        cur = root[0]
        while True:
            if key < values_by_node[cur]:
                if left[cur] == -1:
                    left[cur] = index
                    return
                cur = left[cur]
            else:
                if right[cur] == -1:
                    right[cur] = index
                    return
                cur = right[cur]

    order = values[:] if lean else rng.sample(values, n)
    values_by_node = {}
    # node 0 must be the root, so the first inserted key takes index 0
    for index, key in enumerate(order):
        values_by_node[index] = key
        insert(key, index)
    vals = [values_by_node[i] for i in range(n)]
    if corrupt and n > 2:
        a, b = rng.sample(range(n), 2)
        vals[a], vals[b] = vals[b], vals[a]
    return f"{n}\n" + "".join(f"{vals[i]} {left[i]} {right[i]}\n" for i in range(n))


def hidden(rng):
    return [
        "1\n5 -1 -1\n", "2\n5 1 -1\n5 -1 -1\n", "2\n5 -1 1\n5 -1 -1\n", "2\n5 1 -1\n3 -1 -1\n",
        "3\n5 1 2\n3 -1 -1\n9 -1 -1\n",
        bst(rng, 50, False, False), bst(rng, 50, False, True), bst(rng, 400, False, False), bst(rng, 400, False, True),
        bst(rng, 800, True, False), bst(rng, 800, True, True),
    ]


def solve(text):
    data = text.split()
    n = int(data[0])
    nodes = [tuple(map(int, data[1 + 3 * i:4 + 3 * i])) for i in range(n)]
    stack = [(0, -float("inf"), float("inf"))]
    while stack:
        v, low, high = stack.pop()
        value, l, r = nodes[v]
        if not low < value < high:
            return "invalid\n"
        if l != -1:
            stack.append((l, low, value))
        if r != -1:
            stack.append((r, value, high))
    return "valid\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
