-- Roles are grouped as technical or non-technical, so the role picker and the career page can
-- show them in two lists. The value comes from the "group" field of roles.json, which the
-- repeatable catalogue migration writes; the default only covers rows that exist before it runs.
ALTER TABLE job_role
    ADD COLUMN role_group varchar(20) NOT NULL DEFAULT 'technical',
    ADD CONSTRAINT ck_job_role_group CHECK (role_group IN ('technical', 'non_technical'));
