-- The "Best-fit roles" section at the top of an analysis. Off by default: the roles and skills it
-- draws on are always in the catalogue, only the section is switched.
INSERT INTO feature_flag (key, name, description, module, enabled, allowed_roles, depends_on, sort_order) VALUES
('resume.best_fit', 'Best-fit roles',
 'A section at the top of each analysis ranking the roles of the whole catalogue that the resume fits best, technical or not.',
 'Resume and career', false, '{STUDENT}', '{resume.analyzer}', 25)
ON CONFLICT (key) DO NOTHING;
