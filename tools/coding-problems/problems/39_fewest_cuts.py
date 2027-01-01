import sys

META = dict(
    key="fewest-cuts", title="Fewest cuts into palindromes", difficulty="hard", topics=["dp", "strings"],
    similar="https://leetcode.com/problems/palindrome-partitioning-ii/",
    constraints=["1 <= length <= 900", "lower-case English letters only"],
    statement="""
Cut a word into pieces, using as few cuts as possible, so that **every piece is a palindrome** (reads the same
forwards and backwards). A word that is already a palindrome needs no cut. Single letters are palindromes.

**Input**
One word.

**Output**
Print the smallest number of cuts.
""",
)

SAMPLES = [
    ("aabba\n", "One cut after the first letter gives `a` and `abba`, and both are palindromes."),
    ("abcd\n", "Every letter alone: 3 cuts."),
]


def hidden(rng):
    def word(n, alphabet):
        return "".join(rng.choice(alphabet) for _ in range(n))

    half = word(400, "abc")
    return [
        "a\n", "aa\n", "ab\n", "aba\n", "abcba\n", "abacdc\n", "noonabbad\n", f"{half}{half[::-1]}\n",
        f"{word(900, 'ab')}\n", f"{word(900, 'abcdefghijklmnopqrstuvwxyz')}\n", f"{'a' * 899}b\n", f"{'ab' * 450}\n",
    ]


def solve(text):
    s = text.split()[0]
    n = len(s)
    pal = [[False] * n for _ in range(n)]
    cuts = list(range(n))
    for end in range(n):
        best = end
        for start in range(end + 1):
            if s[start] == s[end] and (end - start < 2 or pal[start + 1][end - 1]):
                pal[start][end] = True
                best = 0 if start == 0 else min(best, cuts[start - 1] + 1)
        cuts[end] = best
    return str(cuts[-1]) + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
