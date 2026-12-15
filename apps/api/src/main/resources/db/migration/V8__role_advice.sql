-- AI career advice for one analysis, and the calls that count against a student's daily limit.

-- The last advice generated for an analysis, so reloading the page never calls the model again.
-- It holds only the checked recommendations (skill ids, quotes from the analysis, role titles).
-- It is removed when the analysis is deleted. An advice older than the analysis's last skill edit is
-- ignored, because it was written for the skills as they were.
CREATE TABLE role_advice (
    analysis_id uuid PRIMARY KEY REFERENCES resume_analysis (id) ON DELETE CASCADE,
    result      jsonb       NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);

-- One row per successful call to the language model, used only to enforce the daily limit.
CREATE TABLE llm_call (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    student_id uuid        NOT NULL REFERENCES student (user_id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_llm_call_student_time ON llm_call (student_id, created_at DESC);
