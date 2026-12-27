"""Time and score the file reader on generated files, so a change to it can be compared fairly.

Run inside the ai-service image, where Tesseract is installed:

    docker run --rm -v "$PWD/tests:/app/tests" -v "$PWD/scripts:/app/scripts" \
        --entrypoint python placewise-ai-service scripts/ocr_bench.py

Every input is generated here from fixed text and fixed random seeds, so two runs read the same
pixels. "Words found" is the share of distinct words of the original text that appear in what was
read. The files are clean, synthetic pages, so real scans will score lower.
"""

import io
import random
import re
import statistics
import sys
import time
from collections.abc import Callable

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, "/app")
from app.extract.service import extract_resume  # noqa: E402
from tests import make_files as mf  # noqa: E402

RUNS = 3


def _words(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9+#.]{3,}", text.lower()))


def degraded_photo() -> bytes:
    """A deliberately poor photo: faint ink, blur, noise, uneven light and a tilt."""
    rng = np.random.default_rng(7)
    random.seed(7)
    font = mf._font(26)
    width, height = 1240, 1500
    image = Image.new("L", (width, height), 235)
    draw = ImageDraw.Draw(image)
    y = 70
    for i, line in enumerate(mf.SINGLE_COLUMN):
        draw.text((80, y), line, fill=45 + (i * 13) % 95, font=font)
        y += 44
    pixels = np.asarray(image).astype(np.float32)
    yy, xx = np.mgrid[0:height, 0:width]
    pixels *= (0.72 + 0.28 * (xx / width)) * (0.85 + 0.15 * (1 - yy / height))
    pixels += rng.normal(0, 18, pixels.shape)
    image = Image.fromarray(np.clip(pixels, 0, 255).astype("uint8")).filter(
        ImageFilter.GaussianBlur(1.9)
    )
    image = image.rotate(2.2, expand=True, fillcolor=200, resample=Image.BICUBIC).convert("RGB")
    out = io.BytesIO()
    image.save(out, "JPEG", quality=30)
    return out.getvalue()


CASES: list[tuple[str, Callable[[], bytes]]] = [
    ("scanned PDF, 300 dpi", mf.scanned_pdf),
    ("phone photo (tilted, noisy)", mf.phone_photo),
    ("PNG", mf.png_of),
    ("WEBP", mf.webp_of),
    ("degraded photo", degraded_photo),
]


def main() -> None:
    expected = _words(" ".join(mf.SINGLE_COLUMN))
    print(f"{'input':<30}{'median s':>9}{'confidence':>12}{'words found':>13}{'low lines':>11}")
    for name, build in CASES:
        data = build()
        times: list[float] = []
        result = None
        for _ in range(RUNS):
            start = time.perf_counter()
            result = extract_resume(data)
            times.append(time.perf_counter() - start)
        assert result is not None
        found = len(expected & _words(result.text)) / len(expected)
        confidence = result.ocr_confidence if result.ocr_confidence is not None else float("nan")
        print(
            f"{name:<30}{statistics.median(times):>9.2f}{confidence:>12.1f}"
            f"{found:>12.0%}{len(result.low_confidence_lines):>11}"
        )


if __name__ == "__main__":
    main()
