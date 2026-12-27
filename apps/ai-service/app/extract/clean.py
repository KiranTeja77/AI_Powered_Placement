"""Plain-text tidying shared by every extractor. Line contents are only stripped, so a line that is
reported as low-confidence is found unchanged in the final text."""

import re
import unicodedata

_ZERO_WIDTH = dict.fromkeys(map(ord, "\u200b\u200c\u200d\u2060\ufeff"))
_SPACES = re.compile(r"[ \t\u00a0\u2000-\u200a\u202f\u205f\u3000]+")
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def clean_line(line: str) -> str:
    line = unicodedata.normalize("NFKC", line).translate(_ZERO_WIDTH)
    line = _CONTROL.sub("", line)
    return _SPACES.sub(" ", line).strip()


def clean_lines(lines: list[str]) -> list[str]:
    return [clean_line(line) for line in lines]


def join_pages(pages: list[str]) -> str:
    text = "\n\n".join(p for p in pages if p.strip())
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    return re.sub(r"\n{3,}", "\n\n", text).strip()
