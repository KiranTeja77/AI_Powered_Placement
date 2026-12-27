"""One entry point: bytes in, text and a description of how it was read out."""

from typing import Literal

from app.config import MAX_UPLOAD_BYTES
from app.extract.clean import join_pages
from app.extract.detect import FileType, detect_kind
from app.extract.docx import extract_docx
from app.extract.errors import ExtractError
from app.extract.image import extract_image
from app.extract.pdf import extract_pdf
from app.extract.types import Method, PageResult
from app.schemas import ExtractedPage, ExtractResponse, LowConfidenceLine


def extract_resume(data: bytes) -> ExtractResponse:
    if not data:
        raise ExtractError("empty_file", "The file is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ExtractError("too_large", "The file is larger than 5 MB.", 413)
    kind: FileType = detect_kind(data)
    pages: list[PageResult]
    if kind == "pdf":
        pages = extract_pdf(data)
    elif kind == "docx":
        pages = extract_docx(data)
    else:
        pages = extract_image(data)

    text = join_pages([p.text for p in pages])
    if not text:
        raise ExtractError(
            "no_text_found",
            "No text could be read from this file. Try a clearer copy, or paste the text instead.",
        )
    methods = {p.method for p in pages}
    overall: Method | Literal["mixed"] = pages[0].method if len(methods) == 1 else "mixed"
    scored = [p for p in pages if p.confidence is not None and p.ocr_words]
    words = sum(p.ocr_words for p in scored)
    confidence = (
        round(sum((p.confidence or 0.0) * p.ocr_words for p in scored) / words, 1)
        if words
        else None
    )
    return ExtractResponse(
        text=text,
        file_type=kind,
        method=overall,
        page_count=len(pages),
        ocr_confidence=confidence,
        pages=[
            ExtractedPage(
                page=p.page,
                method=p.method,
                characters=len(p.text),
                confidence=p.confidence,
                note=p.note,
            )
            for p in pages
        ],
        low_confidence_lines=[
            LowConfidenceLine(page=p.page, text=line.text, confidence=line.confidence)
            for p in pages
            for line in p.low_lines
        ],
    )
