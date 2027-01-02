# PlaceWise: project inventory

Snapshot of the repository as of the hybrid AI program (Phases 1 to 4, 6 and 7 of `docs/ml-report.md`) on `main`; sections 2, 3, 5.14, 7, 10, 11 and 14 were updated for it. The rest was written at commit `52e4c40`. Everything below was read from the code, configs, migrations, data files and tests. Where something was not found, it says "not found". Nothing here describes a plan unless it is in section 14.

---

## 1. Overview

**What the product does today**

1. Students register and sign in. Staff accounts (faculty, T&P head, recruiter, admin) are created by an administrator, who emails them a link to choose their own password.
2. A student pastes resume text (200 to 20,000 characters). The analyzer finds sections, contact details, CGPA, projects and skills (each with the exact words and character offsets it came from), grades each skill as listed or applied, and scores the resume against the roles of the catalogue (22: 14 technical and 8 non-technical), and also ranks every role into a top-three best-fit list.
3. The student gets a readiness score per role with a breakdown, a quality score with per-check findings, rule-based suggestions with reasons, can confirm, remove or add skills, and can match the resume against a pasted job description. Past analyses and job matches are saved.
4. An administrator can list, create, activate and deactivate users, resend invites, see charts of sign-ups, departments and sign-ins, and see a read-only permission matrix built from the rules the API enforces.
5. Every other screen (assessments, training, drives, proctoring, mentoring, analytics, recruiter candidates and so on) is built as UI with validated forms and designed empty states, and shows no data.

**Real (backed by the database) vs UI only**

| Feature | Status | Evidence |
| --- | --- | --- |
| Student registration, login, logout, refresh rotation, forgot/reset password, change password | Real | `apps/api/.../auth/*`, tables `app_user`, `student`, `refresh_token`, `password_reset_token`, `login_attempt` |
| Role-based route guards and API authorization | Real | `AccessRules`, `SecurityConfig`, `apps/web/src/features/auth/guards.tsx` |
| Resume analyzer (analyze, history, view, delete, edit skills) | Real | `ResumeController`, `resume_analysis` table, ai-service `/analyze` and `/revise` |
| Job description match | Real | `jd_match` table, ai-service `/jd-match` |
| Role and skill catalogue | Real | `skill`, `job_role`, `role_skill` seeded by `R__SeedCatalogue` |
| Career interests (student picks target roles) | Real | `career_interest` table, `GET/PUT /api/v1/me/career-interests` |
| Admin users list, create, status, resend invite | Real | `AdminUserController`, `app_user` |
| Admin overview stats and charts (sign-ups, departments, sign-ins, recent sign-ins) | Real | `AdminStatsController`, `sign_in_event` |
| Admin permission matrix | Real (read-only) | `GET /api/v1/admin/permissions` |
| Admin departments page | Real read; edit form not wired to a save endpoint (departments have only `GET /api/v1/departments`) | `DepartmentsPage.tsx` uses `authApi.departments` |
| Demo accounts for local use | Real | `DemoAccountSeeder` |
| Question bank (faculty create, edit, retire, delete; 150 read-only seed questions), assessment builder, publish and unpublish, attempts list and marking of short answers | Real, behind flags `assessments.question_bank` and `assessments.mock_tests` (off by default) | `QuestionController`, `FacultyAssessmentController`, `R__SeedQuestionBank`, tables `question`, `assessment`, `assessment_question` |
| Student tests (list, start, take with server timer, autosave, resume, auto-submit), results, per-topic progress and latest scores | Real, behind `assessments.mock_tests` and `assessments.results` (off by default) | `StudentAssessmentController`, `AttemptService`, `AttemptSweeper`, tables `attempt`, `answer` |
| Student overview (except latest scores), onboarding, profile checklist, roadmap, training, practice, interviews, drives, feedback | UI only | hooks in `apps/web/src/lib/api/pending.ts` return empty results without a network call |
| Faculty overview, students, student 360, mentoring | UI only | same |
| Proctoring: levels, consent, events, warnings, integrity reports, exemptions (flags `proctoring.*`, off by default) | Real (Phase 4) | `attempt`, `attempt_event`, `proctoring_exemption`, `attempt_review` |
| T&P overview, analytics, drives, create drive, eligibility, shortlist, academic import, placements | UI only | same |
| Admin audit log, admin settings | UI only | `useAuditLog` is pending; settings form calls `notifyUnavailable` |
| Recruiter overview, drive, candidates | UI only | pending hooks |
| Notifications | UI only | `useNotifications` pending |
| Faculty assignment (`faculty_assignment` table) | Table exists, no code uses it for features (not found beyond schema and test cleanup) | V1 migration |
| AI bullet rewrite with an LLM | Not built, and not planned | the only LLM feature is the Gemini career advisor (`apps/ai-service/app/llm/`) |
| Demo mode with sample data (`VITE_DEMO_MODE`) | Not found | no `src/demo`, no flag in code |

---

## 2. Technology stack

### Web (`apps/web`)

| Item | Version | Used for in this project |
| --- | --- | --- |
| TypeScript | ~5.9.3 | strict typing of the whole web app |
| Node | 22.13.1 (`.nvmrc`) | runtime for build, tests, CI |
| pnpm | 12.18.0 (`packageManager`) | package manager |
| Vite + `@vitejs/plugin-react` | ^7.3.8 / ^5.2.0 | dev server and build |
| React / React DOM | ^19.3.1 | UI |
| react-router | ^7.18.5 | routing, role guards |
| Tailwind CSS + `@tailwindcss/vite` | ^4.3.5 | styling from the token file |
| radix-ui, cmdk | ^1.8.1, ^1.1.1 | shadcn-style primitives in `components/ui`, command palette for global search |
| class-variance-authority, clsx, tailwind-merge | ^0.7.1, ^2.1.1, ^3.7.0 | variant classes and class merging |
| @tanstack/react-query | ^5.107.1 | server state for the real endpoints |
| @tanstack/react-table | ^8.21.3 | `DataTable` |
| react-hook-form, @hookform/resolvers, zod | ^7.91.0, ^7.0.5, ^4.6.7 | forms and validation |
| recharts | ^3.10.1 | admin charts and category bars |
| lucide-react | ^1.70.0 | icons |
| sonner | ^2.0.8 | toasts |
| @monaco-editor/react + monaco-editor | ^4.7.0 / ^0.57.0 | coding practice screen (UI only) |
| openapi-typescript | ^7.13.0 | `pnpm gen:api` generates `src/lib/api/schema.d.ts` from the API's OpenAPI document |
| Fonts | Inter, JetBrains Mono | text and IDs/code |

### API (`apps/api`)

| Item | Version | Used for |
| --- | --- | --- |
| Java | 21 | language |
| Spring Boot parent | 4.1.2 | framework; other Spring/Hibernate/Flyway/Jackson versions come from its BOM (individual versions not read: not found in repo files) |
| spring-boot-starter-webmvc, -security, -oauth2-resource-server, -data-jpa, -validation, -mail, -actuator, -flyway | managed | REST, auth, JWT validation, persistence, validation, SMTP, health, migrations |
| flyway-database-postgresql | managed | PostgreSQL support for Flyway |
| springdoc-openapi-starter-webmvc-ui | 3.2.0 | OpenAPI document at `/v3/api-docs` and Swagger UI |
| postgresql JDBC driver | managed | database access |
| BCrypt (Spring Security) | managed | password hashing, strength 12 |
| Nimbus JOSE (via resource server) | managed | HS256 access tokens (JJWT is not used) |
| Maven wrapper, spring-boot-maven-plugin, maven-surefire-plugin | managed | build and tests |

### AI service (`apps/ai-service`)

| Item | Version (uv.lock) | Used for |
| --- | --- | --- |
| Python | 3.12 (`>=3.12,<3.13`) | language |
| FastAPI | 0.162.3 | HTTP API of the analyzer |
| Starlette | 1.10.0 | FastAPI dependency |
| Pydantic | 2.14.3 | request and response schemas |
| uvicorn[standard] | 0.54.0 | ASGI server |
| spaCy | 3.8.18 | tokenizer and `PhraseMatcher` for the rules (blank English pipeline); also loads the trained skill NER model when `ML_NER_ENABLED` is on |
| torch | 2.15.0 (CPU build, `+cpu`) | runs the sentence-embedding model |
| sentence-transformers | 6.3.0 | loads `all-MiniLM-L6-v2` (pre-trained, revision pinned, baked into the image) for similarity scores |
| scikit-learn | 1.10.0 | the trained category classifier (TF-IDF + calibrated linear SVM) |
| joblib | 1.6.0 | loads the classifier file |
| numpy | 2.5.4 | vector maths for similarity |
| pandas, matplotlib | in the `ml` dependency group only | training and report figures; not in the image |
| RapidFuzz | 3.14.6 | fuzzy matching of possible skills |
| uv (image `ghcr.io/astral-sh/uv:latest`) | latest tag (exact version not found) | dependency install |
| hatchling | build backend | packaging |

### Database

| Item | Version | Used for |
| --- | --- | --- |
| PostgreSQL | image `postgres:18` | all data; UUID v7 keys via `uuidv7()`; JSONB and a GIN index |
| Flyway | managed by Boot | versioned migrations V1 to V7 plus the repeatable `R__SeedCatalogue` |

### Infrastructure

| Item | Version | Used for |
| --- | --- | --- |
| Docker Compose (project `placewise`) | not pinned | postgres, mailpit, ai-service, api, and an `e2e` profile with `api-e2e` |
| `eclipse-temurin:21-jdk` / `21-jre` | tag | API build and runtime stages |
| `python:3.12-slim` | tag | ai-service image |
| Mailpit `axllent/mailpit:latest` | latest tag (exact version not found) | catches outgoing email in development (web UI 8025, SMTP 1025) |

### Testing

| Item | Version | Used for |
| --- | --- | --- |
| Vitest | ^5.1.0 | web unit tests |
| jsdom | ^26.1.0 | DOM for unit tests |
| Testing Library (react ^16.3.3, jest-dom ^7.0.1, user-event ^14.6.8) | | component tests |
| Playwright | ^1.65.0 | end-to-end, design audit, screenshots |
| @axe-core/playwright | ^4.14.0 | accessibility checks |
| JUnit 5 + Spring Boot test + Testcontainers (junit-jupiter, postgresql) | managed | API integration tests against a real PostgreSQL |
| JDK `HttpServer` stub (`AiStub`) | | stands in for the analyzer in API tests |
| pytest | 9.2.0 | analyzer tests |
| httpx | 0.28.1 | FastAPI test client |
| ruff / mypy | 0.17.4 / 2.4.1 | lint, format check, type check of the analyzer (ruff line length 100, rules E,F,I,UP,B) |
| ESLint ^10.14.0, typescript-eslint ^8.72.2, Prettier ^3.9.10 | | web lint |

### CI (`.github/workflows/ci.yml`)

| Item | Used for |
| --- | --- |
| GitHub Actions on `ubuntu-24.04` | pipeline |
| actions/checkout v7, setup-node v7, setup-java v6, pnpm/action-setup v6, astral-sh/setup-uv v7, upload-artifact v7 | steps |

---

## 3. AI / NLP classification

The analyzer is a **hybrid**: a deterministic rule engine that produces every score, plus ML layers around it, each behind its own flag. Full evidence, metrics and the negative results are in `docs/ml-report.md`.

| Question | Answer | Evidence |
| --- | --- | --- |
| Is any machine learning model trained in this project? | **Yes, two.** (1) a resume **category classifier**: TF-IDF + calibrated linear SVM trained on the public ResumeAtlas dataset (43 classes; test accuracy 0.832, macro F1 0.834). (2) a **skill NER model**: a spaCy tok2vec NER trained on weak labels produced by the rule dictionary over the same cleaned public text (negative result, off). Neither is trained on student data | `apps/ai-service/ml/classifier/`, `ml/ner/`, artifacts and model cards in `apps/ai-service/models/classifier/` and `models/ner/` |
| Is any pre-trained ML/statistical model loaded? | **Yes.** `sentence-transformers/all-MiniLM-L6-v2` (Apache-2.0, 384 dimensions, pinned revision, baked into the image) is loaded at startup for meaning-level similarity. spaCy `en_core_web_sm` is used **only during training-data preparation** (to find and remove person names) and is not in the runtime image path. The rules still use `spacy.blank("en")` | `app/pipeline/semantic.py`, `models/hf/all-MiniLM-L6-v2`, `ml/classifier/` preprocessing |
| Are neural networks or deep learning used? | **Yes, in a limited way.** The MiniLM sentence encoder is a pre-trained transformer, run on CPU through PyTorch. The trained NER model is a small spaCy tok2vec neural network. The classifier is linear, not a neural network. No neural network was trained from scratch on student data | `pyproject.toml` (torch, sentence-transformers), `app/pipeline/semantic.py`, `models/ner/` |
| Is any LLM / generative AI used? | **Yes, one feature: the Gemini career advisor** (`POST /recommend-roles`, `apps/ai-service/app/llm/`). It suggests up to five roles with reasons that cite the analysis, using the Google Gen AI SDK (`google-genai`) and the model in `GEMINI_MODEL` (default `gemini-3.8-flash`). It sends only the structured, de-identified analysis, never the resume text, and every cited skill, quotation and role id is checked in code. Behind `LLM_ENABLED`; with no `GEMINI_API_KEY` the card is hidden and everything else works. It scores nothing | `apps/ai-service/app/llm/`, `docs/ml-report.md` section 8 |
| Which techniques are used? | **Rules (base layer):** text normalisation; heading-synonym section segmentation; regular expressions for contact, links, degrees, CGPA, projects; spaCy `PhraseMatcher` (`attr="LOWER"`) over a taxonomy of **495 skills and 1,298 aliases** (version 1.3.0); RapidFuzz `fuzz.ratio` with `process.extractOne`, cutoff **90**, candidates of at least 8 characters, up to 3 tokens, same first letter and word count, marked `possible` and not scored; evidence grading (applied 1.0, listed 0.5); weighted scoring (core 3, important 2, bonus 1). **ML layers:** sentence embeddings with cosine similarity (role fit, job description similarity, closest sentence per requirement); TF-IDF + linear SVM with Platt-style probability calibration (category and top words); spaCy NER | `apps/ai-service/app/pipeline/*.py`, `ml/` |

**Feature flags (ai-service) and defaults**

| Flag | Code default | docker-compose default | What it controls | Counts toward scores |
| --- | --- | --- | --- | --- |
| `ML_SEMANTIC_SIMILARITY_ENABLED` | on | on | role fit, job description similarity, best matching sentence | No (shown beside the scores) |
| `ML_CLASSIFIER_ENABLED` | off | on | `predicted_category` (top three and words) | No |
| `ML_SEMANTIC_ENABLED` | off | off | semantic skill suggestions (negative result) | Only if a student confirms; off |
| `ML_NER_ENABLED` | off | off | NER suggestions and new-skill candidates (negative result) | Only if a student confirms; off |

With all flags off the analyzer behaves as the rule engine alone. `AI_SERVICE_TIMEOUT` is 10 s with the ML flags off and 20 s in docker-compose.

**Headline measurements** (held-out set of 40 synthetic resumes, 347 labelled skills, never tuned on): rules v1.2 F1 0.919 (precision 0.980, recall 0.865, paraphrase recall 0.532; 0.917 for v1.0 and v1.1, which the ML rows below were measured against); rules + semantic suggestions 0.906; rules + NER 0.919 (one extra skill over v1.1). Classifier: accuracy 0.832, macro F1 0.834 on 1,760 public resumes it never saw. Both skill-finding layers are reported as negative results.

**One sentence for a review panel:** "PlaceWise is a hybrid system: a deterministic rule engine (regular expressions, dictionary phrase matching, fuzzy matching, weighted scoring) produces every score and skill, while a pre-trained sentence-embedding model adds meaning-level role fit and job-match similarity and a classifier trained on public resumes adds a rough field prediction, all as clearly labelled signals beside the scores; a skill-suggesting embedding layer and a trained skill tagger were built and measured as no better than the rules, so they are switched off, and no generative AI is used yet."

--- | --- | --- |
| Is any machine learning model trained in this project? | **No** | no training code, dataset or model artifact anywhere; `apps/ai-service/app/pipeline/*` is all rules and word lists |
| Is any pre-trained ML/statistical model loaded? | **No.** spaCy is used as `spacy.blank("en")`, a tokenizer with no statistical model. `en_core_web_sm` or similar is not installed or referenced | `apps/ai-service/app/pipeline/skills.py` (comment: "tokenizer only; no statistical model is loaded"), `pyproject.toml` lists only `spacy`, no model package |
| Are neural networks or deep learning used? | **No** | no torch, tensorflow, transformers or similar in `pyproject.toml` or `uv.lock` direct dependencies |
| Is any LLM / generative AI used? | **Yes, one feature: the Gemini career advisor** (`POST /recommend-roles`, `apps/ai-service/app/llm/`). It suggests up to five roles with reasons that cite the analysis, using the Google Gen AI SDK (`google-genai`) and the model in `GEMINI_MODEL` (default `gemini-3.8-flash`). It sends only the structured, de-identified analysis, never the resume text, and every cited skill, quotation and role id is checked in code. Behind `LLM_ENABLED`; with no `GEMINI_API_KEY` the card is hidden and everything else works. It scores nothing | `apps/ai-service/app/llm/`, `docs/ml-report.md` section 8 |
| Which techniques are used? | Rule-based text normalisation; heading-synonym section segmentation; regular expressions for contact, links, degrees, CGPA, project titles; spaCy `PhraseMatcher` (case-insensitive, `attr="LOWER"`) over a hand-written taxonomy of 495 skills and 1,298 aliases (version 1.3.0); RapidFuzz `fuzz.ratio` with `process.extractOne`, **score cutoff 90**, only for candidates of **at least 8 characters**, up to 3 tokens, same first letter and same word count, result marked `possible` and not scored; evidence grading by section (applied 1.0, listed 0.5); weighted scoring (core 3, important 2, bonus 1); rule-based quality checks and suggestions | `apps/ai-service/app/pipeline/*.py` |

**One sentence for a review panel:** "The analyzer is a deterministic rule-based NLP engine, using regular expressions, dictionary phrase matching and fuzzy string matching against a hand-curated skill taxonomy with weighted scoring, and it uses no trained model, no pre-trained language model and no generative AI."

---

## 4. Data sources

### Data files (`apps/ai-service/data/`)

| File | Format | Size | Records | Created by | Maintained by |
| --- | --- | --- | --- | --- | --- |
| `skills_taxonomy.json` | JSON, version `1.3.0` | about 150,000 bytes | 495 skills in 20 categories, 1,298 aliases | written by hand in this repo (commits `1ea30a7` "add skills taxonomy and role definitions" and `a57bcd3` alias tuning), no external dataset | the project team (single committer on record: KiranTeja07) |
| `roles.json` | JSON, version `1.1.0` | about 59,000 bytes | 22 roles (14 technical, 8 non-technical), 578 role-skill links | hand-written, same commits | same |

**`skills_taxonomy.json` fields:** `id`, `name`, `category`, `aliases` (list), optional `exact_case` (spellings that must match capitalisation, 40 spellings on 35 skills) and `context_required` (spellings that count only in a skills section or in list/tool context, 18 spellings on 18 skills).

**Categories (skills per category):** Business and analysis 28; Civil and structural engineering 38; Cloud and DevOps 25; Communication systems 16; Computer science fundamentals 12; Data and analytics 25; Databases 14; Electrical engineering 33; Embedded and electronics 37; Machine learning and AI 23; Mechanical design and manufacturing 45; Professional skills 32; Programming languages 25; Software engineering 22; Testing and QA 20; VLSI and chip design 23; Web development 35.

**Three sample entries:**
- `python` (Programming languages): aliases "python 3", "python programming", "python3"
- `proteus` (Embedded and electronics): alias "proteus simulation"
- `presentation-design` (Professional skills)

**`roles.json` fields:** `id`, `name`, `group` (`technical` or `non_technical`), `branches`, `summary`, `skills` (list of `{skill, importance}`). A second file, `category_roles.json`, maps the classifier's labels to role ids and feeds only the note shown beside a best-fit role.

| Role id | Core / important / bonus | Total | Branches |
| --- | --- | --- | --- |
| software-developer | 6 / 9 / 9 | 24 | CSE, IT, ECE, EEE |
| frontend-developer | 6 / 7 / 9 | 22 | CSE, IT |
| backend-developer | 6 / 12 / 10 | 28 | CSE, IT |
| data-analyst | 6 / 10 / 11 | 27 | CSE, IT, ECE, EEE, MECH, CIVIL |
| ml-engineer | 7 / 9 / 12 | 28 | CSE, IT, ECE |
| qa-engineer | 6 / 10 / 13 | 29 | CSE, IT, ECE |
| devops-engineer | 6 / 12 / 10 | 28 | CSE, IT |
| business-analyst | 6 / 11 / 12 | 29 | CSE, IT, MECH, CIVIL, ECE, EEE |
| embedded-systems-engineer | 5 / 12 / 19 | 36 | ECE, EEE, CSE |
| vlsi-design-engineer | 6 / 12 / 11 | 29 | ECE, EEE |
| electrical-design-engineer | 6 / 13 / 12 | 31 | EEE, ECE |
| mechanical-design-cad | 6 / 14 / 16 | 36 | MECH |
| site-structural-engineer | 6 / 13 / 15 | 34 | CIVIL |
| graduate-engineer-trainee | 6 / 11 / 18 | 35 | all six |
| people-operations-hr-associate (non-technical) | 6 / 7 / 8 | 21 | all six |
| talent-acquisition-specialist (non-technical) | 6 / 7 / 8 | 21 | all six |
| operations-executive (non-technical) | 6 / 7 / 8 | 21 | all six |
| sales-business-development-executive (non-technical) | 6 / 7 / 7 | 20 | all six |
| digital-marketing-executive (non-technical) | 6 / 7 / 6 | 19 | all six |
| customer-success-associate (non-technical) | 6 / 7 / 7 | 20 | all six |
| content-writer (non-technical) | 6 / 7 / 6 | 19 | all six |
| finance-accounts-analyst (non-technical) | 6 / 7 / 8 | 21 | all six |

**One full sample role (`frontend-developer`):** summary "Builds the user-facing part of web applications." Branches CSE, IT.
- core: html, css, javascript, react, git, responsive-design
- important: typescript, rest-api, ui-ux-design, redux, unit-testing, debugging, next-js
- bonus: angular, vue-js, tailwind-css, bootstrap, webpack, figma, jest, agile, communication-skills

Validation at load (`data.py`): duplicate ids, a phrase that belongs to two skills, a role that names an unknown skill, and the weights keys are all rejected.

### Other sources

| Source | Present? |
| --- | --- |
| CSV files | No (not found) |
| External API called at runtime | No |
| Scraping | No |
| Third-party dataset | No |
| Test fixtures | 15 synthetic resumes written for the project, `apps/ai-service/tests/fixtures/resumes/*.txt`, with `labels.json` |
| Department list | seeded by migration V2: CSE, IT, ECE, EEE, MECH, CIVIL |

### How data gets into PostgreSQL

- **Catalogue (skills, roles, role-skill links):** the repeatable Java migration `db/migration/R__SeedCatalogue.java` reads the same two JSON files, which the API image copies from `ai-service/data` onto its classpath (`/catalogue/...`). Its checksum is a CRC32 of both files, so **it re-runs on startup whenever either file changes**. It upserts skills and roles by slug, deletes rows no longer in the files, and replaces all `role_skill` rows. Career interests and analyses are not affected by the re-seed except that deleting a role cascades to its interests.
- **Departments:** `V2__seed_departments.sql`, once.
- **First admin:** `AdminSeeder` from `ADMIN_EMAIL` and `ADMIN_PASSWORD` at startup if no such account exists.
- **Demo accounts:** `DemoAccountSeeder`, only when `APP_SEED_DEMO_ACCOUNTS=true` (see section 12). Creates accounts only, skips existing ones, never changes a password.

### User data stored

| Data | Where | How long |
| --- | --- | --- |
| Name, email, password hash (BCrypt), role, status, department, last login time, invite flag | `app_user` | until the account is deleted; no deletion or retention job found |
| Roll number, department, graduation year | `student` | same; cascades from `app_user` |
| Refresh tokens (SHA-256 digest only, family, expiry, revoked, rotated times) | `refresh_token` | rows are kept; no purge job found. Tokens expire after 7 days |
| Reset and invite tokens (digest only) | `password_reset_token` | rows are kept; no purge job found |
| Failed sign-in attempts (identifier, IP, time) | `login_attempt` | cleared on a successful sign-in; otherwise no purge job found |
| Successful sign-ins (user, time) | `sign_in_event` | no purge job found |
| Resume text exactly as submitted, target roles, analyzer result, confirmed skills | `resume_analysis` | until the student deletes the analysis or the account is deleted |
| Job description text and match result | `jd_match` | deleted with its analysis |
| Career interests | `career_interest` | until changed |
| Resume and job text in logs | never (see section 9) | n/a |

---

## 5. Resume analyzer: step-by-step pipeline

Code: `apps/ai-service/app/pipeline/`. `ENGINE_VERSION = "1.3.0"`. Entry point `analyze.py`. Limits: text 200 to 20,000 characters, job description up to 8,000 characters.

### 5.1 Normalisation (`normalize.py`)
- **Input:** raw text. **Output:** text of the **same length** (offsets stay valid against the original).
- **Rules:** `\r\n` becomes a space and newline; a lone `\r` and U+2028/2029 become newlines; zero-width characters (U+200B, 200C, 200D, 2060, FEFF, 00AD) and characters above U+FFFF (emoji) become spaces; curly quotes become ASCII; any dash (Unicode category Pd) and minus become `-`; control, format and space-separator characters become spaces; NFKC folding only when it maps one character to one.
- **Limitation:** other characters (for example non-Latin scripts) are kept as they are and mostly will not match any skill.

### 5.2 Section segmentation (`segment.py`)
- **Output:** list of sections with name and start/end offsets, plus a `header` for text before the first heading.
- **Rules:** a heading synonym dictionary for 12 sections (summary, skills, projects, experience, education, certifications, achievements, activities, interests, languages, publications, other). A heading line must be at most 40 characters and at most 5 words after stripping decoration; bullets are never headings. "Heading: content" on one line is allowed only for skills, certifications, achievements, interests, languages and summary. Headings such as "tools and technologies" and "technical skills and tools" must stand alone on their line. No headings at all gives a single `other` section.
- **Limitation:** a heading not in the synonym list is treated as ordinary text, so the section is merged into the previous one.

### 5.3 Field extraction (`fields.py`, regular expressions)
- **Contact:** email; Indian mobile (10 digits starting 6 to 9, optional +91) and international `+CC` numbers; LinkedIn, GitHub and other URLs.
- **Education:** degree lines (B.Tech, B.E., B.Sc, B.Com, BCA, BBA, M.Tech, M.E., M.Sc, MBA, MCA, PhD, Diploma, Intermediate, SSC, HSC, CBSE, ICSE, "Bachelor of ...", "Master of ...") inside the education section, or, with no education section, only on lines that also contain university, college, institute, school, CGPA or GPA.
- **CGPA:** CGPA, GPA, CPI, SGPA, forward and backward patterns, scale 10, 4 or 5, value must not exceed the scale; prefers a match inside the education section, then the earliest. Fallback: a percentage up to 100 with context words.
- **Projects:** the first line of a block in the projects section (starts capitalised or with a digit, 3 to 100 characters, follows a blank line, heading or bullet, not date-only, not ending with a full stop, not a label such as Tech, Tools, Role), cut at `|`, `-`, `:` or `(`.
- **Limitation:** formats outside these patterns are not found; names and addresses are not extracted at all.

### 5.4 Skill extraction (`skills.py`)
- **Exact pass:** spaCy `PhraseMatcher` over each skill's name and aliases, case-insensitive. `exact_case` spellings need exact capitalisation. `context_required` spellings count only in a skills section or after list or tool phrases. Lines that are category labels ("Operating Systems: Linux, Windows") are skipped. Overlaps keep the longest match.
- **Fuzzy pass:** RapidFuzz `fuzz.ratio`, **threshold 90**, candidates of **at least 8 characters**, up to 3 tokens, never across lines, compared with aliases and names of at least 8 characters that start with the same letter and have the same word count. Plural versus singular only differences are rejected (except the singular of a plural canonical name not ending in "ics"). Hits are marked `possible`, carry the similarity, and **do not count toward scores** until the student confirms them.
- **Output:** each skill with every mention (start, end, snippet) and its category.
- **Limitation:** a skill not in the 495-skill taxonomy can never be reported; synonyms not in the aliases are missed; short names such as "C" depend on `exact_case` and `context_required` rules.

### 5.5 Evidence grading (`evidence.py`)
- **Rule:** a skill is **applied** (strength **1.0**) if any mention is inside a projects or experience section, otherwise **listed** (strength **0.5**). A skill found only by fuzzy matching is `possible` (`counts_toward_score = false`).
- **Output:** up to 3 evidence items per skill with a snippet (the line or a 160-character window) and offsets.
- **Limitation:** a mention in the right section is assumed to be real usage; the analyzer does not read sentence meaning.

### 5.6 Role comparison (`compare.py`)
- **Rules:** importance weights **core 3, important 2, bonus 1**. Per skill: `matched` (strength 1), `partial` (more than 0, below 1), `possible`, or `missing`. Roles are compared in the order requested, or all 22 sorted best first when none is requested. Separately, `best_fit` ranks every role and returns the top three with readiness above zero (the same readiness formula, the core skills matched, how many core skills the role has and the main missing one). An unknown role id gives `UnknownRoleError`, returned as 422.
- **Output:** per role: score, per-skill status, and a breakdown per importance group.

### 5.7 Scoring (`compare.py`)
- **Readiness = Σ(weight × strength) ÷ Σ(weight) × 100**, rounded to one decimal, always returned with its breakdown (earned and possible points per importance group).

### 5.8 Quality checks (`quality.py`)
Four groups with weights: **Structure 0.25, Impact 0.35, Skills evidence 0.25, Contact and links 0.15**. Each check has an id, severity, message and the text offsets it refers to.
- **Structure:** education present (3 points), skills section (3), projects or experience (3), summary (1), certifications or achievements (1), length between 150 and 900 words (2).
- **Impact (per bullet, 100 points):** action verb at the start 40 (verbs ending in "ed" or in an irregular list; a weak-start list fails), a number that is not a year 30, a named tool 30. Findings per bullet are capped at 8. The aggregate checks pass at 70 percent or more.
- **Skills evidence:** share of counted skills that are applied (pass at 50 percent); findings for listed-only skills capped at 6.
- **Contact:** email 30, phone 25, LinkedIn 25, GitHub 20.
- **Limitation:** the verb and tool lists are fixed word lists; bullets are detected from line shape.

### 5.9 Suggestions (`suggestions.py`)
Rule-based, at most 12, sorted high, medium, low. Every suggestion has a reason. Rules: missing core skills (up to 4, high); missing important skills (up to 3, medium); listed-only skills to show in a project (up to 3); possible skills to confirm (up to 4); no projects or experience; no skills section; no education or CGPA; 8 or more listed skills and none applied; no numbers in work sections; fewer than 120 words; missing email, phone or profile links. Focus roles are the first two targeted roles, or the best role when none is targeted.

### 5.10 `/compare` (`compare_skills`)
Recomputes role readiness from a list of skills with strengths, without re-reading text. In the code base it is exposed as `POST /compare`; the Spring API does not call it (it calls `/revise` for edits).

### 5.11 `/revise` (`revise.py`)
Re-reads the stored text, then applies the student's edits: **confirm** works only on `possible` skills, **remove** only on skills the engine detected, **add** only on skills that exist in the taxonomy and were not already found. Added skills count as **listed (0.5)**. It recomputes the roles and suggestions. A text or edit that no longer fits gives 422, which the API reports as 409 `analysis_outdated`.

### 5.12 Job description match (`jd.py`)
- **Rules:** requirement level comes from headings (lists of must-have, nice-to-have and ignored headings) and wording; exact taxonomy mentions only (no fuzzy). Weights **must 2, nice 1**. **Match % = Σ(weight × strength) ÷ Σ(weight) × 100** using the resume's effective skill strengths. Output: matched, missing and extra skills (resume skills the job did not ask for) and the job sentences each requirement came from.
- **Limitation:** only skills in the taxonomy count as requirements.

### 5.13 AI rewrite
**Not built, and not planned.** There is no bullet-rewrite endpoint. The only LLM feature is the Gemini career advisor.

### 5.14 ML layers (`semantic.py`, `classifier.py`, `ner.py`, flags above)
- **Semantic similarity** (on): embeds sentences with MiniLM once at startup (all 495 skill descriptions) and per request; outputs `semantic_fit` per role (resume against role summary), `semantic_similarity` for a job description, and `semantic_best` (closest resume sentence, with offsets and similarity) per requirement. Needs the resume text in `/jd-match` (`resume_text`, sent by the API). Never changes a score.
- **Category classifier** (on in compose): cleans the text (links, emails, phone numbers, 5+ digit tokens, address patterns), predicts one of 43 US-style labels, returns the top three with calibrated probabilities and the top words from the linear weights, with a note that labels do not map to PlaceWise roles. About 7 ms per resume.
- **Semantic skill suggestions and NER** (off): return suggestions with evidence sentence and confidence that would count only after confirmation; measured as not better than the rules.
- **Limitations:** see `docs/ml-report.md` section 7.

---

## 6. End-to-end request flow

**Analyze resume**
1. Browser (`/s/resume`): the form sends `POST /api/v1/resumes/analyze` with the text and chosen role ids, with the access token as a bearer header. A refresh happens first if the token has expired (one retry on 401).
2. Spring (`ResumeController` then `ResumeService.analyze`): checks role STUDENT, at least 200 characters after trimming, role ids known and at most 14.
3. `AiServiceClient.analyze` calls `POST {AI_SERVICE_URL}/analyze` on the internal Docker network. No database transaction is open during this call. JDK HttpClient, HTTP/1.1, **10 second** connect and read timeout.
4. ai-service runs the pipeline in memory and returns the result. It stores nothing and does not log text.
5. Spring stores one `resume_analysis` row: raw text, target roles, result (JSONB), engine version, and the summary columns `top_role`, `top_score`, `skill_count`. Returns 201 with the analysis.
6. Browser opens `/s/resume/{id}`.

**Errors:** analyzer rejects the input (422) gives `AiRejectedException` and a 4xx to the client; analyzer down, timed out or returning garbage gives `AiUnavailableException` and **503 `analysis_unavailable`** with a retry hint of 30; the UI maps these to a toast or field error. Problem responses use RFC 9457 problem+json.

**Edit skills** (`PATCH /api/v1/resumes/analyses/{id}/skills`): owner check, validate edits, call ai-service `/revise` with the stored text, store `confirmed_skills` (the edits, the effective skills, roles and suggestions). No edits resets to the analyzer result. 422 from the analyzer becomes 409 `analysis_outdated`.

**Job description match** (`POST /api/v1/resumes/analyses/{id}/jd-matches`): owner check, job text at least 200 characters (database allows 200 to 8,000), send the effective skills and job text to ai-service `/jd-match` (same timeout and 503 behaviour), store a `jd_match` row (text, percent, result). History is listed newest first, top 50. Delete removes one match; deleting the analysis cascades.

**AI rewrite:** not found.

**Sign-in** (for reference): `POST /api/v1/auth/login` returns the access token in the body and sets the refresh cookie; a `sign_in_event` row is written on success.

---

## 7. APIs

### Spring API (`/api/v1`, base port 8080). Rules live in `AccessRules.RULES`: first match wins; any path not listed requires sign-in.

| Method and path | Who | Summary |
| --- | --- | --- |
| `GET /health` | public | health |
| `GET /departments` | public | list departments |
| `POST /auth/register` | public | student registration (name, college email, roll no, department, graduation year, password); 409 on duplicate email or roll no |
| `POST /auth/login` | public | email or roll number plus password; returns access token and user, sets refresh cookie; 401 generic error, 403 `account_disabled`, 429 with Retry-After |
| `POST /auth/refresh` | public (cookie) | rotates the refresh token, returns a new access token |
| `POST /auth/logout` | public (cookie) | revokes the session family, clears the cookie |
| `POST /auth/forgot-password` | public | always 202 |
| `POST /auth/reset-password` | public (token) | sets a new password from a reset or invite token |
| `GET /me` | signed in | current user |
| `POST /me/password` | signed in | change password |
| `GET /me/career-interests`, `PUT /me/career-interests` | STUDENT | read and replace chosen roles |
| `GET /roles`, `GET /skills` | signed in | catalogue |
| `POST /resumes/analyze` | STUDENT | analyze text, returns 201 |
| `GET /resumes/analyses?page&size` | STUDENT | own history (default size 10, cap 50) |
| `GET /resumes/analyses/{id}` | STUDENT (owner) | full analysis; `outdated` is true when the analyzer's engine version (read from its `/health`, not asked again for 15 s after a failure) differs from the one stored with the analysis |
| `PATCH /resumes/analyses/{id}/skills` | STUDENT (owner) | confirm, remove, add skills |
| `DELETE /resumes/analyses/{id}` | STUDENT (owner) | delete analysis and its matches |
| `POST /resumes/analyses/{id}/jd-matches` | STUDENT (owner) | create match, 201 |
| `GET /resumes/analyses/{id}/jd-matches` | STUDENT (owner) | list matches |
| `GET /resumes/analyses/{id}/jd-matches/{matchId}` | STUDENT (owner) | one match |
| `DELETE /resumes/analyses/{id}/jd-matches/{matchId}` | STUDENT (owner) | delete one match |
| `GET /faculty/questions`, `GET /faculty/questions/{id}`, `POST`, `PUT /{id}`, `POST /{id}/retire`, `DELETE /{id}` | FACULTY, flag `assessments.question_bank` | filter and page the bank (size cap 100), create, edit, retire or delete a question; seed questions are read only (403 `seed_question`), questions of another teacher 403 `not_owner`, a question in a started assessment is frozen (409) |
| `GET/POST /faculty/assessments`, `GET/PUT/DELETE /faculty/assessments/{id}`, `POST /{id}/publish`, `/{id}/unpublish`, `GET /{id}/attempts`, `GET /{id}/pending-marking`, `PUT /faculty/attempts/{attemptId}/answers/{questionId}/marks` | FACULTY (owner), flag `assessments.mock_tests` | build, publish, read attempts and mark short answers; only approved, non-coding questions can be published |
| `GET /student/assessments`, `GET /student/assessments/{id}`, `POST /student/assessments/{id}/attempts`, `GET /student/attempts/{id}`, `PUT /student/attempts/{id}/answers/{questionId}` (204, or 409 `attempt_closed`), `POST /student/attempts/{id}/submit` | STUDENT, flag `assessments.mock_tests` | list what is open to the student, start or resume an attempt, autosave an answer, submit |
| `GET /student/attempts/{id}/result`, `GET /student/progress/topics`, `GET /student/scores` | STUDENT (owner), flag `assessments.results` | score, accuracy, topic breakdown and answer review; per-topic trend; latest scores |
| `GET /admin/overview` | ADMIN | user totals |
| `GET /admin/permissions` | ADMIN | the permission matrix |
| `GET /admin/users`, `POST /admin/users` | ADMIN | list with filters and role counts; create staff and email an invite |
| `POST /admin/users/{id}/resend-invite` | ADMIN | new invite link |
| `PATCH /admin/users/{id}/status` | ADMIN | activate or deactivate (cannot deactivate yourself) |
| `GET /admin/stats/signups?weeks`, `/departments`, `/sign-ins?days`, `/recent-sign-ins` | ADMIN | chart data, weeks and days zero-filled in UTC |
| `/v3/api-docs/**`, `/swagger-ui/**` | public | API documentation |

### ai-service (internal only; compose exposes port 8000 to the internal network, no published port)

| Method and path | Summary |
| --- | --- |
| `GET /health` | health, with the analyzer's `engine_version` |
| `POST /analyze` | full analysis of text for optional role ids; adds `semantic_fit` per role and `predicted_category` when those layers are on |
| `POST /compare` | role readiness from a list of skills and strengths |
| `POST /revise` | re-read text and apply skill edits |
| `POST /jd-match` | match a job description to a resume's skills; optional `resume_text` adds `semantic_similarity` and `semantic_best` per requirement |

Not found: authentication on the ai-service itself (it relies on the internal network). Its 422 handler removes the echoed input; unexpected errors log only the exception type and return 500 "The analysis could not be completed."

---

## 8. Database

PostgreSQL 18, UUID primary keys `DEFAULT uuidv7()`, `ddl-auto: validate`, all changes via Flyway.

| Table (migration) | Purpose | Key columns | Relationships and indexes |
| --- | --- | --- | --- |
| `department` (V1, rows in V2) | the six departments | `code` (unique), `name` | |
| `app_user` (V1, `invite_pending` in V5) | every account | `email`, `password_hash`, `full_name`, `role` (check: STUDENT, FACULTY, TP_HEAD, ADMIN, RECRUITER), `status` (ACTIVE, INACTIVE), `department_id`, `last_login_at`, `invite_pending` | FK `department`; unique index on `lower(email)`; index on `role` |
| `student` (V1) | student profile | `user_id` (PK), `roll_no` (unique), `department_id`, `graduation_year` (2000 to 2100) | FK `app_user` cascade; index on department |
| `faculty_assignment` (V1) | faculty to student links | `faculty_id`, `student_id` | unique pair; index on student; no feature uses it yet |
| `refresh_token` (V1, `rotated_at` in V4) | refresh sessions | `family_id`, `token_hash` (unique, SHA-256), `expires_at`, `revoked_at`, `rotated_at` | FK `app_user` cascade; indexes on family and user |
| `password_reset_token` (V1) | reset and invite links | `token_hash` (unique), `expires_at`, `used_at` | FK `app_user` cascade; index on user |
| `login_attempt` (V1) | failed sign-ins for rate limiting | `identifier`, `ip_address`, `attempted_at` | index on (identifier, ip_address, attempted_at) |
| `skill` (V3) | taxonomy mirror | `slug` (unique), `name`, `category` | |
| `job_role` (V3, `role_group` in V11) | role catalogue | `slug` (unique), `name`, `summary`, `branches` JSONB, `role_group` (`technical` or `non_technical`, checked) | |
| `role_skill` (V3) | role to skill with importance | `importance` (core, important, bonus) | FKs cascade; unique (role, skill); index on skill |
| `career_interest` (V3) | student's chosen roles | `student_id`, `role_id` | unique pair; cascade; index on role |
| `resume_analysis` (V3) | saved analyses | `raw_text` (200 to 20,000 chars), `target_roles` JSONB, `result` JSONB, `confirmed_skills` JSONB, `engine_version`, `top_role`, `top_score` (0 to 100), `skill_count` | FK `student` cascade; index (student, created_at desc); GIN index on `result` |
| `sign_in_event` (V6) | successful sign-ins for the admin chart | `user_id`, `signed_in_at` | FK cascade; index on time |
| `question` (V13, rows from `R__SeedQuestionBank`) | the question bank | `seed_key` (unique, for seed rows), `type` (mcq_single, mcq_multi, numeric, short_answer, coding), `topic`, `department_id` (null means all), `difficulty`, `marks`, `explanation`, `options`, `numeric_answer`, `tolerance`, `accepted_answers`, `test_cases`, `status` (draft, in_review, approved, retired), `source` (seed or faculty), `created_by` (no foreign key, so seed rows survive account deletion) | |
| `assessment` (V13) | a timed test | `title`, `track` (technical, aptitude, non_technical), `department_id` (null means all), `duration_minutes` (5 to 300), `starts_at`, `ends_at`, `total_marks`, `sections`, `proctoring` (JSON: `level` off, basic or strict; `warningThreshold`; `autoSubmit`; `allowBasicFallback`), `max_attempts` (1 to 10), `published`, `created_by` | FK `app_user` cascade |
| `assessment_question` (V13) | questions in a test | `section_id`, `position`, `marks` | PK (assessment, question) |
| `attempt` (V13) | one student's go at a test | `attempt_no`, `started_at`, `deadline_at` (started plus duration), `submitted_at`, `status` (in_progress, submitted, auto_submitted), `score`, `max_score`, `pending_count` | FKs cascade; unique (assessment, student, attempt_no) |
| `answer` (V13) | saved answers | `response` (list of texts), `flagged`, `correct` (null while a teacher has to mark), `awarded`, `graded_by` | PK (attempt, question) |
| `jd_match` (V7) | saved job matches | `analysis_id`, `jd_text` (200 to 8,000), `match_percent` (0 to 100), `result` JSONB | FK `resume_analysis` cascade; index (analysis, created_at desc) |

Flyway history lives in `flyway_schema_history`. Repeatable migration: `R__SeedCatalogue` (Java).

---

## 9. Authentication and security

| Topic | What the code does |
| --- | --- |
| Roles | STUDENT, FACULTY, TP_HEAD, ADMIN, RECRUITER; the home route is `/s`, `/f`, `/tp`, `/admin`, `/r`; a wrong role goes to `/403` |
| Passwords | BCrypt strength **12**; minimum **8** characters, at most 72 bytes, at least one letter and one digit |
| Access token | JWT, HS256, **15 minutes**, issuer checked, role claim becomes `ROLE_*`; the secret must be at least 32 bytes or the API will not start; the browser keeps it in memory only |
| Refresh token | 32 random bytes, Base64url; only the SHA-256 digest is stored; cookie `refresh_token`, httpOnly, Secure (configurable), SameSite=Strict, path `/api/v1/auth`, **7 days**; rotated on every refresh; revoked on logout |
| Reuse detection | reuse of a revoked token revokes the whole family, except a token rotated less than **10 seconds** ago (`app.auth.refresh-grace`; `0s` turns this off), which gets a second live token in the same family. Reuse after the window, after logout or revocation, or for a deactivated account revokes the family |
| Rate limiting | **5** failed sign-ins per **15 minutes** per identifier and IP (stored in `login_attempt`), then 429 with Retry-After; cleared on success |
| Sign-in errors | one generic message; a dummy hash comparison hides timing differences between unknown and known accounts |
| Password reset | `forgot-password` always 202; token single use, **30 minutes**, stored hashed; reset revokes all of the user's sessions; email via SMTP (Mailpit in development) |
| Invites | admin creates the account with `invite_pending`; the person gets a `/set-password` link valid **24 hours**; the admin never sees a password or a link; if the email cannot be sent the account is undone |
| Deactivation | revokes all refresh tokens; `ActiveUserFilter` checks the account on every request, so an access token stops working at once (401) |
| Authorization | `AccessRules` is the single list used by `SecurityConfig` and by the admin permission matrix; per-record ownership checks on resumes and matches |
| Other headers and CORS | stateless, CSRF disabled (bearer tokens); CORS only for `WEB_ORIGIN`; nosniff, frame deny, no-referrer, and `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` on `/api/**` |
| Demo accounts guard | `DemoAccountSeeder` refuses to start the API if enabled under a `prod` or `production` profile |

**Privacy:** resume and job text are never logged: the request records override `toString`, the ai-service strips echoed input from error bodies and logs only exception types, and Hibernate's core logger is held at INFO. Only the owning student can read an analysis or match. Proctored tests log only the event type, the time and the question number; no video, picture, audio or typed text is sent or stored, and the camera check runs in the browser.

---

## 10. Frontend

### Routes

Auth (public): `/login`, `/register`, `/forgot-password`, `/reset-password`, `/set-password`. Shared: `/settings/account` (change password, real), `/notifications` (UI only), `/403`, `/404`, `/500`, `/dev/components` (component gallery, development use).

| Role | Route | Purpose | Real or UI only | API |
| --- | --- | --- | --- | --- |
| Student `/s` | `/s` | overview | UI only (profile checklist reads the signed-in user) | `GET /me` |
| | `/s/onboarding` | choose career interests | Real | `GET/PUT /me/career-interests`, `GET /roles` |
| | `/s/profile` | profile and checklist | Real read of the user and departments | `GET /me`, `GET /departments` |
| | `/s/resume` | analyzer input and history | Real | `/resumes/*`, `/roles` |
| | `/s/resume/:id` | report with Skills, Gaps, Quality, Suggestions, Job match and AI insights (predicted field, meaning-level fit, how the layers work) | Real | `/resumes/analyses/{id}`, skills PATCH, `/jd-matches` |
| | `/s/career` | roles and interests | Real | `/roles`, `/me/career-interests` |
| | `/s/assessments`, `/s/assessments/:id/start`, `/s/assessments/:id/take` | test list (Available, Upcoming, In progress, Completed, Missed), rules page (consent, device check and full screen only when proctoring is on), the timed test (with consent, camera step and warnings when proctored) | Real (flag `assessments.mock_tests`; proctoring by `proctoring.*`) | `/student/assessments*`, `/student/attempts/*` |
| | `/s/results/:attemptId`, `/s/progress` | score, accuracy, topic breakdown, answer review; per-topic trend chart and table | Real (flag `assessments.results`) | `/student/attempts/{id}/result`, `/student/progress/topics` |
| | `/s/roadmap`, `/s/training/technical`, `/s/training/non-technical`, `/s/training/:topic/:lesson`, `/s/practice/coding/:id`, `/s/interviews`, `/s/drives`, `/s/drives/:id`, `/s/feedback` | learning, drives | UI only | none (pending hooks) |
| Faculty `/f` | `/f/questions`, `/f/questions/new`, `/f/questions/:id` | question bank list with filters, question form for every type | Real (flag `assessments.question_bank`) | `/faculty/questions*`, `/departments` |
| | `/f/assessments`, `/f/assessments/new`, `/f/assessments/:id`, `/f/assessments/:id/results` | assessment list with publish, unpublish and delete, builder, attempts and marking of short answers | Real (flag `assessments.mock_tests`) | `/faculty/assessments*`, `/faculty/attempts/*` |
| | `/f`, `/f/students`, `/f/students/:id`, `/f/mentoring` | overview, students, mentoring | UI only | none |
| | `/f/proctoring` | integrity reports: per-test table, event timeline, review outcome and notes, exemptions | Real (flag `proctoring.review`) | `/faculty/proctoring/attempts*`, `/faculty/assessments/{id}/exemptions` |
| T&P `/tp` | `/tp`, `/tp/analytics`, `/tp/drives`, `/tp/drives/new`, `/tp/drives/:id/eligibility`, `/tp/drives/:id/shortlist`, `/tp/academic-import`, `/tp/placements` | drives and analytics | UI only | none |
| Admin `/admin` | `/admin` | overview and charts | Real | `/admin/overview`, `/admin/stats/*` |
| | `/admin/users` | users | Real | `/admin/users*`, `/departments` |
| | `/admin/departments` | departments | Real list | `GET /departments` |
| | `/admin/roles` | permission matrix | Real | `GET /admin/permissions` |
| | `/admin/audit` | audit log | UI only | none |
| | `/admin/settings` | settings form | UI only (shows "not available") | none |
| Recruiter `/r` | `/r`, `/r/drives/:id` | drives and approved candidates | UI only | none |

Unknown paths under each role render a role placeholder page.

### Design system (`apps/web/src/styles/tokens.css`, mapped in `src/index.css`)

- **Direction:** "Ocean blue + navy sidebar", light by default for everyone, dark only if chosen (`localStorage` key `theme`).
- **Light tokens:** `--bg` #EEF2F8, `--surface` #FFFFFF, `--surface-muted` #F5F8FC, `--border` #DDE4EE, `--text` #12233D, `--text-muted` #5B6B82, `--primary` #1E63C9 (hover #174D9C, subtle #EAF1FC, `--primary-text` #1E63C9), accent #E8901C / #FDF2E3 / #9A5A0A, teal #1F9E8F / #E3F5F2 / #136B61, violet #7A56D6 / #F0EBFC / #5B3DAE, success #1E8A55 / #E4F4EB / #14683F, warning #E8901C / #FDF2E3 / #9A5A0A, danger #C2362F / #FBE9E8 / #A82C26, charts 1 to 6 #1E63C9 #E8901C #1F9E8F #7A56D6 #D6407A #6A7A8C, sidebar #0F2747 with text #C9D6EA, section labels #8DA2C2, active pill #1E63C9. Dark values exist for each (for example `--bg` #0E1726, `--primary` #5B9BEA, `--primary-text` #9CC2F3, sidebar #0A1A30).
- **Fonts:** Inter (body) and JetBrains Mono (IDs and code). **Layout:** 240 px navy sidebar collapsible to 64 px, mobile sheet; 56 px white top bar with search, notifications, theme toggle and account menu; tables become stacked rows below 768 px.
- **Key shared components (`src/components`):** `PageHeader`, `DataTable`, `StatCard` (icon and tone required), `FilterBar`, `EmptyState`, `ErrorState`, `ChartCard`, `StatusBadge`, `Section`, `IconChip`, `SectionTabs`, `ReadinessGauge`, plus shadcn-style primitives in `components/ui`.

### Demo mode

**Does not exist.** No `VITE_DEMO_MODE` reference and no `src/demo` folder in the code. `CLAUDE.md` describes it, but it was not built. Pending hooks always return empty results. Separately, six **demo accounts** exist on the backend (section 12).

---

## 11. Testing and quality

| App | Count | What it covers |
| --- | --- | --- |
| Web unit (Vitest) | **398 tests in 36 files**; all passed at the last full run | components, auth session and guards, schemas, API client, pending hooks, resume report and job match, admin screens, student and faculty assessment pages |
| API (JUnit, Testcontainers PostgreSQL) | **243** `@Test` methods plus 3 `@ParameterizedTest` methods in 30 test files (a count of declarations; a parameterized test runs once per case, and the full `./mvnw verify` was not run in this update, only CI's run of it) | one integration test class per controller (auth login, registration, refresh/logout, password reset, admin users, admin stats, permissions, resumes 20 tests, JD match 7, question bank 6, assessments 9, scoring 7, catalogue, career interests, me, security, seeders) and unit tests for tokens, password policy and the analyzer client |
| ai-service (pytest) | **417 tests** passing and 6 skipped (the OCR ones, which need Tesseract) at the last run | each pipeline stage, API, data validation, JD match, accuracy |
| End-to-end (Playwright) | **64** `test(` declarations in 15 spec files (a text count; some specs generate more by looping over routes and roles: a full local run executed 134 tests) | auth, student, faculty, T&P, admin, resume (including job match), keyboard navigation, accessibility (axe), design audit at 375, 768 and 1280 px in light and dark, screenshots |

**Analyzer accuracy (`apps/ai-service/tests/test_accuracy.py`):** 15 hand-labelled synthetic resumes (CSE/IT 4, ECE 2, EEE 2, Mechanical 2, Civil 2, Non-technical 2, Edge cases 1), 298 labelled skills, **precision 1.0 and recall 1.0** overall and per branch, 6 labelled `possible` skills. Test thresholds: at least 0.9 overall and per branch, 0.85 per resume, 95 percent evidence-grade agreement. **Why the number is optimistic:** the resumes and the labels were written by the same people who wrote the engine, and aliases were tuned while labelling. It is a regression check, not a measure of accuracy on real resumes. No evaluation on real student resumes was found.

**CI (`.github/workflows/ci.yml`)** triggers on push to `main`, pull requests and manual dispatch:
- `web`: install, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
- `api`: Temurin 21, `./mvnw -B verify` (Testcontainers needs Docker on the runner).
- `ai-service`: `uv sync --frozen`, `ruff check`, `ruff format --check`, `mypy app`, `pytest`.
- `e2e`: only on push to `main` or manual dispatch, 75 minute timeout; writes a CI `.env` (with `APP_SEED_DEMO_ACCOUNTS=false`), builds and starts the stack, waits for health, installs Playwright and runs the whole suite, uploads the report on failure.

---

## 12. How to run it

**Prerequisites:** Docker Desktop (Compose), Node 22.13.1 with pnpm 12.18.0, and for tests without Docker images: Java 21 and uv with Python 3.12.

**Commands**
```sh
cp .env.example .env            # fill in the values (names below)
docker compose up -d --build    # postgres, mailpit, ai-service, api
cd apps/web && pnpm install && pnpm dev    # http://localhost:5173
```
Ports: web 5173, API 8080, Mailpit UI 8025 (SMTP 1025), PostgreSQL 5432; the e2e API runs on 8081 and the e2e web server on 5174. Tests: `cd apps/web && pnpm lint && pnpm typecheck && pnpm test`; `cd apps/api && ./mvnw verify`; `cd apps/ai-service && uv run pytest`; `cd apps/web && pnpm e2e` (starts its own API through the `e2e` profile).

**Environment variables (names only):** `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `WEB_ORIGIN`, `AI_SERVICE_URL`, `SMTP_HOST`, `SMTP_PORT`, `APP_SEED_DEMO_ACCOUNTS`; optional `E2E_POSTGRES_DB`. The API also reads `DB_URL`, `DB_USER`, `DB_PASSWORD` (set by Compose). Web: none required.

**Demo accounts** (created only when `APP_SEED_DEMO_ACCOUNTS=true`; Compose defaults it to true; local use only; all use the same public password in the README):

| Email | Role | Lands on |
| --- | --- | --- |
| student@place.com | STUDENT (roll DEMO0001, CSE, 2027) | `/s` |
| student2@place.com | STUDENT (roll DEMO0002, ECE, 2027) | `/s` |
| faculty@place.com | FACULTY (CSE) | `/f` |
| tp@place.com | TP_HEAD | `/tp` |
| recruiter@place.com | RECRUITER | `/r` |
| admin@place.com | ADMIN | `/admin` |

The first administrator also comes from `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

---

## 13. Worked example

Input: synthetic fixture `apps/ai-service/tests/fixtures/resumes/01_cse_fullstack.txt` (1,329 characters), run through the real engine (`engine_version 1.1.0`) for `backend-developer` and `frontend-developer`.

**Sections found (offsets):** header 0 to 109, summary 109 to 185, education 185 to 300, skills ("TECHNICAL SKILLS") 300 to 567, projects 567 to 1002, experience ("INTERNSHIP") 1002 to 1216, achievements 1216 to 1329.

**Fields:** email rahul.verma@example.com; phone "+91 98450 12345"; links github.com/rahulverma and linkedin.com/in/rahul-verma; education "B.Tech in Computer Science and Engineering, Example Institute of Technology (2021 - 2025)"; CGPA 8.45 of 10; projects "Campus Marketplace" and "Expense Tracker".

**Skills:** 28 detected, 0 possible, 15 applied. Five examples:

| Skill | Strength | Evidence (section, offsets, snippet) |
| --- | --- | --- |
| Docker | applied 1.0 | projects 795 to 801: "Containerised the app using Docker and deployed on AWS EC2." (2 mentions) |
| React | applied 1.0 | projects 597 to 602 (3 mentions) |
| MySQL | applied 1.0 | projects (3 mentions) |
| Git | applied 1.0 | experience 1192 to 1195: "Collaborated with a team of five using Git and Agile sprints." |
| Python | listed 0.5 | skills 346 to 352: "Languages: Java, JavaScript, Python, SQL" |

**Readiness**

| Role | Score | Earned / possible | Core (w3) | Important (w2) | Bonus (w1) | Missing core |
| --- | --- | --- | --- | --- | --- | --- |
| Backend Developer | **47.1** | 24.5 / 52.0 | 2 matched, 3 partial, 1 missing; 10.5 / 18 | 5 matched, 2 partial, 5 missing; 12 / 24 | 2 matched, 8 missing; 2 / 10 | Database Design |
| Frontend Developer | **37.8** | 15.5 / 41.0 | 2 matched, 3 partial, 1 missing; 10.5 / 18 | 2 matched, 5 missing; 4 / 14 | 1 matched, 8 missing; 1 / 9 | Responsive Design |

**Top 3 suggestions (8 in total):**
1. (high, skill gap) "Learn Database Design and show it in a project." Reason: Database Design is a core skill for Backend Developer and was not found in your resume.
2. (high, skill gap) "Learn Responsive Design and show it in a project."
3. (high, evidence) "Show Algorithms in a project or internship, not only in a list."

**Quality score 82.4:** Structure 100, Impact 82.9, Skills evidence 53.6, Contact and links 100; 13 of 24 checks passed. Example findings: `impact:bullet:635` (low, name the tool), `impact:bullet:716`, `860` and `1153` (medium, add a number).

---

## 14. Limitations and future work

**Current limitations (found in the repo)**
- Text input only: no PDF or image upload and no OCR.
- Skills outside the 495-skill taxonomy and role needs outside the 22 roles cannot be reported. Only the project team edits both files.
- The rules only match words: they do not understand meaning. The ML layers add meaning-level comparison, but the two that look for skills (semantic suggestions and NER) did not beat the rules and are off. A skill mentioned in a project section counts as applied even if the sentence says otherwise.
- The classifier and NER model are trained on public, mostly US resumes; the category labels do not map one-to-one to our 22 roles. No ML layer has been evaluated on real student resumes.
- The accuracy figure (1.0 precision and recall) is on synthetic, self-labelled resumes and should not be quoted as real-world accuracy. No test on real resumes was found.
- Contact and CGPA extraction rely on regular expressions and miss unusual formats.
- Real areas are admin, the resume analyzer and, behind flags that are off by default, the question bank and mock tests (Phase 2). T&P, recruiter, training, drives, coding, proctoring, notifications, audit log and settings have no backend and show empty states; their forms say saving is not available.
- Mock tests: short answers are marked by hand only (there is no automatic matching of the accepted answers), there is no negative marking, coding questions cannot be used in a test yet. A question or assessment cannot be changed once a student has started it.
- Proctoring is a deterrent, not proof. It cannot see a second device, a person beside the student or a phone, and the camera check judges only the number of faces and the head turn, so glasses, poor light or a webcam placed to the side can raise false alerts. Events need human review. It needs a desktop browser with full screen.
- `faculty_assignment` is created but unused. Department create and edit have no endpoint.
- The ai-service has no authentication of its own; it relies on the internal Docker network.
- No retention or purge job was found for tokens, login attempts, sign-in events or old analyses.
- The real-data student overview and the `VITE_DEMO_MODE` sample-data mode described in `CLAUDE.md` are not built. `CLAUDE.md` also lists `docs/architecture.md`, `docs/api.md`, `docs/design-system.md` and `docs/decisions/`, which are not in the repo.
- Some tool versions are given only as tags (`postgres:18`, `mailpit:latest`, `uv:latest`) and Spring-managed library versions were not individually read.

**Planned next (from `CLAUDE.md` and `docs/milestone-1-status.md`; none of it exists yet)**
- Real-data student overview and a demo mode with labelled sample data.
- PDF and image resume upload with OCR.
- The eligibility engine and shortlists, drives, exports, recruiter access control, notification delivery, and the personalised roadmap.
- Evaluating all layers on real student resumes with consent; growing the taxonomy from reviewed NER candidates.
- Learning from placement outcomes: no plan found beyond "continuous updates" listed as future.

## Addendum: Phase 3, coding practice

Behind the flags `coding.practice`, `coding.authoring` and `coding.in_assessments` (all off by default).
Details and limits are in `docs/coding-practice.md`.

- **Code runner:** a self-hosted Piston container (`infra/piston`, image `placewise-piston`, about 4 GB,
  compose profile `coding`, privileged, internal network only). Python 3.12.0, GCC and G++ 10.2.0,
  Node 20.11.1, Java 21.0.5.
- **Tables (V14):** `coding_problem`, `coding_test`, `coding_submission`, and `question.problem_id`.
  The 40 starter problems are loaded by the repeatable migration `R__SeedCodingProblems` from
  `seed/coding_problems.json` (16 easy, 18 medium, 6 hard).
- **Student endpoints** (`STUDENT`, flag `coding.practice`), under `/api/v1/student/coding`:
  `GET problems`, `GET problems/{id}`, `POST problems/{id}/run`, `POST problems/{id}/submit`,
  `GET problems/{id}/submissions`, `GET submissions/{id}`, `GET stats`.
- **Authoring endpoints** (`FACULTY`, `ADMIN`, flag `coding.authoring`): `GET/POST /api/v1/coding/manage/problems`,
  `GET/PUT/DELETE /api/v1/coding/manage/problems/{id}`, `GET /api/v1/admin/coding/submissions`,
  `DELETE /api/v1/admin/coding/submissions/{id}`.
- **Web routes:** `/s/practice`, `/s/practice/coding/:id`, `/f/problems`, `/f/problems/new`,
  `/f/problems/:id`, `/admin/problems` (and the same two under it). The student Progress page gains a
  coding card.
- **Mock tests:** a coding question may carry a `problemId`; it is marked from the best submission made
  during the attempt.
- **Tests:** API unit and integration tests for the verdicts, limits, rate limit, endpoints, seed and
  coding in tests; `PistonIntegrationTest` and `e2e/coding.spec.ts` run in the `coding` CI job.

## Addendum: Phase 4, proctoring

Behind the flags `proctoring.monitoring`, `proctoring.camera_check` and `proctoring.review` (all off by
default; the last two are named "Camera proctoring" and "Integrity reports"). A deterrent, not proof.

- **Levels:** each assessment's `proctoring` JSON has `level` (`off`, `basic`, `strict`),
  `warningThreshold` (1 to 20, default 5), `autoSubmit` and `allowBasicFallback`. The level a student gets is
  limited by the flags: no `proctoring.monitoring` means off, no `proctoring.camera_check` turns strict into basic.
- **Tables (V15):** `attempt` gains `shuffle_seed`, `session_id`, `session_seen_at`, `proctoring_level`,
  `consented_at`, `warnings`, `extra_minutes`, `exempt`, `auto_reason`; new `attempt_event` (type, question
  number, time, whether it was counted as a warning), `proctoring_exemption` and `attempt_review`.
- **Events stored:** `tab_hidden`, `tab_visible`, `window_blur`, `window_focus`, `fullscreen_exit`,
  `fullscreen_enter`, `copy_attempt`, `paste_attempt`, `context_menu`, `no_face`, `multiple_faces`, `face_away`,
  `camera_lost`, `second_session`, `consent_given`, `camera_denied`. Never stored: video, frames, pictures,
  audio, what the student typed or the page they switched to. The same event within a second is stored once
  (camera events within 5 s), a tab hide that follows a counted blur is not counted twice, and an attempt keeps
  at most 500 events.
- **Camera check (browser only):** MediaPipe Tasks Vision 1.5.0 with the short-range face detector model
  (`apps/web/public/mediapipe`, served from this site; the WASM is copied by a Vite plugin). About 1 frame a
  second. `no_face` after 3 s, `multiple_faces` after 2 s, `face_away` after more than 5 s with the nose more
  than half an eye distance from the middle of the eyes. One event per episode. The rules are pure code with unit
  tests on made-up landmarks. The library loads only when a Strict test starts (a dynamic import in
  `useFaceCheck.ts`, its own 167 KB `vision_bundle` chunk; a test fails if it becomes a static import). The CSP
  allows `wasm-unsafe-eval` for it on every page, not only on test-taking routes: the CSP is a `<meta>` tag in the
  one `index.html` that serves every route, a meta policy is fixed when the document loads and does not change on
  client-side navigation, and the repo ships no web server that could send a different header per path. A host
  that does (nginx, a CDN) can send `Content-Security-Policy` headers per path instead, with `wasm-unsafe-eval`
  only on `/s/assessments/*/take`, and drop the meta tag. It allows WebAssembly only, not `eval()`.
- **Server-side, every mock test:** the server's deadline is the only clock and `AttemptSweeper` (every 15 s)
  submits expired attempts, so a closed tab does not extend a test; answers are saved on change and every 20 s;
  one active session per attempt (a second tab or device takes over, the first is paused and gets a 409
  `session_replaced` on its next save); per-student seeded order of questions and of options.
- **Student endpoints** (`STUDENT`), under `/api/v1/student`: `POST assessments/{id}/attempts` (now takes an
  optional `{consent, camera}`; 409 `consent_required` or `camera_required`), `PUT attempts/{id}/session`,
  `POST attempts/{id}/heartbeat`, `POST attempts/{id}/events` (flag `proctoring.monitoring`),
  `GET attempts/{id}/events` (own events, after the attempt is over).
- **Faculty endpoints** (`FACULTY`, only for tests they created), under `/api/v1/faculty`:
  `GET/PUT assessments/{id}/exemptions`, `DELETE assessments/{id}/exemptions/{studentId}`,
  `GET proctoring/attempts`, `GET proctoring/attempts/{id}`, `PUT proctoring/attempts/{id}/review`
  (the last three also need `proctoring.review`).
- **Web:** the consent, camera and full-screen steps on `/s/assessments/:id/start`; the proctoring panel,
  warnings (announced with `aria-live`), pause dialog and camera preview in the test player; "Monitoring during
  this test" on the result page; level, limit and fallback fields in the test builder; `/f/proctoring`
  (per-test table, timeline, counts, review form, exemptions).
- **Not built or limited:** it cannot see a second device or another person; the camera judges only the number
  of faces and head turn; there is no automatic action beyond the optional auto-submit; a reviewed outcome changes no
  score.

## Addendum: Phase 5, roadmap and recommendations

Behind the flags `learning.roadmap` ("Roadmaps"), `learning.recommendations` ("Recommendations", needs
Roadmaps) and `learning.ai_plan` ("AI roadmap notes", needs Roadmaps and the Gemini advisor), all off by
default. Full rules and formula: `docs/roadmap.md`; every resource link: `docs/roadmap-resources.md`.

- **Planner (`apps/api/.../roadmap/Planner.java`):** pure Java, no database and no clock. Priority = role
  weight (core 3, important 2, bonus 1) x gap size (missing 1.0, listed only 0.5) x weakness from tests and
  coding (topic accuracy under 60% raises it). Weeks are filled up to the student's weekly hours; prerequisites
  come first; a test or revision task every second week; a skill that is already "applied" is never scheduled.
- **Inputs:** career interests, else the analysis's target roles, else the top 3 roles by score (never all 22);
  the latest resume analysis; mock test results by topic; coding progress by topic; weekly hours and a target date.
- **Guide data:** `apps/api/src/main/resources/roadmap/skill_guide.json` (495 skills, estimated hours for each,
  98 with free links, 124 prerequisites), built by `tools/roadmap/build_guide.py`.
- **Tables (V16):** `roadmap_plan` (one active plan per student, setup, week start) and `roadmap_task`
  (week, kind, skill or problem, hours, reason, status, how it was completed).
- **Progress:** tasks complete from the student's own activity (a problem solved, a test passed with 60% or more,
  a skill now applied in a new analysis) or by a manual tick; a re-plan keeps completed tasks and moves missed
  ones; a new week re-plans lazily on the next read.
- **Student endpoints** (`STUDENT`), under `/api/v1/student/roadmap`: `GET`, `PUT` (setup), `POST /replan`,
  `PATCH /tasks/{id}`, `GET /recommendations` (flag `learning.recommendations`), `POST /notes` (flag
  `learning.ai_plan`, counts toward the 20 AI calls a day).
- **Faculty hook** (`FACULTY`): `GET /api/v1/faculty/roadmaps/{studentId}`, read only, for assigned students;
  its screen arrives in Phase 7.
- **ai-service:** `POST /roadmap-notes` writes a summary and week tips from the de-identified plan only. In code,
  every id must exist and belong to its week, a tip may name only skills of that week's tasks, no links, no
  exclamation marks, length caps. Anything else is dropped and counted.
- **Web:** `/s/roadmap` (setup form, weeks with tasks, planned versus done, Re-plan, notes card) and the
  "Next best actions" card and "Tasks done" card on `/s`.
- **Tests:** `PlannerTest` (22), `RoadmapIntegrationTest` (19), `RoadmapEvaluationTest` (1), ai-service
  `test_roadmap_notes.py` (22), web `roadmap.test.tsx` (22), and `e2e/roadmap.spec.ts` (runs in the `coding` CI job).
- **Limits:** the evaluation profiles are synthetic and have no test or coding data, so the weakness boost is
  untested on real results; skills take 8 to 30 hours each, so few core gaps fit in four weeks.
