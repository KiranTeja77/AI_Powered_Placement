import sys

META = dict(
    key="count-islands", title="Count the islands", difficulty="medium", topics=["graphs"],
    similar="https://leetcode.com/problems/number-of-islands/",
    constraints=["1 <= rows, columns <= 300", "each cell is 0 (water) or 1 (land)"],
    statement="""
A satellite picture is a grid of cells, each water (`0`) or land (`1`). An **island** is a group of land cells that
touch each other **up, down, left or right**. Touching only at a corner does not join two cells.

**Input**
The first line has the number of rows `r` and columns `c`. Then `r` lines follow, each with `c` characters, `0` or
`1`, with no spaces.

**Output**
Print the number of islands.
""",
)

SAMPLES = [
    ("4 5\n11000\n11000\n00100\n00011\n", "Three islands: the top-left block, the single cell in the middle, and the bottom-right pair."),
    ("2 2\n10\n01\n", "The two land cells only touch at a corner, so they are two islands."),
]


def hidden(rng):
    def case(rows):
        return f"{len(rows)} {len(rows[0])}\n" + "\n".join(rows) + "\n"

    def random_grid(r, c, p):
        return case(["".join("1" if rng.random() < p else "0" for _ in range(c)) for _ in range(r)])

    return [
        case(["0"]), case(["1"]), case(["111", "111"]), case(["010", "101", "010"]), case(["101", "010", "101"]),
        random_grid(10, 10, 0.5), random_grid(30, 40, 0.4), random_grid(100, 100, 0.55), random_grid(150, 150, 0.6),
        case(["1" * 200] * 200), case(["".join("1" if (i + j) % 2 == 0 else "0" for j in range(200)) for i in range(200)]),
        case(["".join("1" if j % 2 == 0 else "0" for j in range(300)) for _ in range(150)]),
    ]


def solve(text):
    lines = text.split()
    r, c = int(lines[0]), int(lines[1])
    grid = [list(row) for row in lines[2:2 + r]]
    count = 0
    for i in range(r):
        for j in range(c):
            if grid[i][j] == "1":
                count += 1
                grid[i][j] = "0"
                stack = [(i, j)]
                while stack:
                    x, y = stack.pop()
                    for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                        if 0 <= nx < r and 0 <= ny < c and grid[nx][ny] == "1":
                            grid[nx][ny] = "0"
                            stack.append((nx, ny))
    return str(count) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
