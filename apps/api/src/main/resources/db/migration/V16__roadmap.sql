-- Phase 5: a weekly preparation plan per student, built in code from their own data.

-- The flags. "Learning roadmap" becomes "Roadmaps" and needs only the resume analyzer (the training
-- catalogue is a separate, later feature). "AI-written roadmap text" becomes "AI roadmap notes" and also
-- needs the Gemini advisor. "Recommendations" is new. All stay off until an admin turns them on.
UPDATE feature_flag
   SET name = 'Roadmaps',
       description = 'A week-by-week plan built from resume skill gaps, weak test topics and unsolved coding topics.',
       depends_on = '{resume.analyzer}'
 WHERE key = 'learning.roadmap';

UPDATE feature_flag
   SET name = 'AI roadmap notes',
       description = 'Gemini adds a short summary and a tip per week from the plan, and may only mention skills, problems and tests that are in it.',
       depends_on = '{learning.roadmap,resume.ai_advice}'
 WHERE key = 'learning.ai_plan';

INSERT INTO feature_flag (key, name, description, module, enabled, allowed_roles, depends_on, sort_order) VALUES
('learning.recommendations', 'Recommendations',
 'A card on the student overview with the next best actions from the roadmap, each with its reason.',
 'Learning', false, '{STUDENT}', '{learning.roadmap}', 525)
ON CONFLICT (key) DO NOTHING;

-- One plan per student. week 1 starts on starts_on (a Monday).
CREATE TABLE roadmap_plan (
    id              uuid PRIMARY KEY DEFAULT uuidv7(),
    student_id      uuid        NOT NULL UNIQUE REFERENCES student (user_id) ON DELETE CASCADE,
    weekly_hours    integer     NOT NULL,
    target_date     date,
    starts_on       date        NOT NULL,
    -- the analysis the skill gaps came from
    analysis_id     uuid,
    generated_at    timestamptz NOT NULL,
    replanned_at    timestamptz NOT NULL,
    -- tasks that did not fit before the target date
    unscheduled     integer     NOT NULL DEFAULT 0,
    -- Gemini's notes, only ever about tasks in the plan; null when off or not asked for
    notes           jsonb,
    notes_at        timestamptz,
    CONSTRAINT ck_roadmap_hours CHECK (weekly_hours BETWEEN 2 AND 40)
);

CREATE TABLE roadmap_task (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    plan_id      uuid          NOT NULL REFERENCES roadmap_plan (id) ON DELETE CASCADE,
    week_no      integer       NOT NULL,
    position     integer       NOT NULL,
    kind         varchar(16)   NOT NULL,
    -- what the task is about: a skill slug, a practice problem or assessment id, a topic, a suggestion id
    ref          varchar(80)   NOT NULL,
    title        varchar(200)  NOT NULL,
    reason       varchar(400)  NOT NULL,
    priority     varchar(8)    NOT NULL,
    score        numeric(5, 2) NOT NULL,
    minutes      integer       NOT NULL,
    -- [{"title": "...", "url": "..."}] or a link inside this app
    links        jsonb         NOT NULL DEFAULT '[]'::jsonb,
    status       varchar(8)    NOT NULL DEFAULT 'planned',
    done_by      varchar(8),
    done_at      timestamptz,
    -- set when a missed task was moved forward by a re-plan
    moved_from   integer,
    CONSTRAINT ck_roadmap_task_kind CHECK (kind IN ('learn', 'project', 'practice', 'mock_test', 'revision', 'resume_fix')),
    CONSTRAINT ck_roadmap_task_priority CHECK (priority IN ('high', 'medium', 'low')),
    CONSTRAINT ck_roadmap_task_status CHECK (status IN ('planned', 'done')),
    CONSTRAINT ck_roadmap_task_done_by CHECK (done_by IS NULL OR done_by IN ('auto', 'manual'))
);
CREATE INDEX ix_roadmap_task_plan ON roadmap_task (plan_id, week_no, position);
