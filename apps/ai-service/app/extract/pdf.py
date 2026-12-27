"""PDF text: the text layer when there is one (two-column pages read column by column), OCR for
pages that are only a picture."""

import io
import logging
from dataclasses import dataclass
from typing import Any

import pdfplumber
import pypdfium2 as pdfium
from pdfminer.pdfdocument import PDFEncryptionError, PDFPasswordIncorrect

from app.config import MAX_UPLOAD_PAGES, MIN_PAGE_TEXT_CHARS, OCR_DPI
from app.extract.clean import clean_line
from app.extract.errors import ExtractError
from app.extract.ocr import ocr_page
from app.extract.types import PageResult

# pdfminer logs every token it reads at DEBUG level, and the tokens are the resume's text. Keep its
# loggers quiet whatever level the application is run at.
for _name in ("pdfminer", "pdfplumber"):
    logging.getLogger(_name).setLevel(logging.WARNING)

_ENCRYPTED = ExtractError(
    "encrypted_pdf", "This PDF is password protected. Save an unprotected copy and upload that."
)


@dataclass
class _Word:
    text: str
    x0: float
    x1: float
    top: float
    bottom: float


def extract_pdf(data: bytes) -> list[PageResult]:
    try:
        pdf = pdfplumber.open(io.BytesIO(data))
    except Exception as exc:
        cause = exc.args[0] if exc.args else None
        if isinstance(exc, PDFPasswordIncorrect | PDFEncryptionError) or isinstance(
            cause, PDFPasswordIncorrect | PDFEncryptionError
        ):
            raise _ENCRYPTED from exc
        raise ExtractError("unreadable", "This PDF could not be read.") from exc
    with pdf:
        if getattr(pdf.doc, "encryption", None) is not None:
            raise _ENCRYPTED
        count = len(pdf.pages)
        if count == 0:
            raise ExtractError("unreadable", "This PDF has no pages.")
        if count > MAX_UPLOAD_PAGES:
            raise ExtractError(
                "too_many_pages",
                f"This PDF has {count} pages. Upload a resume of at most {MAX_UPLOAD_PAGES} pages.",
            )
        results: list[PageResult] = []
        renderer: pdfium.PdfDocument | None = None
        for index, page in enumerate(pdf.pages):
            text, columns = page_text(page)
            if len(text.strip()) >= MIN_PAGE_TEXT_CHARS:
                note = "Two columns read in order." if columns else None
                results.append(PageResult(page=index + 1, method="text", text=text, note=note))
                continue
            if renderer is None:
                try:
                    renderer = pdfium.PdfDocument(data)
                except pdfium.PdfiumError as exc:
                    raise ExtractError("unreadable", "This PDF could not be read.") from exc
            image = renderer[index].render(scale=OCR_DPI / 72).to_pil()
            results.append(ocr_page(image, index + 1, "ocr"))
        return results


# ----------------------------------------------------------------------------- reading order


def page_text(page: Any) -> tuple[str, bool]:
    """The page's text, and whether it was laid out in two columns."""
    words = _words(page)
    if not words:
        return "", False
    lines = _group_lines(words)
    gutter = _find_gutter(lines, float(page.width))
    if gutter is None:
        return clean_text(page.extract_text() or ""), False
    return _two_column_text(lines, gutter), True


def clean_text(text: str) -> str:
    return "\n".join(clean_line(line) for line in text.splitlines())


def _words(page: Any) -> list[_Word]:
    raw = page.extract_words(x_tolerance=2, y_tolerance=3, keep_blank_chars=False)
    return [
        _Word(str(w["text"]), float(w["x0"]), float(w["x1"]), float(w["top"]), float(w["bottom"]))
        for w in raw
    ]


def _group_lines(words: list[_Word]) -> list[list[_Word]]:
    lines: list[list[_Word]] = []
    for word in sorted(words, key=lambda w: (w.top, w.x0)):
        if lines:
            ref = lines[-1][0]
            overlap = min(ref.bottom, word.bottom) - max(ref.top, word.top)
            if overlap > 0.5 * min(ref.bottom - ref.top, word.bottom - word.top):
                lines[-1].append(word)
                continue
        lines.append([word])
    return [sorted(line, key=lambda w: w.x0) for line in lines]


_STRIP = 6.0  # half-width of the gutter test strip, in points


def _crosses(line: list[_Word], gutter: float) -> bool:
    return any(w.x0 < gutter + _STRIP and w.x1 > gutter - _STRIP for w in line)


def _find_gutter(lines: list[list[_Word]], page_width: float) -> float | None:
    """The x position of an empty vertical strip that most lines leave free, or None.

    A real gutter is free on nearly every line, and many lines have words on both sides of it. In
    one column of ordinary prose that is not true, because some word always sits at any given x."""
    if len(lines) < 6:
        return None
    best: tuple[int, float] | None = None
    x = page_width * 0.35
    while x <= page_width * 0.65:
        crossing = sum(1 for line in lines if _crosses(line, x))
        if crossing <= 0.15 * len(lines):
            if best is None or crossing < best[0]:
                best = (crossing, x)
        x += 2.0
    if best is None:
        return None
    gutter = best[1]
    two_sided = 0
    for line in lines:
        if _crosses(line, gutter):
            continue
        if any(w.x1 <= gutter for w in line) and any(w.x0 >= gutter for w in line):
            two_sided += 1
    if two_sided < 4 or two_sided < 0.3 * len(lines):
        return None
    return gutter


def _two_column_text(lines: list[list[_Word]], gutter: float) -> str:
    out: list[str] = []
    left: list[str] = []
    right: list[str] = []

    def flush() -> None:
        out.extend(left)
        out.extend(right)
        left.clear()
        right.clear()

    for line in lines:
        if _crosses(line, gutter):
            flush()
            out.append(" ".join(w.text for w in line))
            continue
        left_words = [w.text for w in line if w.x1 <= gutter]
        right_words = [w.text for w in line if w.x0 >= gutter]
        if left_words:
            left.append(" ".join(left_words))
        if right_words:
            right.append(" ".join(right_words))
    flush()
    return clean_text("\n".join(out))
