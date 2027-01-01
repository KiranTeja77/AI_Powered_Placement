-- Phase 3: coding practice. Problems, their tests, and a student's submissions.
-- The flags coding.practice and coding.in_assessments were registered (off) in V9. This adds the flag
-- for writing problems; nothing here switches any of them on.

-- One problem. A solution reads standard input and writes standard output, in any supported language,
-- so the statement itself describes the input and output format. seed_key is set only for the starter
-- problems, so the seeder can tell them apart and re-run safely.
CREATE TABLE coding_problem (
    id            uuid PRIMARY KEY DEFAULT uuidv7(),
    seed_key      varchar(64),
    title         varchar(120) NOT NULL,
    statement     text         NOT NULL,
    constraints   text         NOT NULL DEFAULT '',
    difficulty    varchar(8)   NOT NULL,
    -- the first topic is the main one; the rest are extra tags
    topics        text[]       NOT NULL,
    -- {"python": "...", "java": "...", "cpp": "...", "javascript": "..."}
    starter_code  jsonb        NOT NULL,
    -- an external link to practise more; only ever a link, never copied content
    similar_url   text,
    status        varchar(12)  NOT NULL DEFAULT 'published',
    time_limit_ms integer      NOT NULL DEFAULT 2000,
    created_by    uuid,
    created_at    timestamptz  NOT NULL DEFAULT now(),
    updated_at    timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT uq_coding_problem_seed_key UNIQUE (seed_key),
    CONSTRAINT ck_coding_problem_difficulty CHECK (difficulty IN ('easy', 'medium', 'hard')),
    CONSTRAINT ck_coding_problem_status CHECK (status IN ('draft', 'published')),
    CONSTRAINT ck_coding_problem_limit CHECK (time_limit_ms BETWEEN 500 AND 2000),
    CONSTRAINT ck_coding_problem_topics CHECK (cardinality(topics) >= 1)
);
CREATE INDEX ix_coding_problem_difficulty ON coding_problem (difficulty);

-- A test is a pair of text. Sample tests are shown to the student; hidden tests never leave the server.
CREATE TABLE coding_test (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    problem_id      uuid    NOT NULL REFERENCES coding_problem (id) ON DELETE CASCADE,
    position        integer NOT NULL,
    sample          boolean NOT NULL,
    input           text    NOT NULL,
    expected_output text    NOT NULL,
    explanation     text,
    CONSTRAINT uq_coding_test_position UNIQUE (problem_id, position)
);

-- A graded submission. Runs against the sample tests are not stored. The code lives here and nowhere
-- else; it is never logged. Deleting a student or a problem deletes the submissions.
CREATE TABLE coding_submission (
    id         uuid PRIMARY KEY DEFAULT uuidv7(),
    student_id uuid        NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    problem_id uuid        NOT NULL REFERENCES coding_problem (id) ON DELETE CASCADE,
    language   varchar(12) NOT NULL,
    code       text        NOT NULL,
    verdict    varchar(20) NOT NULL,
    passed     integer     NOT NULL,
    total      integer     NOT NULL,
    runtime_ms integer,
    -- [{"position": 1, "label": "Sample 1", "verdict": "accepted", "timeMs": 40}]; no test data
    results    jsonb       NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_coding_submission_language CHECK (language IN ('python', 'java', 'cpp', 'javascript')),
    CONSTRAINT ck_coding_submission_verdict CHECK (verdict IN (
        'accepted', 'wrong_answer', 'time_limit', 'runtime_error', 'compile_error'))
);
CREATE INDEX ix_coding_submission_student ON coding_submission (student_id, problem_id, created_at DESC);

-- A coding question in the bank points at a problem, so a test can use it.
ALTER TABLE question ADD COLUMN problem_id uuid REFERENCES coding_problem (id) ON DELETE SET NULL;

-- The flag that lets faculty and admins write problems and tests.
INSERT INTO feature_flag (key, name, description, module, enabled, allowed_roles, depends_on, sort_order) VALUES
('coding.authoring', 'Problem authoring',
 'Faculty and admins write coding problems and their sample and hidden tests.',
 'Coding', false, '{FACULTY,ADMIN}', '{coding.practice}', 315);
