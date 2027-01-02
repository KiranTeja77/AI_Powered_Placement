# PlaceWise — AI-Powered Placement Preparation & Recruitment System

A centralized platform where college students (every department) prepare for technical and
non-technical placements, take secure assessments, see their weak areas, get faculty guidance,
and are matched to campus recruitment drives. Faculty mentor assigned students, the T&P (Training
& Placement) team manages drives and shortlists, admins manage users, and recruiters see only
approved candidates.

"PlaceWise" is a working name. Rename freely.

---

## Milestone scope (Milestone 1 table below; Milestone 2 plan after it) — read before every task

| Area             | What to build now                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Frontend         | **Every screen for every role**, responsive (375 / 768 / 1280+), light + dark                                                                                      |
| Authentication   | **Complete and real**: student registration, login, logout, refresh tokens, forgot/reset password, change password, role-based route guards and API authorization  |
| Resume analyzer  | **Real backend** (pasted text, or a PDF, Word file or image behind the `resume.upload` flag): sections, skills with evidence, skill gap per target role, quality checks, suggestions, history, job-description match, optional AI bullet rewrite. The page also explains how the analysis works |
| Role catalogue   | Real (seeded in DB, served by API)                                                                                                                                 |
| Admin users list | Real (lists users from DB)                                                                                                                                         |
| Everything else  | **UI only. No mock or fake data.** Screens render zero records with a designed empty state, each with a faint layout preview                                          |
| Demo mode        | Off by default. `VITE_DEMO_MODE=true` (docker-compose `demo` profile only) makes the pending hooks return clearly labelled sample data from `src/demo/`            |
| Proctoring       | Real since Phase 4 (flags off by default): levels Off / Basic / Strict per test, consent, event logging (type, time, question number only), warnings, integrity reports. Video is processed in the browser and never sent or stored |

Resume input is **pasted text** by default. File upload (PDF, DOCX, PNG, JPG, WEBP; 5 MB, 4 pages; type
checked from the first bytes; scanned pages and photos read with Tesseract OCR) is Milestone 2 Phase 1, behind
the `resume.upload` flag, **off by default**. The student always reviews and can edit the extracted text
before it is analyzed, and the analyzer never sees a file that was not first read and shown to them. The only language model in the product is
Gemini, used by the career advisor described below. It never sees the resume text, and every score
comes from the rule engine.

**Hybrid AI program (in progress, phase by phase; see `docs/ml-report.md`).** The rule engine stays the
precise, explainable base layer. Four optional layers are being added on top: semantic skill matching
(sentence embeddings), a trained resume category classifier, a trained skill NER model, and LLM feedback.
Rules for every layer: each sits behind its own feature flag and with all flags off the analyzer behaves
exactly as before; no layer invents a skill (what it finds and the rules did not is an AI suggestion with
evidence and confidence that counts toward scores only after the student confirms it); models are pinned,
loaded once at startup and baked into the image; training code lives in `apps/ai-service/ml/`; and
`apps/ai-service/ml/eval/` is a held-out evaluation set that no model or rule is ever tuned on.

Status: the semantic layer (pre-trained `all-MiniLM-L6-v2`) is built and measured. Its skill suggestions
(`ML_SEMANTIC_ENABLED`, default off) did not beat the rules on the held-out set with MiniLM, bge-small or
e5-small, so they stay off and are reported as a negative result. Its meaning-level scores (role fit, job
description similarity, best matching sentence per requirement; `ML_SEMANTIC_SIMILARITY_ENABLED`, default
on) are kept. Thresholds are tuned on `apps/ai-service/ml/dev/` only. The trained resume category classifier (`ML_CLASSIFIER_ENABLED`, default off: TF-IDF + linear SVM on
ResumeAtlas, MIT, test accuracy 0.832, macro F1 0.834, text cleaned of personal strings and names before training) is built; its labels are US job titles that do not
map to our roles, so it is a read-only signal that never changes a score. The skill NER layer (`ML_NER_ENABLED`, default off: spaCy NER trained on weak labels from the rule
dictionary) is built and measured: rules + NER F1 0.919 against 0.917 for the rules (v1.1; rules v1.2 now score 0.919 after the profile-link fix), one extra skill, so it is
reported as a negative result; it also lists new-skill candidates for the team to review and never scores
anything. The product integration is done: the report has an "AI insights" tab (predicted field with its top words, meaning-level fit beside the rule readiness, how the layers work) and the job match shows semantic similarity and the closest resume sentence per requirement. The final comparison and the negative results are in `docs/ml-report.md`. The only LLM feature is the Gemini career advisor below; there is no other LLM layer. The API waits
10 s for the analyzer, or `AI_SERVICE_TIMEOUT` (20 s whenever an ML or LLM flag is on).

**AI career advisor (Gemini).** `POST /recommend-roles` in `ai-service` asks a Gemini Flash model
(`GEMINI_MODEL`, default `gemini-3.8-flash`, key from `GEMINI_API_KEY`) for up to five role
recommendations, grounded only in the structured analysis (skills with strength and evidence sentences,
sections, readiness, the classifier's categories), with e-mails, phone numbers and links removed. The
resume text is never sent. Behind `LLM_ENABLED` (off in code; on in docker-compose when `GEMINI_API_KEY`
is set), through a provider interface (`app/llm/provider.py`). Every cited skill id, every quotation and
every catalogue role id is checked in code against the input; a recommendation that fails is dropped and
counted, and a missing key, quota or outage returns nothing so the page works without it. The API caches
the advice per analysis, allows 20 requests per student per day (`app.llm.daily-limit`), and the card on
`/s/resume/:id` is hidden when the model is off. On Gemini's free tier Google may use requests to improve
its products, which is why only the de-identified structured analysis is sent. Scores still come only
from the rule engine.

**Milestone 2: full functionality, module by module (in progress).** The project now moves from "UI only"
to real backends, one phase at a time, in this order: 0 feature manager, 1 resume upload with OCR,
2 question bank and mock tests, 3 coding practice, 4 proctoring, 5 roadmap and learning, 6 AI mock
interviews, 7 faculty mentoring, 8 T&P drives and eligibility, 9 recruiter, notifications, audit and
settings, 10 demo data and release. Rules for it:

- **Every new feature sits behind a feature flag** (Phase 0: `feature_flag` table, `@RequiresFeature`
  on the backend, `FeatureGate` / `useFeature` on the web). A flag is registered when its phase is
  merged and is **off by default**; an admin switches it on at `/admin/features`. A disabled feature is
  unreachable (the API answers 404, the web shows the normal 404 page), not just hidden. Features that
  already exist are on. Flags can depend on other flags; the API refuses to turn a flag on while a
  dependency is off, and turning a parent off turns its children off.
- **Real backends only.** When a feature is built, replace its `pending.ts` hook with a real API call.
  A screen whose flag is off still follows the "no mock data" rule below.
- Owner and role checks on every endpoint. Never log resume text, answers, code submissions or
  proctoring details beyond what a feature needs.
- Libraries approved for Milestone 2, to be added only in the phase that needs them: ai-service
  `pdfplumber`, `python-docx`, `pypdfium2`, `pytesseract`, `Pillow` (OpenCV was dropped: image clean-up uses Pillow and numpy); API Apache
  POI (Excel export), OpenPDF or similar (PDF export), Spring WebSocket only if needed; Docker images
  tesseract (inside the ai-service image) and Piston (`engineer-man/piston`, code execution); web
  `@mediapipe/tasks-vision` (Apache-2.0, Phase 4 camera check; the WASM and the face model are served from
  this site, never a CDN). Ask before adding anything else.
- Each phase ends with a stop: a summary and screenshots of the main new screens, then the next phase
  starts only on the user's word.

Built so far: Phase 0 (feature manager), Phase 1 (resume upload with OCR, flag `resume.upload`, off by
default), Phase 1.5 (non-technical roles: taxonomy 1.3 with 495 skills, 22 roles of which 8 are
non-technical, a ranked `best_fit` list in the analyzer, the grouped role picker, and the "Best-fit
roles" section on the report behind the flag `resume.best_fit`, off by default) and Phase 2 (question
bank, timed mock tests, scoring, results and progress, behind `assessments.question_bank`,
`assessments.mock_tests` and `assessments.results`, all off by default). Phase 2 in short: faculty write
questions and build, publish and mark assessments; a seeded bank of 150 original questions is read
only; students take a test with a server-side timer, autosave, resume after a refresh and auto-submit
at time-up; MCQ and numeric answers are scored by the server, short answers wait for a teacher; a
question or assessment is frozen once a student has started.
Phase 3 (coding practice, flags `coding.practice`, `coding.authoring` and `coding.in_assessments`, all off
by default): students solve 40 original problems in Python, Java, C++ or JavaScript in the browser, run
code on the sample tests and submit against hidden tests; code runs in a self-hosted Piston container
(privileged, no network, 2 s and 256 MB per test, local and CI only, see `docs/coding-practice.md`);
faculty and admins write problems and tests; a coding question in a mock test can point at a practice
problem and is marked from the student's best submission made during the attempt.
Phase 4 (proctoring, flags `proctoring.monitoring`, `proctoring.camera_check` and `proctoring.review`, all
off by default): each test has a level (Off, Basic or Strict) and a warning limit with optional auto-submit;
the browser logs tab and window switches, full-screen exits and blocked copy, paste and right-click, and in a
Strict test a face check (MediaPipe Tasks Vision, self-hosted WASM and model, about 1 frame a second, no
video or image leaves the device); only the event type, time and question number go to the server;
a consent screen is required first; faculty get integrity reports, review outcomes and per-student
exemptions; every mock test gets a server-authoritative timer, one active session per attempt and
per-student shuffled questions. Alerts are signals for review, not proof.

Phase 5 (roadmap and recommendations, flags `learning.roadmap`, `learning.recommendations` and
`learning.ai_plan`, all off by default; see `docs/roadmap.md`): a deterministic planner in code (priority =
importance weight x gap size x weakness from test and coding results) turns resume gaps, weak test topics and
unsolved coding topics into a week-by-week plan within the student's weekly hours, with prerequisites first,
a test or revision every second week and a reason on every task; tasks tick themselves from the student's own
activity, and a re-plan keeps what is done and moves what was missed; the dashboard shows the next best actions;
optional Gemini notes are written from the de-identified plan only and every id and skill they name is
checked in code.

Not built yet (each arrives with its phase and flag): mock
interviews, mentoring, eligibility engine, exports, recruiter access control, notification delivery,
audit log page, settings.

### The "no mock data" rule

This holds whenever `VITE_DEMO_MODE` is off, which is the default and the only mode in CI and
production. Demo mode (see the scope table) is the single, labelled exception: sample data lives only
in `apps/web/src/demo/`, shows a "Demo data" badge in the top bar, never saves anything, and a test
proves it is absent when the flag is off.

- Never create fixture files, fake students, fake scores, fake companies or placeholder charts.
- A screen whose backend does not exist yet uses a hook from `apps/web/src/lib/api/pending.ts`
  that returns an empty result (`[]`, `null`, or `{ items: [], total: 0 }`) **without a network call**,
  with a `// TODO(api): GET /api/v1/...` comment naming the intended endpoint and response type.
- Stat cards show `—` (em dash), never `0%` or invented numbers.
- Charts with no data render the empty state, not an empty axis. Empty sections may sit in front of
  a faint, non-interactive, labelled "Preview" of their layout (grey skeleton rows or bars), never numbers.
- Forms (e.g. "Create drive", "New question") are fully built and validated with Zod; on submit
  they show a toast "Saving isn't available yet" and do not pretend to succeed.

---

## Repo layout

```
apps/
  web/          React 19 + TypeScript + Vite
  api/          Spring Boot 4.1, Java 21 — core API, auth, resume endpoints
  ai-service/   Python 3.12 FastAPI — resume analyzer (internal only)
docs/           architecture.md, api.md, design-system.md, resume-analyzer.md, decisions/
docker-compose.yml   postgres:18, mailpit, api, ai-service
.github/workflows/ci.yml
```

## Stack (pinned — do not add libraries without asking)

- **Web**: TypeScript (strict), Vite 7, pnpm, React 19, React Router 7, Tailwind CSS v4,
  shadcn/ui (Radix), TanStack Query, TanStack Table, React Hook Form + Zod, Recharts,
  lucide-react, Monaco editor (coding screen only), sonner (toasts). Fonts: Inter, JetBrains Mono.
- **API**: Java 21, Spring Boot 4.1, Spring Web, Spring Security, Spring Data JPA, Flyway,
  Bean Validation, springdoc-openapi, JJWT (or Spring's resource-server JWT), Testcontainers.
- **AI service**: Python 3.12, FastAPI, Pydantic v2, spaCy (PhraseMatcher), RapidFuzz, Google Gen AI SDK `google-genai` (the career advisor, the only LLM), pytest. uv for deps. Approved for the hybrid AI program, to be added only in the phase that needs them: sentence-transformers and torch (CPU wheels) and numpy (added in Phase 2), scikit-learn and joblib (Phase 3, runtime), pandas and matplotlib (Phase 3, training only, in the `ml` dependency group so they stay out of the image), datasets and spaCy training extras (not yet added). Ask before adding anything else.
- **DB**: PostgreSQL 18. UUID primary keys `DEFAULT uuidv7()`. All schema changes via Flyway.
- **Dev**: Docker Compose, Mailpit for emails, GitHub Actions.

---

## Design system — mandatory

The product must look like a professional enterprise tool (reference feel: Linear, Stripe
Dashboard, GitHub, Atlassian). It must NOT look AI-generated. The direction is "Ocean blue + navy
sidebar": a light blue-grey canvas, white cards, a navy sidebar, one blue primary, one amber accent,
and teal and violet to tell categories apart.

### Banned

- Gradients of any kind, gradient text, glassmorphism, glows, blurred blobs, background patterns
- Violet only as the 4th category colour (`--violet`), never for buttons, links or backgrounds; no purple or indigo otherwise. Tailwind's default palette classes (`indigo-500`, `slate-*`, etc.)
- Emoji in UI; sparkle icons for "AI"; "Welcome back! 👋" style greetings; exclamation marks in UI copy
- Heavy shadows; `rounded-2xl`/`rounded-3xl`; wrapping every section in its own card
- Hero banners inside the app; centred dashboard layouts. The only large brand-tinted areas allowed are the left panel of the split auth layout (light, see Layout) and the navy app sidebar
- Marketing copy ("Unlock your potential", "Supercharge", "Seamless", "Revolutionize")
- Animated counters, bouncing/pulsing elements, transitions over 200 ms
- Hard-coded hex colours in components — **use the tokens below only**
- Navy on auth pages; colour used for decoration only (a tone must mean something: see Components)

### Tokens (`apps/web/src/styles/tokens.css`, mapped into Tailwind v4 `@theme`)

| Token                                    | Light                                           | Dark                                | Use                                                        |
| ---------------------------------------- | ----------------------------------------------- | ----------------------------------- | ---------------------------------------------------------- |
| `--bg`                                   | #EEF2F8                                         | #0E1726                             | Page canvas (light blue-grey, not white)                   |
| `--surface`                              | #FFFFFF                                         | #152238                             | Cards, tables, top bar, dialogs                            |
| `--surface-muted`                        | #F5F8FC                                         | #1B2A44                             | Table header, hover rows                                   |
| `--border`                               | #DDE4EE                                         | #24344F                             | All borders                                                |
| `--text`                                 | #12233D                                         | #E6ECF5                             | Primary text                                               |
| `--text-muted`                           | #5B6B82                                         | #93A3BC                             | Secondary text                                             |
| `--primary`                              | #1E63C9                                         | #5B9BEA                             | Primary buttons, links, focus, main chart series           |
| `--primary-hover`                        | #174D9C                                         | #7DB1F0                             | Hover                                                      |
| `--primary-subtle`                       | #EAF1FC                                         | primary 16% over surface            | Selected rows, tinted chips, auth brand panel              |
| `--primary-button-text`                  | #FFFFFF                                         | #0E1726                             | Text on solid primary buttons (AA contrast)                |
| `--brand-panel`                          | #EAF1FC                                         | primary 16% over surface            | Auth brand panel and mobile brand bar only                 |
| `--accent` / `-subtle` / `-text`         | #E8901C / #FDF2E3 / #9A5A0A                     | #F0A445 / 16% / #F4BD72             | Second highlight: badges, key callouts, 2nd chart series   |
| `--teal` / `-subtle` / `-text`           | #1F9E8F / #E3F5F2 / #136B61                     | #3DBFAE / 16% / #62D4C5             | Third category colour (activity, tests)                    |
| `--violet` / `-subtle` / `-text`         | #7A56D6 / #F0EBFC / #5B3DAE                     | #9B7DE8 / 16% / #B9A3F1             | Fourth category colour (drives, companies); never for buttons or links |
| `--success` / `-subtle` / `-text`        | #1E8A55 / #E4F4EB / #14683F                     | #4FBF86 / 16% / #6FD0A0             | Eligible, matched, passed                                  |
| `--warning` / `-subtle` / `-text`        | #E8901C / #FDF2E3 / #9A5A0A                     | #F0A445 / 16% / #F4BD72             | Partial, needs review, unknown                             |
| `--danger` / `-subtle` / `-text`         | #C2362F / #FBE9E8 / #A82C26                     | #F07167 / 16% / #F58F87             | Missing, not eligible, errors                              |
| `--chart-1..6`                           | #1E63C9 #E8901C #1F9E8F #7A56D6 #D6407A #6A7A8C | lighter variants                    | Chart series, in this order; the highlighted bar uses `--accent` |
| `--sidebar-bg`                           | #0F2747                                         | #0A1A30                             | Sidebar                                                    |
| `--sidebar-text` / `-text-strong`        | #C9D6EA / #FFFFFF                               | same                                | Nav items / wordmark and hovered items                     |
| `--sidebar-section-label`                | #8DA2C2                                         | same                                | 11 px section labels                                       |
| `--sidebar-hover` / `-border`            | rgb(255 255 255 / 0.06) / rgb(255 255 255 / 0.08) | same                              | Hover fill / dividers                                      |
| `--sidebar-active-bg` / `-active-text`   | #1E63C9 / #FFFFFF                               | same                                | Active nav pill                                            |

The base status colours (`--success`, `--warning`, `--danger`, `--accent`) are for fills, dots and
rings. Words use the matching `-text` colour so contrast stays AA on white and on the subtle tint.
Focus ring: 2 px `--primary` at 40%.

### Theme

- The default theme is **light for everyone**, whatever the system setting says. Dark applies only
  if the user picks it from the theme toggle; the choice is remembered (`localStorage` key
  `theme`). There is no "system" option. `public/theme-init.js` applies the stored choice before
  first paint so there is no flash.

### Type, spacing, shape

- Inter 400/500/600 with `font-feature-settings: "tnum", "cv11"`. JetBrains Mono for roll numbers, IDs, code.
- Sizes: 11 (sidebar section labels) / 12 / 13 / 14 (base) / 16 / 20 / 22 (page titles) / 24 px. Nothing above 24 px inside the app (auth pages may use 28).
- 4 px spacing grid. Radius: 6 px (cards, buttons), 4 px (inputs, badges).
- Borders separate things; shadow only on popovers/dialogs (`0 4px 16px rgb(0 0 0 / 0.08)`).

### Layout

- App shell: 240 px navy sidebar (`--sidebar-bg`; role-specific nav, collapsible to 64 px icons; the
  mobile sheet uses the same navy), 56 px white top bar with a bottom border (global search,
  notifications, theme toggle, account menu; avatar in `--primary-subtle` with `--primary` initials).
  The logo mark in the sidebar is a white square with a navy "P" and a white wordmark. Nav items are
  `--sidebar-text` with icons, hover `--sidebar-hover`, active a 6 px-radius `--sidebar-active-bg` pill
  with white text and icon; section labels are 11 px `--sidebar-section-label`. The page canvas is
  `--bg`; cards are white with a `--border`, so they stand out.
- Auth pages (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/set-password`): from
  1024 px two columns. Auth pages stay light, no navy. Left 5/12: `--brand-panel` (`--primary-subtle`)
  with navy text and a 1 px `--border` on its right edge, the blue logo mark
  and wordmark at the top, a 28 px headline with three icon points in the middle, a muted
  audience line at the bottom. Right 7/12: `--surface`, form centred, max width 400 px, title 24 px.
  No gradient, pattern or image. Below 1024 px: a 56 px `--brand-panel` bar with the logo, then the
  form. This is the only place a large brand-tinted area is allowed. Inputs are 40 px tall.
- Empty pages keep their structure: page header, section titles, table headers and filter bars stay
  visible, and the empty state sits inside its section, never alone on a blank screen.
- Page header: breadcrumb → title (20 px, 600) → optional one-line description; at most ONE primary
  action, right-aligned. Forms and detail pages keep a 1280 px max width; list pages (`PageHeader wide`)
  use the full content width so the header, filters and table share one edge.
- Tables: 44 px rows (52 px when a cell has two lines, e.g. avatar + name + email), sticky header, numbers
  right-aligned with tabular figures. Row actions live in a "more" menu (destructive items in `--danger`,
  confirmed first); the whole row opens the detail view when one exists. Dates are relative with the exact
  time in a tooltip. The filter bar sits inside the table card, with "Clear filters" when any is active.
- Mobile: sidebar becomes a sheet; tables become stacked rows below 768 px.

### Components and states

- Restyle shadcn primitives to the tokens; keep them in `components/ui`.
- Shared composites in `components/`: `PageHeader`, `DataTable`, `StatCard`, `FilterBar`,
  `EmptyState`, `ErrorState`, `ChartCard`, `StatusBadge`, `SectionTabs`.
- Status = `StatusBadge`: a tinted pill (subtle background, matching `-text` colour, small dot,
  sentence-case label). Never colour alone — always a label.
- Colour does work, and it means something. `StatCard` takes an `icon` and a `tone` (a 32 px
  rounded-square chip, top-left): `primary` for readiness and users, `accent` for pending or
  attention items, `teal` for activity and tests, `violet` for drives and companies, `success` and
  `danger` for outcomes. `Section` and `ChartCard` take an optional `icon` and `tone` for a small chip
  before the title. Charts use `--chart-1..6` in order, and the highlighted bar or segment uses
  `--accent`. Score gauges: below 50 `--danger`, 50 to 74 `--accent`, 75 and up `--success`.
- Buttons: primary is solid `--primary` with white text, secondary is white with a `--border`,
  destructive is `--danger`. Links are `--primary`.
- Every data view has three designed states: loading (skeleton matching layout), empty, error.
- `EmptyState`: a 20 px lucide icon in `--primary` inside a 40 px `--primary-subtle` circle, a short title ("No assessments yet"), one
  plain sentence on what will appear here, and an action button only if the user can act now.
- Accessibility: visible focus ring (`--primary` at 40%, 2 px), labels on every input, keyboard-navigable
  menus and dialogs, contrast AA.

### Copy

- Sentence case everywhere. Labels are nouns ("Skill gap"), buttons are verbs ("Analyze resume").
- Plain and specific. Explain limitations honestly (e.g. proctoring alerts are "for review, not proof").

---

## Authentication spec (must be complete)

- Roles: `STUDENT`, `FACULTY`, `TP_HEAD`, `ADMIN`, `RECRUITER`.
- Students self-register (name, college email, roll no, department, graduation year, password).
  Other roles are created by an admin; first admin comes from seed/env.
- Passwords: BCrypt (strength 12); min 8 chars with a letter and a number.
- Access token: JWT, 15 min, held in memory on the client (not localStorage).
- Refresh token: opaque random, 7 days, **httpOnly Secure SameSite=Strict cookie**, stored hashed
  in `refresh_token` table, rotated on every refresh, revoked on logout; reuse of a revoked token
  revokes the whole family, with one exception: a token that was **rotated** (not logged out or
  revoked) less than the grace window ago (`app.auth.refresh-grace`, default 10 s) may be presented
  once more without ending the session, because two tabs, or a reload during a refresh, do this
  legitimately. Only digests are stored, so the successor already issued cannot be returned; the
  session gets a second live token in the same family instead. Reuse after the window, of a token
  that logout or a revocation killed, or for a deactivated account, still revokes the whole family.
  A window of `0s` turns the exception off.
- Endpoints: `POST /api/v1/auth/register`, `/login`, `/refresh`, `/logout`, `/forgot-password`,
  `/reset-password`; `GET /api/v1/me`; `POST /api/v1/me/password`.
- Reset tokens: single-use, 30 min, stored hashed; email sent via SMTP (Mailpit in dev).
  `forgot-password` always returns 202 (no account enumeration).
- Login rate-limit: 5 failed attempts per 15 min per account+IP → 429.
- Web: `AuthProvider` + silent refresh on load and on 401 (one retry); route guards by role;
  each role lands on its home (`/s`, `/f`, `/tp`, `/admin`, `/r`); wrong role → `/403`.
- Errors use RFC 9457 problem+json; the UI maps them to field errors or a toast.

## Resume analyzer spec

Full design in `docs/resume-analyzer.md`. Summary:

1. Normalize text (200–20,000 chars). 2. Segment sections by heading synonyms.
2. Extract contact, education, CGPA, project titles (regex).
3. Extract skills with spaCy PhraseMatcher over `ai-service/data/skills_taxonomy.json`
   (canonical name, category, aliases); RapidFuzz ≥ 90 → marked `possible`.
4. Evidence strength: `listed` (skills section only, 0.5) or `applied` (used in project/experience, 1.0).
5. Compare with `roles.json` (role → skills with importance core 3 / important 2 / bonus 1).
6. Readiness = Σ(weight × strength) ÷ Σ(weight) × 100, always shown with its breakdown.
7. Rule-based suggestions, each with a reason.

- **Never invent a skill.** Every reported skill carries the snippet and character offsets it came from.
- Resume text is never logged.
- Spring Boot exposes `POST /api/v1/resumes/analyze`, `GET /api/v1/resumes/analyses`,
  `GET /api/v1/resumes/analyses/{id}`, `PATCH /api/v1/resumes/analyses/{id}/skills`, `GET /api/v1/roles`;
  it calls the FastAPI service on the internal network and stores results in `resume_analysis` (JSONB).

---

## Conventions

- **Web**: feature folders under `src/features/<domain>`; API calls only through `src/lib/api`
  - TanStack Query hooks; types generated from the API's OpenAPI spec (`pnpm gen:api`).
    No `any`. Components < 200 lines; split otherwise.
- **API**: package by feature (`auth`, `user`, `student`, `resume`, `role`, `common`); DTOs are
  records; validation with Bean Validation; no entities in responses; service-layer tests + one
  Testcontainers integration test per controller.
- **AI service**: pure functions per pipeline stage; Pydantic schemas in `schemas.py`;
  fixture-based tests in `tests/fixtures`.
- Secrets only from env vars; `.env.example` lists every variable with no values.

## Git workflow

- Never commit to `main` directly after the initial scaffold: work on `feat/<scope>-<topic>` branches.
- Conventional Commits: `type(scope): imperative summary` (≤ 72 chars).
  Types: feat, fix, refactor, style, test, docs, chore, ci. Scopes: web, api, ai, db, docs, ci.
- Commit after every working unit (a component, a page, an endpoint, a migration) — small commits.
- Before each commit and merge, run only what your change touches (see "Testing rules" below).
  Fix failures before committing.

### Testing rules

Run locally, while working and before each merge:

- Lint and typecheck (fast): web `pnpm lint && pnpm typecheck`.
- Unit tests for the files you changed: `pnpm exec vitest related <files>` or `pnpm exec vitest --changed`.
- Only the Playwright specs that cover the routes or features you changed.
- The design audit only for the routes you changed, at 375 px and 1280 px in light mode. Dark mode
  only if you touched the theme or tokens.
- Backend: only the tests for the area you changed. `./mvnw verify` only when API files changed;
  `uv run pytest` only when ai-service files changed. Web-only changes run no backend tests, and
  backend-only changes run no web tests.

Do **not** run locally unless the user asks:

- The full Playwright suite.
- The full design audit across every route.
- Anything twice in a row.

The full suite runs in CI (the `e2e` job) on push to `main` and on manual dispatch. If CI fails,
fix it then. Screenshots in the design audit are written only with `AUDIT_SCREENSHOTS=1`, to `apps/web/e2e/audit-screenshots/` (gitignored). Screenshots for the team are committed by hand into `docs/screenshots/<phase>/`.

## Definition of done (every task)

1. Matches the design system above (re-read "Banned").
2. Loading, empty and error states exist.
3. Works at 375 px and 1280 px in light mode; dark mode checked when the theme or tokens changed.
4. Lint, typecheck, and the targeted tests from "Testing rules" pass. The full suite is CI's job.
5. Committed with a Conventional Commit message; summarize what changed and what's next.
