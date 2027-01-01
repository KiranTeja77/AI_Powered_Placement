import sys

META = dict(
    key="clean-palindrome", title="Palindrome, ignoring punctuation", difficulty="easy",
    topics=["strings", "two-pointers"],
    similar="https://leetcode.com/problems/valid-palindrome/",
    constraints=["1 <= length of the line <= 100000", "the line may hold letters, digits, spaces and punctuation"],
    statement="""
A phrase is a palindrome if it reads the same forwards and backwards once you look only at its letters and
digits and treat capital and small letters as the same.

**Input**
One line of text.

**Output**
Print `yes` if the phrase is a palindrome, otherwise `no`. A line with no letters or digits counts as a
palindrome.
""",
)

SAMPLES = [
    ("Never odd or even!\n", "Keeping only letters gives `neveroddoreven`, which reads the same backwards."),
    ("Hello, World\n", "`helloworld` reads differently backwards, so the answer is no."),
]


def hidden(rng):
    tests = ["a\n", ".,!\n", "No 'x' in Nixon\n", "0P\n", "12321\n", "Was it a car or a cat I saw?\n",
             "ab\n", "Madam, I'm Adam\n"]
    half = "".join(rng.choice("abcdefgh0123 ,.") for _ in range(12000))
    tests.append(half + "x" + half[::-1] + "\n")
    tests.append(half + "y" + half[::-1][:-1] + "z\n")
    return tests


def solve(text):
    cleaned = [c.lower() for c in text if c.isalnum()]
    return ("yes" if cleaned == cleaned[::-1] else "no") + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
