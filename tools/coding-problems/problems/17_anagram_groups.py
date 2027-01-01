import sys
from collections import Counter

META = dict(
    key="anagram-groups", title="Groups of anagrams", difficulty="medium", topics=["hashing", "strings"],
    similar="https://leetcode.com/problems/group-anagrams/",
    constraints=["1 <= n <= 20000", "each word has 1 to 20 lower-case English letters"],
    statement="""
Two words are **anagrams** if one can be made by rearranging the letters of the other. Sort a list of words into
groups so that every word in a group is an anagram of the others.

**Input**
The first line has `n`. The next `n` lines each have one word.

**Output**
Print two integers on one line: the number of groups, and the size of the biggest group.
""",
)

SAMPLES = [
    ("6\nlisten\nsilent\nenlist\ngoogle\nbanana\nbananas\n", "{listen, silent, enlist}, {google}, {banana} and {bananas}: 4 groups, the biggest has 3 words."),
    ("2\nab\nba\n", "One group of two."),
]


def hidden(rng):
    def case(words):
        return f"{len(words)}\n" + "\n".join(words) + "\n"

    def word(alphabet, length):
        return "".join(rng.choice(alphabet) for _ in range(length))

    def scramble(w):
        chars = list(w)
        rng.shuffle(chars)
        return "".join(chars)

    tests = [case(["a"]), case(["a", "a"]), case(["ab", "ba", "ab"]), case(["abc", "abd", "acb", "bca"]),
             case(["aab", "aba", "baa", "abb"])]
    base = [word("abcdefghij", rng.randint(1, 8)) for _ in range(30)]
    tests.append(case([scramble(rng.choice(base)) for _ in range(500)]))
    tests.append(case([word("abc", rng.randint(1, 6)) for _ in range(1200)]))
    tests.append(case([word("abcdefghijklmnopqrstuvwxyz", 10) for _ in range(2000)]))
    big = [word("abcdefghijklmnopqrst", 20) for _ in range(40)]
    tests.append(case([scramble(rng.choice(big)) for _ in range(2400)]))
    return tests


def solve(text):
    data = text.split()
    n = int(data[0])
    groups = Counter("".join(sorted(w)) for w in data[1:1 + n])
    return f"{len(groups)} {max(groups.values())}\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
