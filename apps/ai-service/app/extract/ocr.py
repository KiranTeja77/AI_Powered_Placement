"""Optical character recognition with Tesseract, after a light clean-up of the image."""

from collections import defaultdict

import cv2
import numpy as np
import pytesseract
from PIL import Image
from pytesseract import Output

from app.config import OCR_LOW_CONFIDENCE
from app.extract.clean import clean_line
from app.extract.errors import ExtractError
from app.extract.types import LowLine, Method, PageResult

# Small images (phone thumbnails, screenshots) read better when enlarged; huge photos are reduced so
# one page does not take minutes.
_MIN_WIDTH = 1600
_MAX_SIDE = 3500
_TESSERACT_TIMEOUT_SECONDS = 90


def preprocess(image: Image.Image) -> np.ndarray:
    """Greyscale, size, remove uneven lighting, straighten a slightly tilted page."""
    gray = cv2.cvtColor(np.array(image.convert("RGB")), cv2.COLOR_RGB2GRAY)
    height, width = gray.shape
    scale = 1.0
    if width < _MIN_WIDTH:
        scale = _MIN_WIDTH / width
    if max(height, width) * scale > _MAX_SIDE:
        scale = _MAX_SIDE / max(height, width)
    if abs(scale - 1.0) > 0.01:
        interpolation = cv2.INTER_CUBIC if scale > 1 else cv2.INTER_AREA
        gray = cv2.resize(gray, None, fx=scale, fy=scale, interpolation=interpolation)
    gray = cv2.medianBlur(gray, 3)
    block = max(15, (min(gray.shape) // 40) | 1)
    binary = cv2.adaptiveThreshold(
        gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, block, 12
    )
    return _deskew(binary)


def _deskew(binary: np.ndarray) -> np.ndarray:
    ink = np.column_stack(np.where(binary < 128))
    if len(ink) < 500:
        return binary
    # minAreaRect on all dark pixels follows the page edge or the text block, whichever dominates.
    angle = cv2.minAreaRect(ink[:, ::-1].astype(np.float32))[-1]
    if angle > 45:
        angle -= 90
    elif angle < -45:
        angle += 90
    if not 0.3 <= abs(angle) <= 15:
        return binary
    height, width = binary.shape
    matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1.0)
    return cv2.warpAffine(binary, matrix, (width, height), flags=cv2.INTER_CUBIC, borderValue=255)


def ocr_page(image: Image.Image, page: int, method: Method) -> PageResult:
    prepared = preprocess(image)
    try:
        data = pytesseract.image_to_data(
            Image.fromarray(prepared),
            lang="eng",
            config="--oem 1 --psm 3",
            output_type=Output.DICT,
            timeout=_TESSERACT_TIMEOUT_SECONDS,
        )
    except pytesseract.TesseractNotFoundError as exc:
        raise ExtractError(
            "ocr_unavailable", "Reading scanned files is not available right now.", 503
        ) from exc
    except RuntimeError as exc:  # pytesseract raises RuntimeError on timeout
        raise ExtractError("ocr_timeout", "This page took too long to read.", 422) from exc

    lines: dict[tuple[int, int, int], list[tuple[str, float]]] = defaultdict(list)
    order: list[tuple[int, int, int]] = []
    for i, raw in enumerate(data["text"]):
        word = str(raw).strip()
        conf = float(data["conf"][i])
        if not word or conf < 0:
            continue
        key = (int(data["block_num"][i]), int(data["par_num"][i]), int(data["line_num"][i]))
        if key not in lines:
            order.append(key)
        lines[key].append((word, conf))

    out: list[str] = []
    low: list[LowLine] = []
    all_conf: list[float] = []
    previous_block: int | None = None
    for key in order:
        words = lines[key]
        text = clean_line(" ".join(w for w, _ in words))
        if not text:
            continue
        if previous_block is not None and key[0] != previous_block:
            out.append("")
        previous_block = key[0]
        out.append(text)
        confs = [c for _, c in words]
        all_conf.extend(confs)
        mean = sum(confs) / len(confs)
        if mean < OCR_LOW_CONFIDENCE and len(text) >= 3:
            low.append(LowLine(text=text, confidence=round(mean, 1)))
    confidence = round(sum(all_conf) / len(all_conf), 1) if all_conf else None
    return PageResult(
        page=page,
        method=method,
        text="\n".join(out),
        confidence=confidence,
        ocr_words=len(all_conf),
        low_lines=low,
    )
