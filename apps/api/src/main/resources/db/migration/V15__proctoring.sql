-- Phase 4: proctoring and test integrity.
-- Only an event's type, time and question number are stored. No video, frame or image ever reaches the
-- server: the camera checks run in the student's browser.

-- What every attempt keeps: a seed for its own question and option order, the browser tab that
-- currently holds it, the level it was actually taken at and the warnings shown so far.
ALTER TABLE attempt
    ADD COLUMN shuffle_seed      bigint       NOT NULL DEFAULT 0,
    ADD COLUMN session_id        uuid,
    ADD COLUMN session_seen_at   timestamptz,
    ADD COLUMN proctoring_level  varchar(8)   NOT NULL DEFAULT 'off',
    ADD COLUMN consented_at      timestamptz,
    ADD COLUMN warnings          integer      NOT NULL DEFAULT 0,
    ADD COLUMN extra_minutes     integer      NOT NULL DEFAULT 0,
    ADD COLUMN exempt            boolean      NOT NULL DEFAULT false,
    ADD COLUMN auto_reason       varchar(16),
    ADD CONSTRAINT ck_attempt_level CHECK (proctoring_level IN ('off', 'basic', 'strict')),
    ADD CONSTRAINT ck_attempt_auto_reason CHECK (auto_reason IS NULL OR auto_reason IN ('time', 'warnings'));

-- Attempts made before this phase get a seed derived from their id so they stay reproducible.
UPDATE attempt SET shuffle_seed = ('x' || substr(replace(id::text, '-', ''), 1, 15))::bit(60)::bigint;

CREATE TABLE attempt_event (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    attempt_id  uuid        NOT NULL REFERENCES attempt (id) ON DELETE CASCADE,
    type        varchar(24) NOT NULL,
    -- 1-based position of the question on screen when it happened; null when not known
    question_no integer,
    occurred_at timestamptz NOT NULL,
    -- whether it used up one of the student's warnings
    counted     boolean     NOT NULL DEFAULT false,
    CONSTRAINT ck_attempt_event_type CHECK (type IN (
        'tab_hidden', 'tab_visible', 'window_blur', 'window_focus', 'fullscreen_exit', 'fullscreen_enter',
        'copy_attempt', 'paste_attempt', 'context_menu', 'no_face', 'multiple_faces', 'face_away',
        'camera_lost', 'second_session', 'consent_given', 'camera_denied'))
);
CREATE INDEX ix_attempt_event_attempt ON attempt_event (attempt_id, occurred_at);

-- A teacher can give one student extra time and/or no camera for one test.
CREATE TABLE proctoring_exemption (
    assessment_id uuid        NOT NULL REFERENCES assessment (id) ON DELETE CASCADE,
    student_id    uuid        NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    extra_minutes integer     NOT NULL DEFAULT 0,
    no_camera     boolean     NOT NULL DEFAULT false,
    note          varchar(200),
    created_by    uuid        NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    created_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (assessment_id, student_id),
    CONSTRAINT ck_exemption_minutes CHECK (extra_minutes BETWEEN 0 AND 180)
);

-- A person's decision about an attempt's events. Alerts are signals for review, not proof.
CREATE TABLE attempt_review (
    attempt_id  uuid PRIMARY KEY REFERENCES attempt (id) ON DELETE CASCADE,
    outcome     varchar(20) NOT NULL,
    note        varchar(1000),
    reviewed_by uuid        NOT NULL REFERENCES app_user (id) ON DELETE CASCADE,
    reviewed_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT ck_attempt_review_outcome CHECK (outcome IN ('no_issue', 'needs_discussion', 'escalate'))
);

-- Assessments made before this phase: derive the level from what the teacher had switched on.
UPDATE assessment SET proctoring = proctoring || jsonb_build_object(
    'level', CASE
        WHEN (proctoring ->> 'cameraRequired')::boolean THEN 'strict'
        WHEN (proctoring ->> 'fullScreenRequired')::boolean OR (proctoring ->> 'tabSwitchLogging')::boolean THEN 'basic'
        ELSE 'off' END,
    'autoSubmit', false,
    'allowBasicFallback', false)
WHERE NOT proctoring ? 'level';

-- The flags were registered in Phase 0; give them the names the screens use.
UPDATE feature_flag SET name = 'Integrity reports',
    description = 'Faculty see each attempt''s events and warnings and record a review outcome. Events are signals for review, not proof.'
WHERE key = 'proctoring.review';
UPDATE feature_flag SET name = 'Camera proctoring',
    description = 'Strict tests check for a face in the browser, about once a second. Video never leaves the device.'
WHERE key = 'proctoring.camera_check';
UPDATE feature_flag SET
    description = 'Consent, full screen, tab switch detection and blocked copy and paste during a test, with a warning limit.'
WHERE key = 'proctoring.monitoring';
