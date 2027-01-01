import sys

META = dict(
    key="edit-distance", title="Fewest edits between two words", difficulty="hard", topics=["dp", "strings"],
    similar="https://leetcode.com/problems/edit-distance/",
    constraints=["1 <= length of each word <= 700", "lower-case English letters only"],
    statement="""
A spell checker turns one word into another using single-letter edits. One edit is one of:

- insert a letter anywhere,
- delete a letter,
- replace a letter with a different one.

Find the smallest number of edits that turns the first word into the second.

**Input**
The first line has the first word. The second line has the second word.

**Output**
Print the smallest number of edits.
""",
)

SAMPLES = [
    ("kitten\nsitting\n", "Replace k with s, replace e with i, and insert g: 3 edits."),
    ("abc\nabc\n", "The words are already the same."),
]


def hidden(rng):
    def word(n, alphabet="abcdefghijklmnopqrstuvwxyz"):
        return "".join(rng.choice(alphabet) for _ in range(n))

    def mutate(w, edits):
        chars = list(w)
        for _ in range(edits):
            k = rng.choice("ird")
            i = rng.randrange(len(chars) + 1)
            if k == "i":
                chars.insert(i, rng.choice("abcdefghij"))
            elif k == "d" and chars:
                chars.pop(min(i, len(chars) - 1))
            elif chars:
                chars[min(i, len(chars) - 1)] = rng.choice("abcdefghij")
        return "".join(chars) or "a"

    base = word(300, "abcdefghij")
    return [
        "a\nb\n", "a\na\n", "ab\nba\n", "abc\nx\n", "x\nabc\n", "intention\nexecution\n", "horse\nros\n",
        f"{word(60)}\n{word(70)}\n", f"{base}\n{mutate(base, 25)}\n", f"{word(700, 'ab')}\n{word(700, 'ab')}\n",
        f"{word(700)}\n{word(650)}\n", f"{'a' * 700}\n{'b' * 700}\n",
    ]


def solve(text):
    a, b = text.split()[:2]
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i] + [0] * len(b)
        for j, cb in enumerate(b, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb))
        prev = cur
    return str(prev[-1]) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
