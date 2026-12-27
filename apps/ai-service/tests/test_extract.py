"""Resume file extraction: every supported type, and every way a file can be refused.

The OCR tests need the Tesseract program. They run in CI and in the Docker image, and are skipped on
a machine without it."""

import logging
import shutil

import make_files as files
import pytest
from fastapi.testclient import TestClient

from app.config import MAX_UPLOAD_BYTES
from app.extract import ExtractError, extract_resume
from app.main import app

needs_tesseract = pytest.mark.skipif(
    shutil.which("tesseract") is None, reason="the tesseract program is not installed"
)


@pytest.fixture(scope="module")
def client() -> TestClient:
    with TestClient(app) as test_client:
        yield test_client


def refused(data: bytes) -> ExtractError:
    with pytest.raises(ExtractError) as caught:
        extract_resume(data)
    return caught.value


# ------------------------------------------------------------------------------------ text PDF


def test_text_pdf_is_read_from_its_text_layer() -> None:
    result = extract_resume(files.text_pdf())
    assert result.method == "text"
    assert result.file_type == "pdf"
    assert result.page_count == 1
    assert result.ocr_confidence is None
    assert result.pages[0].method == "text"
    assert "Campus Placement Portal" in result.text
    assert "asha.verma@example.com" in result.text
    assert "Reduced report generation time by 40 percent" in result.text
    assert result.low_confidence_lines == []


def test_two_column_pdf_is_read_one_column_after_the_other() -> None:
    result = extract_resume(files.two_column_pdf())
    text = result.text
    assert result.pages[0].note == "Two columns read in order."
    # The header spans the page and comes first.
    assert text.index("Asha Verma") < text.index("CONTACT")
    # The whole left column is read before anything from the right column.
    assert text.index("CGPA 8.4/10") < text.index("PROJECTS")
    # A column keeps its own lines together: the project and its bullet stay adjacent.
    lines = text.splitlines()
    assert lines.index("Campus Placement Portal") + 1 == lines.index(
        "Built a REST API with Node.js"
    )
    assert lines.index("EXPERIENCE") + 1 == lines.index("Software intern, Example Systems")


def test_single_column_pdf_is_not_mistaken_for_two_columns() -> None:
    result = extract_resume(files.text_pdf())
    assert result.pages[0].note is None


def test_multi_page_pdf_joins_the_pages() -> None:
    result = extract_resume(files.text_pdf(pages=3))
    assert result.page_count == 3
    assert [p.page for p in result.pages] == [1, 2, 3]
    assert result.text.count("Campus Placement Portal") == 3


def test_five_pages_are_refused() -> None:
    error = refused(files.text_pdf(pages=5))
    assert error.code == "too_many_pages"
    assert error.status == 422


# ---------------------------------------------------------------------------------------- DOCX


def test_docx_reads_paragraphs_tables_headers_and_bullets() -> None:
    result = extract_resume(files.docx_file())
    assert result.method == "docx"
    assert result.file_type == "docx"
    text = result.text
    assert "asha.verma@example.com | 9876501234" in text  # from the page header
    assert "Python, Java, SQL" in text  # from a table cell
    assert "Git, Docker, GitHub Actions" in text
    assert "• Built a REST API with Node.js and PostgreSQL." in text
    assert text.index("Languages") < text.index("Python, Java, SQL") < text.index("Tools")


def test_docx_that_claims_too_many_pages_is_refused() -> None:
    error = refused(files.docx_file(pages_claimed=9))
    assert error.code == "too_many_pages"


def test_docx_within_the_page_limit_is_accepted() -> None:
    assert extract_resume(files.docx_file(pages_claimed=2)).method == "docx"


# ------------------------------------------------------------------------------------- refusals


def test_encrypted_pdf_is_refused() -> None:
    error = refused(files.encrypted_pdf())
    assert error.code == "encrypted_pdf"
    assert "password" in error.message.lower()


def test_a_file_that_only_pretends_to_be_a_pdf_is_refused() -> None:
    error = refused(b"MZ\x90\x00 this is a program, not a resume" * 20)
    assert error.code == "unsupported_type"
    assert error.status == 415


def test_a_text_file_is_refused() -> None:
    assert refused(b"Just some plain text, 200 characters or so.").code == "unsupported_type"


def test_a_zip_that_is_not_a_word_document_is_refused() -> None:
    assert refused(files.zip_that_is_not_docx()).code == "unsupported_type"


def test_a_png_header_with_garbage_after_it_is_unreadable() -> None:
    assert refused(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64).code == "unreadable"


def test_a_truncated_pdf_is_unreadable() -> None:
    assert refused(files.text_pdf()[:60]).code == "unreadable"


def test_an_empty_file_is_refused() -> None:
    assert refused(b"").code == "empty_file"


def test_a_file_over_5_mb_is_refused() -> None:
    error = refused(b"%PDF-1.4\n" + b"0" * MAX_UPLOAD_BYTES)
    assert error.code == "too_large"
    assert error.status == 413


# ------------------------------------------------------------------------------------------ OCR


@needs_tesseract
def test_scanned_pdf_is_read_with_ocr() -> None:
    result = extract_resume(files.scanned_pdf())
    assert result.method == "ocr"
    assert result.pages[0].method == "ocr"
    assert result.ocr_confidence is not None and result.ocr_confidence > 80
    for expected in ("EDUCATION", "Campus Placement Portal", "PostgreSQL", "40 percent"):
        assert expected in result.text


@needs_tesseract
def test_phone_photo_is_straightened_and_read() -> None:
    result = extract_resume(files.phone_photo())
    assert result.method == "image"
    for expected in ("EDUCATION", "SKILLS", "Python", "Docker"):
        assert expected in result.text
    assert result.ocr_confidence is not None


@needs_tesseract
@pytest.mark.parametrize("make", [files.png_of, files.webp_of])
def test_png_and_webp_images_are_read(make) -> None:  # type: ignore[no-untyped-def]
    result = extract_resume(make())
    assert result.method == "image"
    assert "Campus Placement Portal" in result.text


@needs_tesseract
def test_a_blank_scan_has_no_text_to_return() -> None:
    assert refused(files.blank_scanned_pdf()).code == "no_text_found"


@needs_tesseract
def test_low_confidence_lines_are_found_unchanged_in_the_text() -> None:
    result = extract_resume(files.phone_photo())
    for line in result.low_confidence_lines:
        assert line.text in result.text
        assert line.confidence < 60


# -------------------------------------------------------------------------------------- HTTP


def test_extract_endpoint_returns_the_text(client: TestClient) -> None:
    response = client.post("/extract", content=files.text_pdf())
    assert response.status_code == 200
    body = response.json()
    assert body["method"] == "text"
    assert "Campus Placement Portal" in body["text"]
    assert body["pages"][0]["page"] == 1


def test_extract_endpoint_rejects_a_large_upload(client: TestClient) -> None:
    response = client.post("/extract", content=b"%PDF-1.4\n" + b"0" * (MAX_UPLOAD_BYTES + 10))
    assert response.status_code == 413
    assert response.json()["code"] == "too_large"


def test_extract_endpoint_error_body_is_a_code_and_a_fixed_message(client: TestClient) -> None:
    response = client.post("/extract", content=files.encrypted_pdf())
    assert response.status_code == 422
    assert set(response.json()) == {"code", "message"}


def test_extract_never_logs_the_resume_text(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.DEBUG):
        client.post("/extract", content=files.text_pdf())
        client.post("/extract", content=files.encrypted_pdf())
    logged = "\n".join(record.getMessage() for record in caplog.records)
    assert "Campus Placement Portal" not in logged
    assert "asha.verma" not in logged
