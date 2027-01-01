import sys

META = dict(
    key="balanced-brackets", title="Balanced brackets", difficulty="easy", topics=["stack"],
    similar="https://leetcode.com/problems/valid-parentheses/",
    constraints=["0 <= length <= 100000", "the line has only ( ) [ ] { }"],
    statement="""
A line of code is made only of round, square and curly brackets. It is **balanced** when every opening bracket is
closed by the same kind of bracket, in the right order, and nothing is left open.

**Input**
One line of brackets. The line can be empty.

**Output**
Print `balanced` or `not balanced`. An empty line is balanced.
""",
)

SAMPLES = [
    ("{[()]}\n", "Every bracket is closed in the reverse order it was opened."),
    ("([)]\n", "The square bracket is closed before the round bracket inside it, so it is not balanced."),
]


def hidden(rng):
    def nested(depth):
        pairs = ["()", "[]", "{}"]
        out = []
        for _ in range(depth):
            out.append(rng.choice(pairs))
        return "".join(p[0] for p in out) + "".join(p[1] for p in reversed(out))

    tests = ["\n", "(\n", ")\n", "()[]{}\n", "(((\n", ")))\n", "((()))(\n", "[{()}](){}\n"]
    tests.append(nested(12000) + "\n")
    tests.append(nested(12000)[:-1] + "\n")
    tests.append(nested(10000)[:10000] + "]" + nested(10000)[10001:] + "\n")
    return tests


def solve(text):
    match = {")": "(", "]": "[", "}": "{"}
    stack = []
    for ch in text.strip():
        if ch in "([{":
            stack.append(ch)
        elif not stack or stack.pop() != match[ch]:
            return "not balanced\n"
    return ("not balanced" if stack else "balanced") + "\n"


if __name__ == "__main__":
    sys.stdout.write(solve(sys.stdin.read()))
