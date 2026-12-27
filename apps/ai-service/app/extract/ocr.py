"""Optical character recognition with Tesseract, after a light clean-up of the image."""

from collections import defaultdict

import numpy as np
import pytesseract
from PIL import Image, ImageFilter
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
# A pixel counts as ink when it is this much darker than the average around it. Chosen so that the
# Pillow blur reads as well as the OpenCV one did on the test photos (scripts/ocr_bench.py).
_THRESHOLD_OFFSET = 8
# The tilt search runs on a copy this wide, and turns the page only when the lines get this much
# sharper.
_DESKEW_WIDTH = 700
_DESKEW_GAIN = 1.05


def preprocess(image: Image.Image) -> np.ndarray:
    """Greyscale, size, remove uneven lighting, straighten a slightly tilted page."""
    gray = image.convert("L")
    width, height = gray.size
    scale = 1.0
    if width < _MIN_WIDTH:
        scale = _MIN_WIDTH / width
    if max(height, width) * scale > _MAX_SIDE:
        scale = _MAX_SIDE / max(height, width)
    if abs(scale - 1.0) > 0.01:
        resample = Image.Resampling.BICUBIC if scale > 1 else Image.Resampling.BOX
        gray = gray.resize((round(width * scale), round(height * scale)), resample)
    gray = gray.filter(ImageFilter.MedianFilter(3))
    return _deskew(_adaptive_threshold(gray))


def _adaptive_threshold(gray: Image.Image) -> np.ndarray:
    """Ink is a pixel darker than the Gaussian-weighted average around it, which removes shading."""
    block = max(15, (min(gray.size) // 40) | 1)
    sigma = 0.3 * ((block - 1) * 0.5 - 1) + 0.8
    local = np.asarray(gray.filter(ImageFilter.GaussianBlur(sigma)), dtype=np.int16)
    pixels = np.asarray(gray, dtype=np.int16)
    return np.where(pixels > local - _THRESHOLD_OFFSET, 255, 0).astype(np.uint8)


def _line_sharpness(ink: Image.Image, angle: float) -> float:
    """How strongly the dark pixels gather in rows once the page is turned by this angle."""
    rows = np.asarray(ink.rotate(angle, resample=Image.Resampling.BILINEAR), dtype=np.float32)
    return float(rows.sum(axis=1).var())


def _deskew(binary: np.ndarray) -> np.ndarray:
    if int((binary < 128).sum()) < 500:
        return binary
    # Text lines are sharpest, row by row, when the page is level. Search a coarse range of angles
    # on a small copy, then refine around the best one.
    ink = Image.fromarray(255 - binary)
    ink.thumbnail((_DESKEW_WIDTH, _DESKEW_WIDTH), Image.Resampling.BOX)
    coarse = {float(a): _line_sharpness(ink, float(a)) for a in range(-15, 16)}
    best = max(coarse, key=lambda a: coarse[a])
    fine = {best + step / 10: _line_sharpness(ink, best + step / 10) for step in range(-10, 11)}
    angle = max(fine, key=lambda a: fine[a])
    # Turn the page only when it is clearly tilted and straightening clearly helps.
    if not 0.3 <= abs(angle) <= 15 or fine[angle] < _DESKEW_GAIN * _line_sharpness(ink, 0.0):
        return binary
    page = Image.fromarray(binary)
    return np.asarray(
        page.rotate(angle, resample=Image.Resampling.BICUBIC, fillcolor=255), dtype=np.uint8
    )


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
