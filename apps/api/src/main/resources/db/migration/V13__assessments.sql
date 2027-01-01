-- Phase 2: the question bank, timed assessments, attempts and answers.
-- The feature flags assessments.question_bank, assessments.mock_tests and assessments.results were
-- registered (off) in V9; nothing here switches them on.

-- One question. Options, accepted answers and test cases live in JSON because each type needs a
-- different shape. created_by is deliberately not a foreign key: the starter questions have no
-- author, and a question must outlive the account of the person who wrote it.
CREATE TABLE question (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    -- Set only for the starter questions, so the seeder can tell them apart and re-run safely.
    seed_key       varchar(64),
    type           varchar(16)   NOT NULL,
    text           text          NOT NULL,
    topic          varchar(80)   NOT NULL,
    -- null means every department
    department_id  uuid REFERENCES department (id),
    difficulty     varchar(8)    NOT NULL,
    marks          numeric(6, 2) NOT NULL,
    explanation    text          NOT NULL,
    options        jsonb,
    numeric_answer numeric,
    tolerance      numeric,
    accepted_answers jsonb,
    test_cases     jsonb,
    status         varchar(12)   NOT NULL DEFAULT 'approved',
    source         varchar(8)    NOT NULL DEFAULT 'faculty',
    created_by     uuid,
    created_at     timestamptz   NOT NULL DEFAULT now(),
    updated_at     timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT uq_question_seed_key UNIQUE (seed_key),
    CONSTRAINT ck_question_type CHECK (type IN ('mcq_single', 'mcq_multi', 'numeric', 'short_answer', 'coding')),
    CONSTRAINT ck_question_difficulty CHECK (difficulty IN ('easy', 'medium', 'hard')),
    CONSTRAINT ck_question_status CHECK (status IN ('draft', 'in_review', 'approved', 'retired')),
    CONSTRAINT ck_question_source CHECK (source IN ('seed', 'faculty')),
    CONSTRAINT ck_question_marks CHECK (marks > 0 AND marks <= 100)
);
CREATE INDEX ix_question_topic ON question (topic);
CREATE INDEX ix_question_department ON question (department_id);

CREATE TABLE assessment (
    id               uuid PRIMARY KEY DEFAULT uuidv7(),
    title            varchar(120)  NOT NULL,
    track            varchar(16)   NOT NULL,
    -- null means every department
    department_id    uuid REFERENCES department (id),
    duration_minutes integer       NOT NULL,
    starts_at        timestamptz   NOT NULL,
    ends_at          timestamptz   NOT NULL,
    total_marks      numeric(7, 2) NOT NULL,
    -- [{"id": "...", "name": "..."}]
    sections         jsonb         NOT NULL,
    -- the settings the proctoring phase will read; stored now, enforced later
    proctoring       jsonb         NOT NULL,
    max_attempts     integer       NOT NULL DEFAULT 1,
    published        boolean       NOT NULL DEFAULT false,
    created_by       uuid          NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    created_at       timestamptz   NOT NULL DEFAULT now(),
    updated_at       timestamptz   NOT NULL DEFAULT now(),
    CONSTRAINT ck_assessment_track CHECK (track IN ('technical', 'aptitude', 'non_technical')),
    CONSTRAINT ck_assessment_duration CHECK (duration_minutes BETWEEN 5 AND 300),
    CONSTRAINT ck_assessment_window CHECK (ends_at > starts_at),
    CONSTRAINT ck_assessment_attempts CHECK (max_attempts BETWEEN 1 AND 10)
);
CREATE INDEX ix_assessment_creator ON assessment (created_by);
CREATE INDEX ix_assessment_published_window ON assessment (published, ends_at);

CREATE TABLE assessment_question (
    assessment_id uuid          NOT NULL REFERENCES assessment (id) ON DELETE CASCADE,
    question_id   uuid          NOT NULL REFERENCES question (id),
    section_id    varchar(64)   NOT NULL,
    position      integer       NOT NULL,
    -- the marks this question carries in this assessment
    marks         numeric(6, 2) NOT NULL,
    PRIMARY KEY (assessment_id, question_id),
    CONSTRAINT ck_assessment_question_marks CHECK (marks > 0 AND marks <= 100)
);
CREATE INDEX ix_assessment_question_question ON assessment_question (question_id);

CREATE TABLE attempt (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    assessment_id uuid          NOT NULL REFERENCES assessment (id) ON DELETE CASCADE,
    student_id    uuid          NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    attempt_no    integer       NOT NULL,
    started_at    timestamptz   NOT NULL,
    -- fixed when the attempt starts; the server, not the browser, decides when time is up
    deadline_at   timestamptz   NOT NULL,
    submitted_at  timestamptz,
    status        varchar(16)   NOT NULL DEFAULT 'in_progress',
    score         numeric(7, 2),
    max_score     numeric(7, 2) NOT NULL,
    -- short answers waiting for a teacher's marks
    pending_count integer       NOT NULL DEFAULT 0,
    CONSTRAINT uq_attempt_number UNIQUE (assessment_id, student_id, attempt_no),
    CONSTRAINT ck_attempt_status CHECK (status IN ('in_progress', 'submitted', 'auto_submitted'))
);
CREATE INDEX ix_attempt_student ON attempt (student_id, started_at DESC);
CREATE INDEX ix_attempt_open ON attempt (status, deadline_at);

CREATE TABLE answer (
    attempt_id  uuid         NOT NULL REFERENCES attempt (id) ON DELETE CASCADE,
    question_id uuid         NOT NULL REFERENCES question (id),
    -- the chosen option texts, or the typed number or text, always as a list
    response    jsonb        NOT NULL DEFAULT '[]',
    flagged     boolean      NOT NULL DEFAULT false,
    saved_at    timestamptz  NOT NULL DEFAULT now(),
    -- filled in when the attempt is scored; awarded stays null while a short answer awaits marking
    correct     boolean,
    awarded     numeric(6, 2),
    graded_by   uuid,
    PRIMARY KEY (attempt_id, question_id)
);
