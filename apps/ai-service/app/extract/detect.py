"""File type from the first bytes, never from the file name or the declared content type."""

import io
import zipfile
from typing import Literal

from app.config import MAX_DOCX_UNCOMPRESSED_BYTES
from app.extract.errors import ExtractError

FileType = Literal["pdf", "docx", "png", "jpeg", "webp"]

_PNG = b"\x89PNG\r\n\x1a\n"


def detect_kind(data: bytes) -> FileType:
    """One of pdf, docx, png, jpeg, webp. Anything else is refused."""
    if data.startswith(b"%PDF-"):
        return "pdf"
    if data.startswith(_PNG):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data.startswith(b"PK\x03\x04"):
        return _zip_kind(data)
    raise ExtractError(
        "unsupported_type", "Upload a PDF, a Word (.docx) file or an image (PNG, JPG, WEBP).", 415
    )


def _zip_kind(data: bytes) -> FileType:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            names = set(zf.namelist())
            total = sum(info.file_size for info in zf.infolist())
    except zipfile.BadZipFile as exc:
        raise ExtractError("unreadable", "This file could not be read.") from exc
    if "word/document.xml" not in names or "[Content_Types].xml" not in names:
        raise ExtractError(
            "unsupported_type",
            "Upload a PDF, a Word (.docx) file or an image (PNG, JPG, WEBP).",
            415,
        )
    if total > MAX_DOCX_UNCOMPRESSED_BYTES:
        raise ExtractError("too_large", "This document is too large to read.", 413)
    return "docx"
