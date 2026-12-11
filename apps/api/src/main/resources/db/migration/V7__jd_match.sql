-- Job description matches: a student pastes a job description against one of their analyses.
-- The history is kept per analysis and goes with it when the analysis is deleted.

CREATE TABLE jd_match (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    analysis_id   uuid         NOT NULL REFERENCES resume_analysis (id) ON DELETE CASCADE,
    -- The job description exactly as submitted. Never logged; only the analysis owner can read it.
    jd_text       text         NOT NULL,
    match_percent numeric(5, 1) NOT NULL,
    result        jsonb        NOT NULL,
    created_at    timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT ck_jd_match_text CHECK (char_length(jd_text) BETWEEN 200 AND 8000),
    CONSTRAINT ck_jd_match_percent CHECK (match_percent BETWEEN 0 AND 100)
);
CREATE INDEX ix_jd_match_analysis_created ON jd_match (analysis_id, created_at DESC);
