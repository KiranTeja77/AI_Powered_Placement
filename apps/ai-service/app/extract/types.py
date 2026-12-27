from dataclasses import dataclass, field
from typing import Literal

Method = Literal["text", "ocr", "docx", "image"]


@dataclass
class LowLine:
    text: str
    confidence: float


@dataclass
class PageResult:
    page: int
    method: Method
    text: str
    confidence: float | None = None  # mean OCR word confidence, 0 to 100
    ocr_words: int = 0
    low_lines: list[LowLine] = field(default_factory=list)
    note: str | None = None
