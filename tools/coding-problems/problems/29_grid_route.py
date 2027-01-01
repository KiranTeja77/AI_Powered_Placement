import sys
from collections import deque

META = dict(
    key="grid-route", title="Shortest route across a grid", difficulty="medium", topics=["graphs"],
    similar="https://leetcode.com/problems/shortest-path-in-binary-matrix/",
    constraints=["1 <= rows, columns <= 300", "the grid has exactly one S and one T"],
    statement="""
A delivery robot moves on a grid. `S` is its start, `T` is the target, `.` is open floor and `#` is a wall. In one
step it moves to a neighbouring cell **up, down, left or right**, never into a wall and never off the grid.

**Input**
The first line has the number of rows `r` and columns `c`. Then `r` lines follow, each with `c` characters.

**Output**
Print the smallest number of steps from `S` to `T`, or `-1` if the robot cannot get there.
""",
)

SAMPLES = [
    ("3 4\nS..#\n.#..\n...T\n", "Down, down, then right three times: 5 steps."),
    ("2 3\nS#T\n.#.\n", "A wall column blocks the way."),
]


def hidden(rng):
    def case(rows):
        return f"{len(rows)} {len(rows[0])}\n" + "\n".join(rows) + "\n"

    def random_grid(r, c, p):
        cells = [["#" if rng.random() < p else "." for _ in range(c)] for _ in range(r)]
        cells[0][0] = "S"
        cells[r - 1][c - 1] = "T"
        return case(["".join(row) for row in cells])

    snake = []
    for i in range(60):
        row = ["."] * 60
        if i % 2 == 1:
            row[59 if (i // 2) % 2 == 0 else 0] = "."
            row = ["#"] * 60
            row[59 if (i // 2) % 2 == 0 else 0] = "."
        snake.append("".join(row))
    snake[0] = "S" + snake[0][1:]
    snake[-1] = snake[-1][:-1] + "T"
    return [
        case(["ST"]), case(["S#T"]), case(["S", "T"]), case(["S.", ".T"]), case(["S#", "#T"]),
        random_grid(10, 10, 0.2), random_grid(10, 10, 0.45), random_grid(60, 60, 0.3), random_grid(150, 150, 0.25),
        random_grid(200, 200, 0.2), case(snake),
    ]


def solve(text):
    lines = text.split()
    r, c = int(lines[0]), int(lines[1])
    grid = lines[2:2 + r]
    start = target = None
    for i in range(r):
        for j in range(c):
            if grid[i][j] == "S":
                start = (i, j)
            elif grid[i][j] == "T":
                target = (i, j)
    dist = {start: 0}
    queue = deque([start])
    while queue:
        x, y = queue.popleft()
        if (x, y) == target:
            return str(dist[(x, y)]) + "\n"
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < r and 0 <= ny < c and grid[nx][ny] != "#" and (nx, ny) not in dist:
                dist[(nx, ny)] = dist[(x, y)] + 1
                queue.append((nx, ny))
    return "-1\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
