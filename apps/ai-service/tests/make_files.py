"""Builds the upload test files in memory, so no binary fixture is committed.

A PDF is written by hand (one font, positioned text), which keeps the layout exact: a two-column
page really has two columns. Scanned and photographed pages are drawn with Pillow.
"""

import io
import random
import zipfile

from docx import Document
from PIL import Image, ImageDraw, ImageFilter, ImageFont

PAGE_W, PAGE_H = 595, 842

SINGLE_COLUMN = [
    "Asha Verma",
    "asha.verma@example.com | 9876501234 | github.com/ashaverma",
    "",
    "EDUCATION",
    "B.Tech in Computer Science, Example Institute of Technology, 2027",
    "CGPA: 8.4/10",
    "",
    "SKILLS",
    "Python, Java, SQL, Git, Docker",
    "",
    "PROJECTS",
    "Campus Placement Portal | React, Node.js, PostgreSQL",
    "- Built a REST API with Node.js and PostgreSQL used by 300 students.",
    "- Wrote unit tests and set up CI with GitHub Actions and Docker.",
    "",
    "EXPERIENCE",
    "Software intern, Example Systems, May 2025 to July 2025",
    "- Reduced report generation time by 40 percent by adding database indexes.",
]

LEFT_COLUMN = [
    "CONTACT",
    "asha.verma@example.com",
    "9876501234",
    "SKILLS",
    "Python",
    "Java",
    "SQL",
    "Git",
    "Docker",
    "EDUCATION",
    "B.Tech Computer Science",
    "Example Institute, 2027",
    "CGPA 8.4/10",
]
RIGHT_COLUMN = [
    "PROJECTS",
    "Campus Placement Portal",
    "Built a REST API with Node.js",
    "and PostgreSQL for 300 students.",
    "Wrote unit tests and CI setup.",
    "EXPERIENCE",
    "Software intern, Example Systems",
    "Reduced report time by 40 percent",
    "by adding database indexes.",
    "ACHIEVEMENTS",
    "Won the college hackathon 2025.",
]


def _escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_pdf(
    pages: list[list[tuple[float, float, str]]], *, size: int = 11, encrypted: bool = False
) -> bytes:
    """pages: for each page a list of (x, y_from_top, text)."""
    objects: list[bytes] = []

    def add(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    catalog = add(b"")  # filled in below, once the page tree number is known
    tree = add(b"")
    font = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    kids: list[int] = []
    for items in pages:
        ops = ["BT", f"/F1 {size} Tf"]
        for x, top, text in items:
            ops.append(f"1 0 0 1 {x:.1f} {PAGE_H - top:.1f} Tm ({_escape(text)}) Tj")
        ops.append("ET")
        stream = "\n".join(ops).encode("latin-1")
        content = add(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
        page = add(
            f"<< /Type /Page /Parent {tree} 0 R /MediaBox [0 0 {PAGE_W} {PAGE_H}] "
            f"/Contents {content} 0 R /Resources << /Font << /F1 {font} 0 R >> >> >>".encode()
        )
        kids.append(page)
    objects[catalog - 1] = f"<< /Type /Catalog /Pages {tree} 0 R >>".encode()
    refs = " ".join(f"{k} 0 R" for k in kids)
    objects[tree - 1] = f"<< /Type /Pages /Kids [{refs}] /Count {len(kids)} >>".encode()
    encrypt = 0
    if encrypted:
        fake = ("00" * 32).encode()
        encrypt = add(
            b"<< /Filter /Standard /V 1 /R 2 /P -4 /O <" + fake + b"> /U <" + fake + b"> >>"
        )

    out = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = []
    for number, body in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{number} 0 obj\n".encode() + body + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for offset in offsets:
        out += f"{offset:010d} 00000 n \n".encode()
    trailer = f"/Size {len(objects) + 1} /Root {catalog} 0 R"
    if encrypted:
        trailer += f" /Encrypt {encrypt} 0 R /ID [<{'ab' * 16}> <{'ab' * 16}>]"
    out += f"trailer\n<< {trailer} >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return bytes(out)


def text_pdf(lines: list[str] = SINGLE_COLUMN, *, pages: int = 1) -> bytes:
    page = [(56.0, 70.0 + i * 16, line) for i, line in enumerate(lines) if line]
    return build_pdf([page] * pages)


def two_column_pdf() -> bytes:
    # The name line spans the page, as a header does; the columns start below it.
    page = [(56.0, 60.0, "Asha Verma - Software developer, Hyderabad, India, open to relocate")]
    page += [(56.0, 110.0 + i * 16, line) for i, line in enumerate(LEFT_COLUMN)]
    page += [(320.0, 110.0 + i * 16, line) for i, line in enumerate(RIGHT_COLUMN)]
    return build_pdf([page])


def encrypted_pdf() -> bytes:
    return build_pdf([[(56.0, 70.0, "Hidden text")]], encrypted=True)


# --------------------------------------------------------------------------------------- images


def _font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    return ImageFont.load_default(size=size)


def render_page(
    lines: list[str], *, width: int = 2480, height: int = 3508, size: int = 40
) -> Image.Image:
    """A white page with black text, like a scan at 300 dpi."""
    image = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(image)
    font = _font(size)
    y = 180
    for line in lines:
        if line:
            draw.text((180, y), line, fill="black", font=font)
        y += int(size * 1.6)
    return image


def scanned_pdf(lines: list[str] = SINGLE_COLUMN) -> bytes:
    buffer = io.BytesIO()
    render_page(lines).save(buffer, "PDF", resolution=300.0)
    return buffer.getvalue()


def blank_scanned_pdf() -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (1240, 1754), "white").save(buffer, "PDF", resolution=150.0)
    return buffer.getvalue()


def phone_photo(lines: list[str] = SINGLE_COLUMN) -> bytes:
    """A smaller, slightly tilted, unevenly lit, noisy, blurred JPEG stored sideways with an EXIF
    orientation tag, as phones do."""
    page = render_page(lines, width=1500, height=2100, size=34)
    page = page.rotate(2.5, expand=True, fillcolor="white")
    shade = Image.linear_gradient("L").resize(page.size).point(lambda v: 150 + v * 105 // 255)
    page = Image.composite(page, Image.new("RGB", page.size, (110, 110, 110)), shade)
    page = page.filter(ImageFilter.GaussianBlur(1.1))
    rng = random.Random(7)
    pixels = page.load()
    assert pixels is not None
    for _ in range(page.width * page.height // 40):
        x, y = rng.randrange(page.width), rng.randrange(page.height)
        r, g, b = pixels[x, y]  # type: ignore[misc]
        d = rng.randint(-25, 25)
        pixels[x, y] = (max(0, min(255, r + d)), max(0, min(255, g + d)), max(0, min(255, b + d)))
    sideways = page.rotate(90, expand=True)  # stored on its side; EXIF 6 says "rotate 90 clockwise"
    exif = Image.Exif()
    exif[0x0112] = 6
    buffer = io.BytesIO()
    sideways.save(buffer, "JPEG", quality=72, exif=exif)
    return buffer.getvalue()


def png_of(lines: list[str] = SINGLE_COLUMN) -> bytes:
    buffer = io.BytesIO()
    render_page(lines, width=1700, height=2400, size=30).save(buffer, "PNG")
    return buffer.getvalue()


def webp_of(lines: list[str] = SINGLE_COLUMN) -> bytes:
    buffer = io.BytesIO()
    render_page(lines, width=1700, height=2400, size=30).save(buffer, "WEBP", lossless=True)
    return buffer.getvalue()


# ---------------------------------------------------------------------------------------- DOCX


def docx_file(*, pages_claimed: int | None = None) -> bytes:
    document = Document()
    document.sections[0].header.paragraphs[0].text = "asha.verma@example.com | 9876501234"
    document.add_heading("Asha Verma", level=1)
    document.add_paragraph("EDUCATION")
    document.add_paragraph("B.Tech in Computer Science, Example Institute of Technology, 2027")
    document.add_paragraph("SKILLS")
    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Languages"
    table.cell(0, 1).text = "Python, Java, SQL"
    table.cell(1, 0).text = "Tools"
    table.cell(1, 1).text = "Git, Docker, GitHub Actions"
    document.add_paragraph("PROJECTS")
    document.add_paragraph("Built a REST API with Node.js and PostgreSQL.", style="List Bullet")
    document.add_paragraph("Reduced report time by 40 percent.", style="List Bullet")
    buffer = io.BytesIO()
    document.save(buffer)
    data = buffer.getvalue()
    if pages_claimed is None:
        return data
    return _set_docx_pages(data, pages_claimed)


def _set_docx_pages(data: bytes, pages: int) -> bytes:
    source = zipfile.ZipFile(io.BytesIO(data))
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as target:
        for info in source.infolist():
            content = source.read(info.filename)
            if info.filename == "docProps/app.xml":
                content = (
                    b'<?xml version="1.0" encoding="UTF-8"?>'
                    b'<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/'
                    b'extended-properties">' + f"<Pages>{pages}</Pages></Properties>".encode()
                )
            target.writestr(info, content)
    return out.getvalue()


def zip_that_is_not_docx() -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as zf:
        zf.writestr("xl/workbook.xml", "<workbook/>")
        zf.writestr("[Content_Types].xml", "<Types/>")
    return buffer.getvalue()
