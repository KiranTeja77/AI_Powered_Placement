import sys

META = dict(
    key="reverse-words", title="Reverse the words", difficulty="easy", topics=["strings"],
    similar="https://leetcode.com/problems/reverse-words-in-a-string/",
    constraints=["1 <= length of the line <= 100000", "the line has at least one word"],
    statement="""
A noticeboard shows a sentence, but the words must be read from the last to the first. The words may be
separated by more than one space, and the line may start or end with spaces.

**Input**
One line of text.

**Output**
Print the words in reverse order, separated by exactly one space, with no space at the start or the end.
""",
)

SAMPLES = [
    ("the quick brown fox\n", "Four words, printed from the last to the first."),
    ("  hello   world  \n", "Extra spaces are dropped: the output is `world hello`."),
]


def hidden(rng):
    words = ["alpha", "beta", "gamma", "delta", "x", "yz", "queue", "stack", "tree", "graph", "heap", "a1", "b2"]
    tests = ["word\n", "  word\n", "word   \n", "a b\n", "one two three four five six\n", "   a    b    c   \n"]
    for n in (20, 500, 4000):
        line = "".join(rng.choice(words) + " " * rng.randint(1, 3) for _ in range(n)).rstrip()
        tests.append(" " * rng.randint(0, 2) + line + " " * rng.randint(0, 2) + "\n")
    return tests


def solve(text):
    return " ".join(reversed(text.split())) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
