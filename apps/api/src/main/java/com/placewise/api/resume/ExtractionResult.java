package com.placewise.api.resume;

import java.util.List;

/** What the analyzer read from an uploaded file. Read with the snake_case mapper. */
public record ExtractionResult(
        /** The file's text, for the student to review before it is analysed. Never logged. */
        String text,
        /** pdf, docx, png, jpeg or webp, from the file's first bytes. */
        String fileType,
        /** text, ocr, docx, image, or mixed when pages were read in different ways. */
        String method,
        int pageCount,
        /** Mean OCR confidence, 0 to 100; null when nothing was read with OCR. */
        Double ocrConfidence,
        List<ExtractedPage> pages,
        List<LowConfidenceLine> lowConfidenceLines) {

    public record ExtractedPage(int page, String method, int characters, Double confidence, String note) {}

    /** A line the OCR was unsure about, exactly as it appears in the text. */
    public record LowConfidenceLine(int page, String text, double confidence) {}

    @Override
    public String toString() {
        return "ExtractionResult[method=" + method + ", pages=" + pageCount + ", characters="
                + (text == null ? 0 : text.length()) + "]";
    }
}
