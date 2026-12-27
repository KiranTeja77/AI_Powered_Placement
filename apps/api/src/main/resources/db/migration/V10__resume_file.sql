-- Uploaded resume files (PDF, DOCX or an image). The file itself lives in the storage service (a
-- private volume), never in this database; this row says who owns it and how its text was read.
-- The extracted text is not stored here: the student reviews it and the analysis keeps the reviewed
-- text in resume_analysis.raw_text.

CREATE TABLE resume_file (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    student_id     uuid         NOT NULL REFERENCES student (user_id) ON DELETE CASCADE,
    -- Opaque key in the storage service. Not derived from the file name.
    storage_key    varchar(120) NOT NULL,
    -- The name the student's computer gave it, shown back to them. Never used as a path.
    original_name  varchar(255) NOT NULL,
    -- Decided from the file's first bytes: application/pdf, a Word type, image/png, image/jpeg or image/webp.
    content_type   varchar(100) NOT NULL,
    size_bytes     bigint       NOT NULL,
    -- text, ocr, docx, image or mixed.
    extract_method varchar(16)  NOT NULL,
    page_count     integer      NOT NULL,
    -- Mean OCR confidence, 0 to 100. Null when no page was read with OCR.
    ocr_confidence numeric(4, 1),
    created_at     timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_resume_file_key UNIQUE (storage_key)
);
CREATE INDEX ix_resume_file_student ON resume_file (student_id, created_at DESC);

-- The file an analysis was made from. Deleting the file keeps the analysis.
ALTER TABLE resume_analysis
    ADD COLUMN resume_file_id uuid REFERENCES resume_file (id) ON DELETE SET NULL;
CREATE INDEX ix_resume_analysis_file ON resume_analysis (resume_file_id);
