import sys

META = dict(
    key="longest-unique-run", title="Longest run without a repeat", difficulty="medium",
    topics=["strings", "two-pointers"],
    similar="https://leetcode.com/problems/longest-substring-without-repeating-characters/",
    constraints=["1 <= length <= 100000", "the text has no spaces; any printable characters"],
    statement="""
A password check looks for the longest stretch of **consecutive** characters in which no character appears twice.
Find the length of that stretch.

**Input**
One line of text without spaces.

**Output**
Print the length of the longest stretch with all different characters.
""",
)

SAMPLES = [
    ("abcabcbb\n", "`abc` is the longest stretch without a repeat, so the answer is 3."),
    ("pwwkew\n", "`wke` has 3 different characters; `pwke` is not consecutive."),
]


def hidden(rng):
    tests = ["a\n", "aaaa\n", "abcdef\n", "abba\n", "dvdf\n", "tmmzuxt\n", "!@#!@#$\n"]
    tests.append("".join(rng.choice("ab") for _ in range(40000)) + "\n")
    tests.append("".join(rng.choice("abcdefghijklmnopqrstuvwxyz") for _ in range(40000)) + "\n")
    tests.append("".join(chr(33 + (i % 90)) for i in range(40000)) + "\n")
    tests.append("".join(rng.choice("abcdefghij") for _ in range(40000)) + "\n")
    return tests


def solve(text):
    s = text.strip()
    last = {}
    start = best = 0
    for i, ch in enumerate(s):
        if ch in last and last[ch] >= start:
            start = last[ch] + 1
        last[ch] = i
        best = max(best, i - start + 1)
    return str(best) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
