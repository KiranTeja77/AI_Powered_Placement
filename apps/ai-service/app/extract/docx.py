"""Word documents: paragraphs and tables in reading order, header text first, text boxes last."""

import io
import re
import zipfile

from docx import Document
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph

from app.config import MAX_UPLOAD_PAGES
from app.extract.clean import clean_line
from app.extract.errors import ExtractError
from app.extract.types import PageResult

_PAGES = re.compile(rb"<Pages>(\d+)</Pages>")


def extract_docx(data: bytes) -> list[PageResult]:
    _check_pages(data)
    try:
        document = Document(io.BytesIO(data))
    except Exception as exc:  # python-docx raises several unrelated types on bad packages
        raise ExtractError("unreadable", "This document could not be read.") from exc

    lines: list[str] = []
    for section in document.sections:
        for paragraph in section.header.paragraphs:
            lines.append(paragraph.text)
    body = document.element.body
    for child in body.iterchildren():
        if child.tag == qn("w:p"):
            lines.append(_paragraph_text(Paragraph(child, document)))
        elif child.tag == qn("w:tbl"):
            lines.extend(_table_lines(Table(child, document)))
    seen = set(lines)
    for box in body.iter(qn("w:txbxContent")):
        for p in box.iter(qn("w:p")):
            text = _paragraph_text(Paragraph(p, document))
            if text.strip() and text not in seen:  # a text box is stored twice (Choice, Fallback)
                seen.add(text)
                lines.append(text)
    text = "\n".join(clean_line(line) for line in lines)
    return [PageResult(page=1, method="docx", text=text)]


def _paragraph_text(paragraph: Paragraph) -> str:
    text = paragraph.text
    if not text.strip():
        return ""
    properties = paragraph._p.pPr
    listed = properties is not None and properties.numPr is not None
    style = paragraph.style.name if paragraph.style is not None else ""
    if (listed or str(style).lower().startswith("list")) and not text.lstrip().startswith("•"):
        return "• " + text
    return text


def _table_lines(table: Table) -> list[str]:
    lines: list[str] = []
    for row in table.rows:
        seen_cells: set[int] = set()
        for cell in row.cells:
            if id(cell._tc) in seen_cells:  # a merged cell is returned once per column it spans
                continue
            seen_cells.add(id(cell._tc))
            for paragraph in cell.paragraphs:
                lines.append(_paragraph_text(paragraph))
            for nested in cell.tables:
                lines.extend(_table_lines(nested))
    return lines


def _check_pages(data: bytes) -> None:
    """Word records the page count when it saves. When it is missing the limit cannot be checked."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            if "docProps/app.xml" not in zf.namelist():
                return
            match = _PAGES.search(zf.read("docProps/app.xml"))
    except zipfile.BadZipFile:
        return
    if match and int(match.group(1)) > MAX_UPLOAD_PAGES:
        raise ExtractError(
            "too_many_pages",
            f"This document has {int(match.group(1))} pages. "
            f"Upload a resume of at most {MAX_UPLOAD_PAGES} pages.",
        )
