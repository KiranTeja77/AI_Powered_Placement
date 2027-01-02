# Feature flags

PlaceWise has a feature manager. Every feature an admin can switch is one row in the `feature_flag`
table. A feature that is off is **unreachable**: the API answers 404 and the web app shows its normal
404 page, so it is not merely hidden. Admins switch features at **`/admin/features`**.

Features that already work (resume analyzer, job match, AI insights, Gemini advice, career
interests, admin charts) are **on**. Every feature planned for the later phases of Milestone 2 is
**off** until an admin turns it on. A flag is registered when its phase is merged.

## All flags

| Module | Key | Name | Default | Roles | Needs |
| --- | --- | --- | --- | --- | --- |
| Resume and career | `resume.analyzer` | Resume analyzer | On | Student | — |
| Resume and career | `resume.jd_match` | Job description match | On | Student | Resume analyzer |
| Resume and career | `resume.ai_insights` | AI insights | On | Student | Resume analyzer |
| Resume and career | `resume.ai_advice` | Gemini career advice | On | Student | Resume analyzer |
| Resume and career | `career.interests` | Career interests | On | Student | — |
| Resume and career | `resume.best_fit` | Best-fit roles | Off | Student | Resume analyzer |
| Resume and career | `resume.upload` | Resume upload (PDF/OCR) | Off | Student | Resume analyzer |
| Administration | `admin.charts` | Admin overview charts | On | Admin | — |
| Administration | `admin.audit` | Audit log | Off | Admin | — |
| Administration | `admin.settings` | Platform settings | Off | Admin | — |
| Administration | `admin.departments` | Department management | Off | Admin | — |
| Assessments | `assessments.question_bank` | Question bank | Off | Faculty | — |
| Assessments | `assessments.mock_tests` | Mock tests | Off | Faculty, Student | Question bank |
| Assessments | `assessments.results` | Results and progress | Off | Student | Mock tests |
| Coding | `coding.practice` | Coding practice | Off | Student | — |
| Coding | `coding.authoring` | Problem authoring | Off | Faculty, Admin | Coding practice |
| Coding | `coding.in_assessments` | Coding questions in tests | Off | Faculty, Student | Coding practice, Mock tests |
| Proctoring | `proctoring.monitoring` | Proctoring | Off | Faculty, Student | Mock tests |
| Proctoring | `proctoring.review` | Integrity reports | Off | Faculty | Proctoring |
| Proctoring | `proctoring.camera_check` | Camera proctoring | Off | Student | Proctoring |
| Learning | `learning.catalogue` | Training catalogue | Off | Student | — |
| Learning | `learning.roadmap` | Roadmaps | Off | Student | Resume analyzer |
| Learning | `learning.recommendations` | Recommendations | Off | Student | Roadmaps |
| Learning | `learning.ai_plan` | AI roadmap notes | Off | Student | Roadmaps, Gemini advice |
| Interviews | `interviews.mock` | AI mock interviews | Off | Student | — |
| Interviews | `interviews.voice` | Voice answers | Off | Student | AI mock interviews |
| Mentoring | `mentoring.assignments` | Mentor assignment | Off | Admin | — |
| Mentoring | `mentoring.faculty` | Faculty mentoring | Off | Faculty, Student | Mentor assignment |
| Placements | `tp.academic_import` | Academic data import | Off | T&P | — |
| Placements | `tp.drives` | Drives and eligibility | Off | T&P, Student | — |
| Placements | `tp.shortlists` | Shortlists and exports | Off | T&P | Drives and eligibility |
| Placements | `tp.placements` | Placement tracking | Off | T&P | Drives and eligibility |
| Placements | `tp.analytics` | Placement analytics | Off | T&P | — |
| Recruiter and platform | `recruiter.portal` | Recruiter portal | Off | Recruiter, T&P | Drives and eligibility, Shortlists and exports |
| Recruiter and platform | `notifications.inbox` | Notifications | Off | All | — |
| Recruiter and platform | `notifications.email` | Notification emails | Off | All | Notifications |

"On" means switched on in a fresh database. The roles column says who sees the feature; "All" means
every role. A feature is available to a person only when it is on, their role is listed, and
everything it needs is on too.

## Rules

- **Dependencies are enforced by the API.** A flag cannot be turned on while something it needs is
  off (409 `dependency_off`). Proctoring, for example, needs Mock tests, and Mock tests needs the
  Question bank.
- **Turning a parent off turns its children off.** The API answers 409 `cascade_required` with the
  list of affected flags until the request repeats with `confirmCascade: true`. The admin page shows
  a confirmation dialog that names everything that goes with it.
- **Every change is written to the audit trail** (`audit_event`): who, when, and old to new. The page
  shows the latest changes under "Recent changes".
- **Presets** are named snapshots of every switch, such as "Review 1". Applying one shows exactly what
  will change first. A flag a preset leaves on while something it needs is off stays off, and the
  preview says so. Flags a preset does not mention keep their state.

## What is gated today

| Layer | How |
| --- | --- |
| API | `@RequiresFeature("key")` on a controller or a method. A method's annotation wins over its class's. The check runs after authentication and role checks, so a caller who is not allowed still gets 401 or 403, and an allowed caller of a feature that is off gets 404. |
| Web routes | `<FeatureRoute flag=...>` around the route element. |
| Web nav and search | Each nav item names its flag; items whose flag is off disappear from the sidebar, the mobile menu and the page search. A section heading with nothing visible disappears too. |
| Cards and buttons | `<FeatureGate flag=...>`; `useFeature(key)` where a hook is needed. |

The three assessment flags (Phase 2) switch on real screens and endpoints:

- `assessments.question_bank`: `/f/questions` and the question form, `/api/v1/faculty/questions`.
- `assessments.mock_tests`: `/f/assessments` (list, builder, results and marking) and
  `/s/assessments` (list, start, take), `/api/v1/faculty/assessments`, `/api/v1/faculty/attempts` and
  `/api/v1/student/assessments`.
- `assessments.results`: `/s/results/:attemptId`, `/s/progress`, the latest scores on `/s`,
  `/api/v1/student/attempts/{id}/result`, `/progress/topics` and `/scores`. With it off, a finished
  test returns the student to the list and shows "Submitted" without a score.

Proctoring (Phase 4) is a deterrent, not proof, and the screens say so. Each test has a level set by
faculty: Off, Basic or Strict.

- `proctoring.monitoring` (Proctoring): the level setting in the test builder, the consent screen,
  the warnings and the events. Basic requires full screen (a prompt to return when it is left),
  logs tab and window switches and blocks copy, paste and right-click on questions (allowed in the
  coding area). The teacher sets a warning limit (default 5) and can submit the test when it is
  reached. Each event is the type, the time and the question number, nothing else. A student sees
  their own list after the attempt.
- `proctoring.camera_check` (Camera proctoring): makes a Strict test use the camera. The face
  detector (MediaPipe Tasks Vision, files served from this site, no CDN) runs in the browser about
  once a second and reports only "no face" (3 s), "more than one face" (2 s) or "looking away" (5 s).
  No video, frame or picture is uploaded or stored. With the flag off a Strict test runs at Basic.
  When the camera is denied the student can continue at Basic only if the teacher allowed that for
  the test.
- `proctoring.review` (Integrity reports): `/f/proctoring` with the per-test table, each attempt's
  timeline, counts, review outcome and notes, and per-student exemptions (extra time, no camera).

These apply to every mock test, proctored or not, and need no flag: the server keeps the time and
submits at time-up even if the tab is closed, answers are saved on change and every 20 seconds, a
second tab or device pauses the first (and logs an event when the test is proctored), and each
student gets their own seeded order of questions and options.

Notes on three flags:

- `resume.ai_insights` hides the "AI insights" tab. The data is part of the analysis response, so this
  flag is a screen switch, not an endpoint switch.
- `admin.departments` hides the "Add department" and "Edit" buttons. The department list itself is
  real and always visible.
- `notifications.inbox` hides the bell and `/notifications`.

## Presets

A preset is a saved set of switches that an admin can apply in one click from `/admin/features`
(the page shows what will change first). Presets are stored in the database, not in the code, so a
fresh database has none. These are the ones this project uses.

### Review 0 — as last review

Brings back what the review panel saw at the end of Milestone 1: the real features, plus every
screen that was then a designed empty state (student, faculty, T&P, recruiter, notifications, audit
log, settings). A UI-only screen that is switched on still shows its empty state until its phase is
built. This preset is applied on the local dev database as the starting state.

- **On (27):** every flag except the six below, and except `learning.recommendations`, which Phase 5
  added after the preset was saved. Applying the preset leaves a flag it does not name as it is.
- **Off (6):** the flags that gate no screen that existed at that review and that belong to features
  built in the phases: `resume.upload`, `coding.in_assessments`, `proctoring.camera_check`,
  `learning.ai_plan`, `interviews.voice`, `notifications.email`.
  `mentoring.assignments` is on because Faculty mentoring needs it; it gates no screen yet.

To recreate it on another database: sign in as an admin, open `/admin/features`, switch the six
flags above off and everything else on, then "Save current state" with the name
`Review 0 — as last review`.

A flag that is on because of this preset starts to show the real feature when its phase is
merged, since the switch is the same one. Turn it off at `/admin/features` to hide it again.

## Notes on single flags

- **`resume.upload`** (Phase 1): adds "Upload resume" to `/s/resume` (PDF, DOCX, PNG, JPG, WEBP; 5 MB,
  4 pages). The student must read and fix the extracted text before it is analyzed. With the flag off
  the upload endpoints answer 404 and `/s/resume` shows only the paste form. Files live on the
  `resume-files` Docker volume, never in the database.

- **`resume.best_fit`** (Phase 1.5): adds a "Best-fit roles" section at the top of `/s/resume/:id`: the
  top three roles of the whole catalogue (technical or not) with their readiness, the core skills matched,
  the main gap and an "Add to my interests" button, and the Gemini advice card directly under it. The
  flag gates only that section. The 38 non-technical skills, the 8 non-technical roles and the
  Technical / Non-technical grouping of the role picker and `/s/career` are data and apply with the flag
  off. It was registered after the "Review 0" preset was saved, so that preset does not mention it and it
  starts off; switch it on at `/admin/features`.

## Adding a flag

1. Add a row in a new Flyway migration (`feature_flag`: key, name, description, module, enabled,
   allowed roles, dependencies, sort order). New features start **off**. Never edit an applied
   migration, and never re-seed `enabled`, because an admin may have changed it.
2. Put `@RequiresFeature("your.key")` on the endpoint or controller.
3. Add the key to `apps/web/src/features/flags/keys.ts`, then name it in `nav.ts`, wrap the route in
   `FeatureRoute`, and wrap cards or buttons in `FeatureGate`.
4. A dependency must have a smaller `sort_order` than the flags that need it.

## How the web app learns the flags

`GET /api/v1/features` returns the keys that are on for the signed-in user's role. The app loads it
after sign-in, reloads it when the window regains focus and every minute, and refreshes it at once
when an admin changes a flag in the same browser. A flag is treated as off until the answer arrives.

## Tests

- API: `FeatureControllerIntegrationTest` (404 when off, dependency and cascade rules, presets,
  audit).
- Web: `features/flags/__tests__` (gates, routes, nav) and `features/admin/features/__tests__` (the
  admin page). Unit tests run with every flag on; the flag tests turn that off.
- End to end: the e2e setup turns every flag on so the whole suite can visit every screen.
  `e2e/features.spec.ts` runs alone, after the others, as the `features` project: an admin switches
  Mock tests off, a student loses it, and a saved preset brings it back.
