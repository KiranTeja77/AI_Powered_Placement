-- Feature manager: one row per feature an admin can switch on or off, saved presets of those
-- switches, and an audit trail of who changed what.

-- allowed_roles lists the roles that may see the feature; empty means every role. depends_on lists the
-- flags that must be on for this one to be on. The application keeps both rules true.
CREATE TABLE feature_flag (
    key           text PRIMARY KEY,
    name          text        NOT NULL,
    description   text        NOT NULL,
    module        text        NOT NULL,
    enabled       boolean     NOT NULL DEFAULT false,
    allowed_roles text[]      NOT NULL DEFAULT '{}',
    depends_on    text[]      NOT NULL DEFAULT '{}',
    sort_order    integer     NOT NULL DEFAULT 0,
    updated_by    uuid,
    updated_at    timestamptz NOT NULL DEFAULT now()
);

-- A named snapshot of every flag's state, e.g. "Review 1". flags maps a flag key to true or false.
CREATE TABLE feature_preset (
    id          uuid PRIMARY KEY DEFAULT uuidv7(),
    name        text        NOT NULL,
    description text        NOT NULL DEFAULT '',
    flags       jsonb       NOT NULL,
    created_by  uuid,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_feature_preset_name ON feature_preset (lower(name));

-- Who did what, when. Feature changes write here first; the audit screen reads it later.
-- actor_id, updated_by and created_by are plain ids with no foreign key on purpose: the trail must
-- outlive the account, and actor_label keeps the e-mail the account had at the time.
CREATE TABLE audit_event (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    actor_id     uuid,
    actor_label  text        NOT NULL,
    action       text        NOT NULL,
    target_type  text        NOT NULL,
    target_key   text        NOT NULL,
    details      jsonb       NOT NULL DEFAULT '{}'::jsonb,
    created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_audit_event_time ON audit_event (created_at DESC);
CREATE INDEX ix_audit_event_target ON audit_event (target_type, target_key, created_at DESC);

-- Features that exist today are on. Everything planned for later phases is off until an admin
-- switches it on. enabled is NOT re-seeded: this is a versioned migration, so it runs once.
INSERT INTO feature_flag (key, name, description, module, enabled, allowed_roles, depends_on, sort_order) VALUES
-- Resume and career (built)
('resume.analyzer',   'Resume analyzer',
 'Paste resume text and get sections, skills with evidence, role readiness, quality checks and suggestions.',
 'Resume and career', true,  '{STUDENT}', '{}', 10),
('resume.jd_match',   'Job description match',
 'Compare a pasted job description with an analysis: match percentage, matched, missing and extra skills.',
 'Resume and career', true,  '{STUDENT}', '{resume.analyzer}', 20),
('resume.ai_insights', 'AI insights',
 'The AI insights tab: predicted career category, meaning-level role fit and how the analysis layers work.',
 'Resume and career', true,  '{STUDENT}', '{resume.analyzer}', 30),
('resume.ai_advice',  'Gemini career advice',
 'Role recommendations from Gemini, grounded in the structured analysis and checked in code.',
 'Resume and career', true,  '{STUDENT}', '{resume.analyzer}', 40),
('career.interests',  'Career interests',
 'Save the roles a student is aiming for, used to pre-select targets in the analyzer.',
 'Resume and career', true,  '{STUDENT}', '{}', 50),
('resume.upload',     'Resume upload (PDF/OCR)',
 'Upload a PDF, Word file or photo of a resume, extract its text and review it before analysis.',
 'Resume and career', false, '{STUDENT}', '{resume.analyzer}', 60),

-- Administration (built)
('admin.charts',      'Admin overview charts',
 'New accounts, users by role, students by department and sign-in activity on the admin overview.',
 'Administration', true,  '{ADMIN}', '{}', 110),
('admin.audit',       'Audit log',
 'Search who signed in, changed roles, imported data, approved shortlists and switched features.',
 'Administration', false, '{ADMIN}', '{}', 120),
('admin.settings',    'Platform settings',
 'Retention periods, proctoring defaults, password policy, AI switches and daily AI limits.',
 'Administration', false, '{ADMIN}', '{}', 130),
('admin.departments', 'Department management',
 'Create, rename and retire departments.',
 'Administration', false, '{ADMIN}', '{}', 140),

-- Assessments
('assessments.question_bank', 'Question bank',
 'Faculty write, review and tag questions by topic, department and difficulty.',
 'Assessments', false, '{FACULTY}', '{}', 210),
('assessments.mock_tests',    'Mock tests',
 'Faculty publish timed assessments; students take them with a server-side timer and autosave.',
 'Assessments', false, '{FACULTY,STUDENT}', '{assessments.question_bank}', 220),
('assessments.results',       'Results and progress',
 'Scores, per-topic breakdown, answer review and progress across attempts.',
 'Assessments', false, '{STUDENT}', '{assessments.mock_tests}', 230),

-- Coding practice
('coding.practice',        'Coding practice',
 'Practice problems with a code editor, sample tests, hidden tests and verdicts.',
 'Coding', false, '{STUDENT}', '{}', 310),
('coding.in_assessments',  'Coding questions in tests',
 'Use coding problems as questions inside a mock test.',
 'Coding', false, '{FACULTY,STUDENT}', '{coding.practice,assessments.mock_tests}', 320),

-- Proctoring
('proctoring.monitoring',   'Proctoring',
 'Consent, full screen and event logging during a test: tab changes, blur, copy and paste, inactivity.',
 'Proctoring', false, '{FACULTY,STUDENT}', '{assessments.mock_tests}', 410),
('proctoring.review',       'Proctoring review queue',
 'Faculty review attempts with event counts and timelines. Alerts are signals for review, not proof.',
 'Proctoring', false, '{FACULTY}', '{proctoring.monitoring}', 420),
('proctoring.camera_check', 'Camera presence check',
 'Optional presence check that runs in the browser only. Nothing is recorded or uploaded.',
 'Proctoring', false, '{STUDENT}', '{proctoring.monitoring}', 430),

-- Learning
('learning.catalogue',  'Training catalogue',
 'Tracks, lesson notes and curated free resources per department.',
 'Learning', false, '{STUDENT}', '{}', 510),
('learning.roadmap',    'Learning roadmap',
 'A weekly plan built from resume gaps, weak test topics and unsolved coding topics.',
 'Learning', false, '{STUDENT}', '{learning.catalogue}', 520),
('learning.ai_plan',    'AI-written roadmap text',
 'Gemini turns the structured plan into friendlier text and may only reference existing tasks.',
 'Learning', false, '{STUDENT}', '{learning.roadmap}', 530),

-- Interviews
('interviews.mock',  'AI mock interviews',
 'Practice technical, HR and behavioural interviews with feedback on a fixed rubric.',
 'Interviews', false, '{STUDENT}', '{}', 610),
('interviews.voice', 'Voice answers',
 'Answer interview questions by speaking, using the browser''s speech recognition.',
 'Interviews', false, '{STUDENT}', '{interviews.mock}', 620),

-- Mentoring
('mentoring.assignments', 'Mentor assignment',
 'Admins assign students to faculty mentors.',
 'Mentoring', false, '{ADMIN}', '{}', 710),
('mentoring.faculty',     'Faculty mentoring',
 'Student 360 view, notes, assigned practice and follow-ups for assigned students.',
 'Mentoring', false, '{FACULTY,STUDENT}', '{mentoring.assignments}', 720),

-- Placements
('tp.academic_import', 'Academic data import',
 'Import verified CGPA, backlogs and graduation year from a CSV matched by roll number.',
 'Placements', false, '{TP_HEAD}', '{}', 810),
('tp.drives',          'Drives and eligibility',
 'Create drives with criteria, see eligibility per student with met, not met and unknown, and apply.',
 'Placements', false, '{TP_HEAD,STUDENT}', '{}', 820),
('tp.shortlists',      'Shortlists and exports',
 'Shortlist consented students, approve with confirmation and export to Excel and PDF.',
 'Placements', false, '{TP_HEAD}', '{tp.drives}', 830),
('tp.placements',      'Placement tracking',
 'Track each stage per student and drive, with placement statistics.',
 'Placements', false, '{TP_HEAD}', '{tp.drives}', 840),
('tp.analytics',       'Placement analytics',
 'Department by topic gap heatmap, readiness by department, participation and placement rate.',
 'Placements', false, '{TP_HEAD}', '{}', 850),

-- Recruiter and platform
('recruiter.portal',   'Recruiter portal',
 'Recruiters see only approved, consented candidates for their drives and update stage outcomes.',
 'Recruiter and platform', false, '{RECRUITER,TP_HEAD}', '{tp.drives,tp.shortlists}', 910),
('notifications.inbox', 'Notifications',
 'In-app inbox and bell count for tests, results, feedback, drives and stage updates.',
 'Recruiter and platform', false, '{}', '{}', 920),
('notifications.email', 'Notification emails',
 'Send the same notifications by email, with per-user preferences.',
 'Recruiter and platform', false, '{}', '{notifications.inbox}', 930);
