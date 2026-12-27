"""A photo or screenshot of a resume: one page, always OCR."""

import io

from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import MAX_IMAGE_PIXELS
from app.extract.errors import ExtractError
from app.extract.ocr import ocr_page
from app.extract.types import PageResult


def extract_image(data: bytes) -> list[PageResult]:
    try:
        opened = Image.open(io.BytesIO(data))
        if opened.width * opened.height > MAX_IMAGE_PIXELS:
            raise ExtractError("too_large", "This image is too large to read.", 413)
        opened.load()
    except ExtractError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise ExtractError("unreadable", "This image could not be read.") from exc
    upright = ImageOps.exif_transpose(opened)  # phone photos carry their orientation in metadata
    return [ocr_page(upright, 1, "image")]
