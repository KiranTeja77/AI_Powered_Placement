import sys
from collections import Counter

META = dict(
    key="first-unique-char", title="First letter that appears once", difficulty="easy",
    topics=["hashing", "strings"],
    similar="https://leetcode.com/problems/first-unique-character-in-a-string/",
    constraints=["1 <= length <= 100000", "the word has only lower-case English letters"],
    statement="""
In a word, find the first letter that occurs exactly one time in the whole word.

**Input**
One word.

**Output**
Print the position of that letter, counting from 0. If every letter appears more than once, print `-1`.
""",
)

SAMPLES = [
    ("racecar\n", "`r`, `a` and `c` each appear twice, so `e` at position 3 is the first letter that appears once."),
    ("abab\n", "Every letter repeats, so the answer is -1."),
    ("schoolbus\n", "`s` repeats at the end, but `c` at position 1 appears only once."),
]


def hidden(rng):
    tests = ["a\n", "aa\n", "ab\n", "baab\n", "abcabcd\n", "zzzzzzzzzy\n", "yzzzzzzzzz\n", "aabbccddeeffg\n"]
    tests.append("".join(rng.choice("abcdefghijklm") for _ in range(40000)) + "\n")
    base = "".join(rng.choice("abcdefghijklmnopqrstuvwxyz") for _ in range(12000))
    tests.append(base + base + "\n")
    return tests


def solve(text):
    word = text.strip()
    counts = Counter(word)
    for i, ch in enumerate(word):
        if counts[ch] == 1:
            return str(i) + "\n"
    return "-1\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
