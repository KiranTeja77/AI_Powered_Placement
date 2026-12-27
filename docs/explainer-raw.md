# PlaceWise explained in plain English

This file describes what exists in the repository today. Plans appear only in section 10.
A few words are technical. They are explained the first time they appear.

> **Added since most of this was written.** Four things are newer than the sections below, which have
> not all been rewritten yet. Where a section says otherwise, trust this note.
>
> - **Feature flags.** Every new feature sits behind a switch that an admin turns on at
>   `/admin/features`. A switched-off feature does not exist for the API (it answers 404) or the web
>   app. Presets save a whole set of switches, for example "Review 0 — as last review".
>   See `docs/feature-flags.md`.
> - **Resume upload with OCR** (flag `resume.upload`, off until an admin switches it on). A student can
>   upload a PDF, Word file, PNG, JPG or WEBP, check and fix the text that was read, and then analyze it.
>   Scanned pages and photos are read with Tesseract. The file is kept on a private volume, and a daily
>   job removes files that no analysis was made from after 7 days.
> - **Gemini career advisor.** A card on the analysis page suggests roles to consider, with reasons that
>   cite the analysis. It is the only language model in the product, it never sees the resume text, and
>   it changes no score. See `docs/ml-report.md` section 8.
> - **Old analyses.** An analysis made by an older version of the analyzer shows a notice with a
>   "Re-run analysis" button, and its skill edits are locked until it is re-run.

- **API**: the server program the web app talks to. Here it is the Spring Boot app in `apps/api`.
- **Analyzer**: the Python program that reads a resume. It is the FastAPI app in `apps/ai-service`.
- **Container**: a packaged program that runs in isolation. Docker runs them.
- **Flag**: an on/off switch set with an environment variable.

---

## 1. How to run it on your Windows laptop

### 1.1 What must be installed

| Tool | Version | Check it (PowerShell) |
| --- | --- | --- |
| Git | any recent | `git --version` |
| Docker Desktop | recent, with WSL2 | `docker --version` and `docker compose version` |
| Node.js | 22 or newer (`.nvmrc` says 22.13.1) | `node --version` |
| pnpm | 12 (`packageManager` says pnpm@12.18.0) | `pnpm --version` |
| JDK (Java) | 21 (Temurin), with `JAVA_HOME` set | `java -version` and `echo $env:JAVA_HOME` |
| uv (Python tool) | 0.10 or newer | `uv --version` |
| Python | 3.12 (uv installs it from `.python-version`) | `uv python list` |

You only need Node, pnpm, JDK and uv if you run tests or the web app outside Docker. To only use the
app, Docker plus Node and pnpm is enough, because the web app runs with `pnpm dev`.

### 1.2 From a fresh clone to a working app

```powershell
# 1. Get the code
git clone https://github.com/KiranTeja77/AI_Powered_Placement.git
cd AI_Powered_Placement

# 2. Create your settings file from the template
Copy-Item .env.example .env

# 3. Make a secret for signing tokens (at least 32 bytes) and print it
-join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
```

Now open `.env` in an editor and fill in every empty value:

- `POSTGRES_PASSWORD`: any password. `POSTGRES_DB` and `POSTGRES_USER` can be `placewise`.
- `JWT_SECRET`: paste the long text printed by step 3.
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`: the first admin account. The password needs 8 or more characters, a letter and a number.
- Leave the other lines as the template gives them.

```powershell
# 4. Start Docker Desktop and wait until it says "running". Then build and start the backend.
docker compose up -d --build

# 5. Install the web app's packages and a test browser (first time only)
cd apps/web
pnpm install
pnpm exec playwright install chromium

# 6. Start the web app
pnpm dev
```

What each command does:

| Command | What it does |
| --- | --- |
| `git clone` | Copies the project to your laptop. |
| `Copy-Item .env.example .env` | Makes your private settings file. It is not committed to git. |
| The `-join` line | Prints a random 64-character secret. |
| `docker compose up -d --build` | Builds and starts four containers in the background: Postgres (database), Mailpit (fake email inbox), the analyzer and the API. |
| `pnpm install` | Downloads the web app's libraries. |
| `playwright install chromium` | Downloads the browser used by the end-to-end tests. |
| `pnpm dev` | Starts the web app on port 5173. Keep this window open. |

The first `docker compose up --build` is slow. On this laptop the API and analyzer images took about
9 minutes. Later runs reuse the cache. The analyzer needs about 40 seconds to be ready after start
(more if the machine is busy). Check with `docker compose ps`: the API says `healthy` when ready.

### 1.3 URLs to open

| URL | What it is |
| --- | --- |
| http://localhost:5173 | The app. Start here. |
| http://localhost:8025 | Mailpit. Every email the app sends (password reset, staff invite) lands here. Nothing leaves your laptop. |
| http://localhost:8080/swagger-ui.html | Swagger. A page listing the API's endpoints, which you can try. |
| http://localhost:8080/api/v1/health | A quick "is the API alive" check. |

The analyzer (port 8000) is not reachable from your browser on purpose. Only the API can call it.

### 1.4 Signing in with each demo account

The API creates these accounts at startup when `APP_SEED_DEMO_ACCOUNTS=true`. That is the default in
`docker-compose.yml`. All use the password `Test@123`. Use them for local demos only.

| Email | Role | Lands on |
| --- | --- | --- |
| student@place.com | Student (roll no DEMO0001, CSE, 2027) | /s |
| student2@place.com | Student (DEMO0002, ECE, 2027) | /s |
| faculty@place.com | Faculty | /f |
| tp@place.com | T&P head | /tp |
| recruiter@place.com | Recruiter | /r |
| admin@place.com | Admin | /admin |

The admin from your `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`) also works. On the login page type the
email and password and press Sign in. Each role goes to its own home page. Opening another role's
page shows a "403" page.

### 1.5 Stopping and restarting

```powershell
# Stop the web app: press Ctrl+C in its window.

docker compose down        # stop the containers, keep your data
docker compose down -v     # stop AND delete the database (a clean slate)
```

The next day:

```powershell
# Start Docker Desktop first, then:
cd AI_Powered_Placement
docker compose up -d       # no --build needed unless the code changed
cd apps/web
pnpm dev
```

After `git pull` or switching branches, use `docker compose up -d --build` again.

### 1.6 Running the tests

| Suite | Command (from the folder shown) | Roughly how long |
| --- | --- | --- |
| Web: lint, types, unit tests, build | `cd apps/web` then `pnpm lint; pnpm typecheck; pnpm test; pnpm build` | 1 to 2 minutes (287 unit tests in 29 files take well under a minute) |
| API (needs Docker) | `cd apps/api` then `.\mvnw verify` | A few minutes. It starts a real Postgres in a container for each run. |
| Analyzer | `cd apps/ai-service` then `uv run ruff check .; uv run mypy app; uv run pytest` | About 1 minute (334 tests) |
| End to end (browser tests) | `cd apps/web` then `pnpm e2e` | About 9 to 10 minutes for the full run on this laptop. The first run is longer because it builds a test database. |

End-to-end tests use their own API (port 8081), their own web server (port 5174) and their own
database (`placewise_test`). They never touch your dev data. To start only that API: `docker compose --profile e2e up -d api-e2e`.
(The Playwright config starts what it needs; if it does not, run that command first.)

### 1.7 Top 8 problems and fixes

| # | What you see | Cause | Fix |
| --- | --- | --- | --- |
| 1 | `docker compose` says it cannot connect to the Docker engine | Docker Desktop is not running | Start Docker Desktop, wait for "running", retry. |
| 2 | "port is already allocated" or Vite picks another port | Something else uses 5173, 8080, 5432, 8025 | Stop that program, or change the port. For Vite, close the old `pnpm dev` first. |
| 3 | API container restarts, `docker compose logs api` shows a config error | An empty value in `.env`, or `JWT_SECRET` under 32 bytes | Fill every empty value, use the generated secret, run `docker compose up -d` again. |
| 4 | The first analysis takes a long time, or "analyzer unavailable" (HTTP 503) | The analyzer is still starting (about 40 s, or minutes on a busy laptop) | Wait for `docker compose ps` to show it running, then try again. The API waits 20 s for it (`AI_SERVICE_TIMEOUT`). |
| 5 | A resume report shows a notice "This analysis was made with an older version of the analyzer" and the edit buttons are greyed out | The analyzer was updated after that analysis was saved (engine version is now 1.3.0) | Press "Re-run analysis". It creates a new analysis. The old one stays in history. |
| 6 | Blank page on a resume report | The API container is older than the web code, so the saved analysis lacks newer fields | Rebuild: `docker compose up -d --build api ai-service`, then analyze again. |
| 7 | Sign-in fails in the browser with a network or CORS error | The web app is on a port the API does not allow (only 5173 is allowed for the dev API) | Open the app on http://localhost:5173. Make sure no stray Vite server is on 5174. |
| 8 | "Too many failed sign-in attempts" (HTTP 429) | 5 wrong passwords in 15 minutes for that account and your address | Wait 15 minutes, or `docker compose down -v` for a clean database. |

Also useful: the README still says 453 skills in places. The real number is 457.

---

## 2. The big picture in 10 lines

1. PlaceWise is a placement-preparation website for colleges. Five kinds of user sign in: **student, faculty, T&P head, admin, recruiter**. (T&P means Training and Placement, the college office that runs campus hiring.)
2. Each role has its own menu and home page. Pages for the wrong role show a 403.
3. **Real today (saved in the database):** sign-up and sign-in, password reset, staff invites, the admin's user list and statistics, career interests, the catalogue of 14 job roles and 457 skills, and the **resume analyzer**.
4. The resume analyzer reads pasted resume text, finds skills, scores readiness for chosen job roles, checks quality, suggests fixes, compares with a job description, and shows extra "AI insights".
5. **Screens only (no backend yet):** assessments, training, coding practice, drives, shortlists, faculty mentoring, question bank, proctoring, notifications, audit log, settings forms.
6. Those screens show a designed empty state, not fake numbers. Their forms are complete, but pressing Save shows "Saving isn't available yet".
7. Resume input is pasted text, or an uploaded file when an admin has switched on the upload feature (see the note at the top).
8. The analyzer is mainly rules (a skills dictionary and pattern matching). Three smaller machine-learning parts add extra information, and none of them changes a score.
9. The only language model is Gemini, in the career advisor card. It writes suggestions from the analysis and never scores anything.
10. Demo mode with sample data does not exist in the code. Every non-real screen starts empty on purpose.

---

## 3. Every screen, grouped by role

Notation: **Real** means it loads or saves real data through an API endpoint. **UI only** means the screen
is built but its data comes from a placeholder that returns nothing and makes no network call.
For UI-only forms, the message is a toast reading "Saving isn't available yet", or for some actions
"<Action> isn't available yet".

### 3.1 Public pages (not signed in)

| Route | Purpose | What you see | Buttons and forms | Real or UI only |
| --- | --- | --- | --- | --- |
| `/login` | Sign in | Left panel with the brand, right panel with a form (email, password) | **Sign in** calls `POST /api/v1/auth/login`. "Forgot password" link. "Register" link. A signed-in user is sent to their home. | Real |
| `/register` | Students create an account | Form: name, college email, roll number, department (list from the database), graduation year, password | **Create account** calls `POST /api/v1/auth/register`, then signs the student in. Department list comes from `GET /api/v1/departments`. Password needs 8+ characters with a letter and a number. | Real |
| `/forgot-password` | Ask for a reset link | One email field | **Send reset link** calls `POST /api/v1/auth/forgot-password`. It always shows the same success message so nobody can learn which emails exist. The email appears in Mailpit. | Real |
| `/reset-password` | Choose a new password from the emailed link | New password form | **Reset password** calls `POST /api/v1/auth/reset-password` with the token from the link. | Real |
| `/set-password` | A staff member sets their first password from the invite link | Same form as reset, with different wording | Calls the same reset endpoint. The invite link lasts 24 hours. | Real |
| `/403`, `/404`, `/500` | Error pages | A short message and a button back to the user's home | Navigation only | Real (static) |
| `/` | Redirect | Sends you to your role's home, or to `/login` | None | Real |
| `/dev/components` | A gallery of shared components | Only available in development builds | None | Developer tool |

### 3.2 Shared pages (any signed-in role)

| Route | Purpose | What you see | Buttons | Real or UI only |
| --- | --- | --- | --- | --- |
| `/settings/account` | See your account and change your password | Account details (name, email, role); change-password form | **Change password** calls `POST /api/v1/me/password`. The account details come from `GET /api/v1/me`. | Real |
| `/notifications` | A list of notifications | Tabs (All, Unread, ...) and an empty state | "Mark all read" and similar show "isn't available yet" | UI only. Future: list real notifications and mark them read. |

Also on every page: a left navy **sidebar** (menu for the role; it collapses to icons), a white **top bar**
(global search that only jumps to screens, the notification bell, a light/dark theme switch,
and the account menu with sign out). The default theme is light for everyone. Dark applies only if you choose it.

### 3.3 Student pages (home `/s`)

| Route | Purpose | What you see | Buttons and forms | Real or UI only | Future |
| --- | --- | --- | --- | --- | --- |
| `/s` | Overview | Welcome header; stat cards (Profile completeness is real: "N of 5"; Latest score and Tasks done show a dash); panels "This week's tasks", "Latest scores", "Upcoming drives" (empty) | Links to other pages | Partly real: the profile completeness is computed from your account, interests and analyses | Show real tasks, scores and drives |
| `/s/onboarding` | First-time setup | 4 steps: Basics, Education, Interests, Resume | Basics and Education **Save** show "isn't available yet". The Interests step is real: choose roles, which calls `PUT /api/v1/me/career-interests`. "Finish without analyzing" skips the resume step. | Partly real | Save basics and education |
| `/s/profile` | Your profile | Personal details form, Academic record (empty, "imported by your college"), profile checklist | **Save profile** shows "isn't available yet". The checklist is real (Account details, Department and graduation year, Career interests, Resume analysis; Academic record stays open until a college import exists). | Partly real | Save details; show imported marks |
| `/s/roadmap` | A personal study plan | Empty state with a faint preview of a timeline | None working | UI only | A plan built from your skill gaps |
| `/s/training/technical`, `/s/training/non-technical` | Learning tracks | Empty lists of topics | None working | UI only | Lessons and tracks, linked from missing skills |
| `/s/training/:topic/:lesson` | One lesson | Lesson layout, empty | None working | UI only | Lesson content and progress |
| `/s/practice/coding/:id` | Coding problem | Problem panel and a code editor (Monaco, loaded only here) with Run and Submit buttons | Run and Submit show "isn't available yet" | UI only | Run code against tests and score it |
| `/s/assessments` | List of tests | Empty list, filters | None working | UI only | Real assessments |
| `/s/assessments/:id/start` | Before a test | Rules, a monitoring notice, camera and microphone check layout, full-screen prompt, Start | Start goes to the test screen. No camera or recording is actually used. | UI only | Real proctored start |
| `/s/assessments/:id/take` | The test screen | "No questions yet" and the player layout (Clear answer, Next, Review and submit) | Buttons exist but there are no questions | UI only | Timed test with saved answers |
| `/s/results/:attemptId` | Test result | Empty result layout | None working | UI only | Score, breakdown, weak areas |
| `/s/progress` | Progress charts | Empty state with chart preview | None | UI only | Real trend charts |
| `/s/interviews` | Mock interviews | Empty state | None working | UI only | Interview practice |
| `/s/drives` and `/s/drives/:id` | Campus drives | Empty list; a drive page layout | **Apply** shows "isn't available yet" | UI only | Real drives, eligibility, applying |
| `/s/feedback` | Faculty feedback | Empty state | None | UI only | Notes from faculty |
| `/s/resume` | **Resume analyzer** | A large text editor (live character and word count, detected-section chips), "Paste sample resume", "Clear", a target-role picker (saved interests are pre-selected), **Analyze resume**, then a list of past analyses as cards | **Analyze resume** calls `POST /api/v1/resumes/analyze` and shows progress steps while waiting. A history card has **Open** and **Delete** (`DELETE /api/v1/resumes/analyses/{id}`). History comes from `GET /api/v1/resumes/analyses`. | Real | |
| `/s/resume/:id` | **Resume report** | Score rings per role, a resume quality score with four small bars, the resume text with highlighted skills next to tabs: **Skills, Gaps, Quality, Suggestions, AI insights, Job match**. A "How this works" note. A "Download report" print layout. If the analysis is old: a notice with **Re-run analysis**. | See below | Real | |
| `/s/career` | Career roles | A list of the 14 roles with a filter | **Mark interest / Remove interest** call `PUT /api/v1/me/career-interests`. Roles come from `GET /api/v1/roles`. | Real | |

What the resume report tabs do:

- **Skills**: every skill found, with the sentence it came from and a strength label ("applied" = used in a project or job, "listed" = only named in a skills list). **Confirm**, **Remove** and **Add a skill** change the analysis, and **Save changes** calls `PATCH /api/v1/resumes/analyses/{id}/skills`. "Reset" and "Discard" undo edits. These are locked with a tooltip ("Re-run the analysis to edit skills") on an outdated analysis.
- **Gaps**: for each target role, matched, partial and missing skills in three groups (core, important, bonus). Missing skills link to a training track (the training pages are still empty).
- **Quality**: the four sub-scores (Structure, Impact, Skills evidence, Contact and links) and each check with its severity. Clicking a check scrolls to and highlights the text it refers to.
- **Suggestions**: written advice, each with a reason.
- **AI insights**: the predicted career category with its top words, and the meaning-level role fit next to the readiness score. Shown only when those parts are switched on.
- **Job match**: paste a job description (200 to 8,000 characters) and press the match button, which calls `POST /api/v1/resumes/analyses/{id}/jd-matches`. Earlier matches are listed under the box and can be reopened (`GET .../jd-matches/{matchId}`) or deleted (`DELETE ...`).

### 3.4 Faculty pages (home `/f`)

All of these are UI only today. The faculty role can sign in and sees designed empty screens.

| Route | Purpose | What you see | Buttons | Future |
| --- | --- | --- | --- | --- |
| `/f` | Overview | Stat cards (Assigned students, Average latest score, Awaiting review) showing dashes; empty panels | Links | Real mentee statistics |
| `/f/students` | Assigned students | A table with filters and an empty state | Row actions | List mentees from `faculty_assignment` |
| `/f/students/:id` | One student's 360 view | Tabs with empty content | **Assign practice** shows "isn't available yet" | Show scores and notes |
| `/f/mentoring` | Notes and sessions | Empty state | **Add note** shows "isn't available yet" | Mentoring notes |
| `/f/questions`, `/f/questions/new`, `/f/questions/:id` | Question bank and question form | Empty table; a complete validated form | **Save question** shows "Saving isn't available yet" | Real question bank |
| `/f/assessments/new` | Build a test | Builder form, a Preview dialog | **Publish** shows "isn't available yet" | Create real tests |
| `/f/proctoring` | Review flagged test sessions | A queue and a review panel, labelled "for review, not proof" | **Save review** shows "isn't available yet" | Real flag review (no event logging exists yet) |

### 3.5 T&P pages (home `/tp`)

All UI only today.

| Route | Purpose | What you see | Buttons | Future |
| --- | --- | --- | --- | --- |
| `/tp` | Overview | Stat cards (Registered students, Average readiness, Open drives, Placed so far; dashes), empty Department readiness, Test participation, Upcoming drives | Links | Real placement figures |
| `/tp/analytics` | Analytics | Heatmap and trend layouts with filters, empty | Filters | Real charts |
| `/tp/drives` | Drive list | Empty table | New drive button | Real drives |
| `/tp/drives/new` | Create a drive | A complete validated form | **Save drive** shows "Saving isn't available yet" | Create drives |
| `/tp/drives/:id/eligibility` | Who is eligible | Rules form and empty result | None working | Eligibility engine |
| `/tp/drives/:id/shortlist` | Shortlist | Empty list | **Approve shortlist** (confirm dialog) shows "isn't available yet" | Shortlisting for recruiters |
| `/tp/academic-import` | Import marks | Choose a CSV file. The file is read **in your browser only** (nothing is uploaded), columns are mapped, a report is shown. | **Import** shows "isn't available yet" | Store academic records |
| `/tp/placements` | Placed students | Empty table | None | Real placements |

### 3.6 Admin pages (home `/admin`)

| Route | Purpose | What you see | Buttons | Real or UI only |
| --- | --- | --- | --- | --- |
| `/admin` | Overview | Stat cards (Users, Active, Inactive, Invites pending) from `GET /api/v1/admin/overview`. Charts: New accounts (12 weeks, by role), Users by role (donut), Students by department, Sign-in activity (30 days). Lists: Recently added, Recent sign-ins. | Chart tooltips; links | Real (`/admin/stats/signups`, `/departments`, `/sign-ins`, `/recent-sign-ins`) |
| `/admin/users` | Manage accounts | Tabs by role with counts, search, filters, a table. Each row has a "more" menu. | **Create account** (dialog) calls `POST /api/v1/admin/users` and sends an invite email. Row menu: **Deactivate / Activate** calls `PATCH /api/v1/admin/users/{id}/status`; **Resend invite** calls `POST /api/v1/admin/users/{id}/resend-invite`. List from `GET /api/v1/admin/users`. | Real |
| `/admin/departments` | Departments | A list loaded from `GET /api/v1/departments` | **Edit** shows "isn't available yet" | Partly real (read only) |
| `/admin/roles` | Roles and permissions | A read-only matrix from `GET /api/v1/admin/permissions` | None | Real (read only) |
| `/admin/audit` | Audit log | Empty table | Filters | UI only. Future: a log of who did what. |
| `/admin/settings` | Settings | Forms; the password policy is read-only text | **Save settings** shows "isn't available yet" | UI only |

### 3.7 Recruiter pages (home `/r`)

UI only today.

| Route | Purpose | What you see | Buttons | Future |
| --- | --- | --- | --- | --- |
| `/r` | Overview | Stat cards (Assigned drives, Approved candidates, Offers made; dashes), empty list | Links | Drives assigned to the recruiter |
| `/r/drives/:id` | One drive's candidates | A candidates table | **Update stage** and **View resume** show "isn't available yet" (for example "Viewing a resume isn't available yet") | Only candidates approved by T&P |

---

## 4. What happens behind the scenes

Names: **browser** = the React web app; **API** = Spring Boot on port 8080 (in development the Vite server on 5173 forwards `/api` calls to it); **analyzer** = Python on port 8000,
reachable only from the API; **database** = Postgres.

### 4.1 Sign in, stay signed in, sign out

1. **Sign in.** The browser sends email and password to `POST /api/v1/auth/login`. The API checks the failed-attempt counter first. After 5 failed attempts in 15 minutes for the same account and network address, it answers 429 "Too many failed sign-in attempts". Otherwise it compares the password with the stored BCrypt hash (BCrypt is a slow, one-way scrambling method; strength 12). A wrong password is recorded in `login_attempt`. A deactivated account cannot sign in.
2. On success the API sends back two things: a short-lived **access token** (a signed JWT, a small signed text proving who you are) valid **15 minutes**, and a **refresh token** (a random string) valid **7 days**. The refresh token is set as an `httpOnly`, `SameSite=Strict` cookie, which means the page's JavaScript cannot read it. Only a hash of it is stored in the `refresh_token` table. A row is written to `sign_in_event` (used for the admin Sign-in activity chart). Failed sign-ins are not written there.
3. The browser keeps the access token **in memory only** (not localStorage). Every API call sends it in an `Authorization` header.
4. **Staying signed in.** When the page loads, or a call gets a 401 (token expired), the browser calls `POST /api/v1/auth/refresh`. The cookie is sent automatically. The API checks the hash, marks that refresh token as used, and issues a new access token and a **new** refresh token (rotation). The call is retried once.
5. **Theft protection.** If an already-used refresh token is shown again, the whole session family is revoked, because it probably means the token was copied. One exception: a token used less than **10 seconds** ago is allowed once more, because two browser tabs or a reload can legitimately do that at the same moment (`app.auth.refresh-grace`, default `10s`; `0s` turns it off). A token revoked by logout, or belonging to a deactivated user, never gets that grace.
6. **Sign out.** `POST /api/v1/auth/logout` revokes the refresh token and clears the cookie.
7. **Roles.** Each API route is limited to certain roles by Spring Security (for example `/api/v1/admin/**` is admin only). The web app also hides routes by role and sends a wrong-role user to `/403`. The API is the real guard.

### 4.2 Forgot password

1. `POST /api/v1/auth/forgot-password` with an email. The API always answers 202 (accepted), whether or not the account exists.
2. If the account exists, it creates a random reset token, stores only its hash (table `password_reset_token`), and emails a link. In development the email is in Mailpit at http://localhost:8025.
3. The link (`/reset-password?token=...`) is valid **30 minutes** and works **once**.
4. `POST /api/v1/auth/reset-password` checks the token, saves the new password (BCrypt), uses up the token and revokes all the user's refresh tokens (the code calls `revokeAllForUser`).

### 4.3 Staff invite

1. An admin creates an account in **Admin > Users > Create account** (`POST /api/v1/admin/users`) for faculty, T&P, recruiter or admin. There is no password yet; the account is marked pending.
2. The API emails an invite link (table `password_reset_token`, valid **24 hours**).
3. The person opens `/set-password`, chooses a password and the account becomes active.
4. If the link expired the admin uses **Resend invite** (`POST /api/v1/admin/users/{id}/resend-invite`), which makes a new link.
5. **Deactivate** (`PATCH /api/v1/admin/users/{id}/status`) blocks sign-in and revokes sessions. **Activate** reverses it. Demo staff accounts are created already active with their password set, so they send no email.

### 4.4 Analyzing a resume, hop by hop

1. **Browser.** You paste text (200 to 20,000 characters) and pick target roles. While you type, a small client-side check shows which section headings it sees (Education, Skills, Projects...). Pressing **Analyze resume** sends `POST /api/v1/resumes/analyze` with the text and role slugs. The progress steps on screen follow the request's real state.
2. **API.** Checks you are a student, checks the text length and roles, then calls the analyzer's `POST /analyze` over the internal network. It waits up to `AI_SERVICE_TIMEOUT` (code default 10 seconds; Docker Compose sets 20 seconds). If the analyzer is down or slow, you get a 503 "temporarily unavailable" message and nothing is saved.
3. **Analyzer pipeline** (all described more fully in section 5):
   1. **Normalize**: tidy line endings, spaces, odd characters.
   2. **Segment**: split into sections (summary, education, skills, projects, experience...) by recognising headings.
   3. **Fields**: pull out email, phone, links, education lines, CGPA and project titles with patterns.
   4. **Skills**: find every dictionary skill in the text; mark close-but-not-exact spellings as "possible".
   5. **Evidence**: label each skill "applied" (found in a project or experience section) or "listed" (only in a skills list).
   6. **Roles**: compare with each chosen role's required skills and compute readiness.
   7. **Quality**: run checks and compute the four sub-scores and a total.
   8. **Suggestions**: write advice, each with a reason.
   9. Optional extras if switched on: the career category guess and the meaning-level role fit.
4. **API again.** It stores the result and your original text in `resume_analysis` (the result is JSON), along with the engine version, the target roles and your user id. It returns the saved analysis.
5. **Browser.** Opens `/s/resume/:id` and draws the report. The page also loads `GET /api/v1/resumes/analyses/{id}`, which includes an `outdated` flag.

What is saved: the resume text, the structured result and engine version, in your row. What is **not** saved or logged: the resume text is never written to logs, and the analyzer keeps nothing after answering.

### 4.5 Editing skills, re-running, deleting

- **Editing skills.** On the Skills tab you confirm possible skills, remove wrong ones or add one. Press **Save changes**: the browser sends `PATCH /api/v1/resumes/analyses/{id}/skills`. The API asks the analyzer to recompute (`POST /revise`) so scores and gaps update, then saves the result next to a record of your edits. Your original analyzer result stays recoverable ("Reset to analyzer result").
- **Outdated analysis.** The analyzer's `GET /health` returns its engine version (now 1.3.0). The API compares it with the version saved on the analysis. If they differ the response says `outdated: true` and the page shows the notice and disables Confirm, Remove, Add, Save, Discard and Reset (tooltip "Re-run the analysis to edit skills"). Without that lock the API would answer 409 `analysis_outdated`. If the API cannot reach the analyzer, nothing is marked outdated (it retries after 15 seconds).
- **Re-run analysis.** The browser reads the stored text and target roles and calls `POST /api/v1/resumes/analyze` again, creating a **new** analysis, then opens it. The old one stays in the history.
- **Delete.** `DELETE /api/v1/resumes/analyses/{id}` removes the analysis, and its job matches go with it (cascade delete). Only the owner can read or delete an analysis; others get 404.

### 4.6 Job description match

1. On the Job match tab you paste a job description (200 to 8,000 characters) and press the match button.
2. The browser calls `POST /api/v1/resumes/analyses/{id}/jd-matches`. The API checks that the analysis is yours, then calls the analyzer's `POST /jd-match` with the job text and the skills already found in the resume.
3. The analyzer finds required skills in the job text with the same dictionary, decides "must have" or "nice to have" from the wording and headings ("Requirements", "Nice to have"...), and compares them with the resume's skills. It also returns, for each skill, the job sentence it came from.
4. Score: a must-have is worth 2 points, a nice-to-have 1. A skill used in a project counts fully; one only listed counts half. Match % = points earned divided by points possible.
5. With the meaning-level flag on, it also returns the overall similarity of resume and job, and the closest resume sentence for each requirement.
6. The API stores the job text, the match percent and the result in `jd_match` (linked to the analysis) and returns it. The job text is never logged and only the analysis owner can read it.

### 4.7 Admin: create, deactivate, re-invite

See 4.3. In short: **Create account** = insert a user (pending) plus an invite email; **Deactivate** = flag the account inactive and revoke its refresh tokens; **Resend invite** = a fresh 24-hour link. All three need the admin role, and the list refreshes afterwards. The admin overview counts (Users, Active, Inactive, Invites pending) come from the same table.

---

## 5. The AI and the models, in plain words

There are five pieces. Only the first one decides scores. The others are extra information, and two of
them are switched off because they did not help.

### 5.1 Overview table

| Layer | Plain meaning | Type of AI | Flag (code default / Docker default) | Used in scoring? |
| --- | --- | --- | --- | --- |
| Rule engine | A dictionary of skills and pattern rules | Rules (no learning) | Always on | **Yes** (the only one) |
| Semantic similarity | Compares meaning of texts | Pre-trained deep learning (MiniLM) | `ML_SEMANTIC_SIMILARITY_ENABLED` on / on | No, display only |
| Career classifier | Guesses a career field from the text | Trained machine learning | `ML_CLASSIFIER_ENABLED` off / **on** | No, display only |
| NER model | Finds skill words in context | Trained machine learning (spaCy) | `ML_NER_ENABLED` off / off | No |
| Semantic skill suggestions | Suggests skills from meaning | Pre-trained deep learning | `ML_SEMANTIC_ENABLED` off / off | Only after the student confirms; off by default |

Rules for all layers: with all flags off the analyzer behaves as the rules alone. No layer invents a
skill: anything an ML layer finds that the rules did not would be shown as a suggestion with its
evidence sentence, and would count only after the student confirms it.

### 5.2 Rule engine

- **What it is:** a hand-written dictionary of 457 skills with 967 alternative spellings, plus patterns to read the layout of a resume. It does exact matching, not guessing. Every skill it reports carries the sentence and character positions it came from.
- **Where:** `apps/ai-service/app/pipeline/*.py` (one file per step), data in `apps/ai-service/data/skills_taxonomy.json` (about 131 KB) and `roles.json` (about 41 KB). Engine version 1.3.0, taxonomy version 1.1.0.
- **Loaded:** at startup, once. There are no model files.
- **Details:** section 5 of the earlier inventory lives in `docs/project-inventory.md`. The key rules:
  - Skill finding: spaCy `PhraseMatcher` (a fast phrase finder) on a blank English pipeline, case-insensitive, whole words.
  - Spelling variants: RapidFuzz `fuzz.ratio` at **90 or above**, only for words of **8 or more characters**, at most 3 words, same first letter and same word count. Such hits are labelled **possible**, are shown to the student and do **not** count in scores until confirmed.
  - Evidence: **applied** = 1.0 if the skill appears in a projects/experience section; **listed** = 0.5 if it is only in the skills section.
  - Role comparison: each role lists skills as core (weight 3), important (2) or bonus (1).
  - **Readiness = sum(weight x strength) / sum(weight) x 100**, always shown with its breakdown.
  - Version 1.2 change: `github` and `linkedin` are ignored in the header (contact line) or when part of a profile link, so a link is no longer counted as a skill.
- **What the student sees:** the whole report.
- **Limits:** it only knows the 457 listed skills; it cannot understand a rewritten sentence ("built REST endpoints" without saying the tool); a skill named in a project section counts as applied even if the sentence does not really show use; contact and CGPA patterns miss unusual formats.

### 5.3 Semantic similarity model (pre-trained deep learning)

- **What it is:** a small neural network, `sentence-transformers/all-MiniLM-L6-v2`, that turns a sentence into 384 numbers so that sentences with similar meaning get similar numbers. It was trained by others on a huge text collection. We did not train it. A neural network is a layered mathematical model; "deep learning" means many layers.
- **Where:** `apps/ai-service/models/hf/all-MiniLM-L6-v2` (about 88 MB, not committed to git; it is downloaded at image build time at a pinned revision, `1110a243`, and baked into the Docker image). Code: `app/pipeline/semantic.py`. License Apache-2.0.
- **Loaded:** once at startup, only if a semantic flag is on. The ai-service image grew from 659 MB to about 2.2 GB because of PyTorch and this model (CPU version).
- **Flags:** `ML_SEMANTIC_SIMILARITY_ENABLED` (on by default in code and in Docker) covers the three meaning-level scores below.
- **What the student sees:**
  - **Role fit** on the AI insights tab: how close the resume text is in meaning to each role's description, beside (never replacing) the rule readiness.
  - **Job match similarity**: overall resume-to-job similarity (for example 0.62).
  - **Best matching sentence**: for each job requirement, the closest resume sentence.
- **Scoring:** none. These are shown only.
- **Limits:** a general model treats neighbouring tools as similar (see 5.6); similarity numbers are not percentages of readiness; it adds latency (about 95 ms per resume on the host with the skill-suggestion flag on).

### 5.4 Career classifier (trained machine learning)

- **What it is:** a program that learned, from thousands of labelled resumes, which words go with which career field, and uses that to guess the field of a new resume. Example: words like `react`, `nodejs`, `rest` point to "React Developer".
- **Type:** trained machine learning. The method is TF-IDF (a count of how important each word is) feeding a linear SVM (a classic model that draws separating lines between classes), with probabilities calibrated by the Platt (sigmoid) method.
- **Where:** `apps/ai-service/models/classifier/classifier.joblib` (about 17 MB) and `MODEL_CARD.md` next to it. Code: `app/pipeline/category.py`. Training scripts: `apps/ai-service/ml/classifier/` (`prepare.py`, `train.py`, `final.py`, `privacy.py`, `audit_vocabulary.py`, `synthetic_check.py`, `colab_distilbert.py`).
- **Loaded:** once at startup if `ML_CLASSIFIER_ENABLED=true`. Code default off; **Docker Compose turns it on**. Prediction takes about 7 ms (20 ms through the container).
- **Data it learned from:** ResumeAtlas (Hugging Face `ahmedheakl/resume-atlas`), a public set of 13,389 resumes in 43 job-title categories (MIT license). Raw data and personal information are **not** stored in the repository or the image (`ml/classifier/data/` is git-ignored).
- **How it was trained:**
  1. Clean the text, remove duplicates.
  2. Strip personal strings: e-mails, links, phone numbers, any word with 5+ digits, addresses, and person names (names removed with a spaCy name finder plus public first-name and surname lists, used only while preparing the data).
  3. Split 70/15/15 into train, validation and test with a fixed random seed.
  4. Train three models and compare on validation by macro F1: linear SVM **0.817**, logistic regression 0.803, MiniLM embeddings + logistic regression 0.702.
  5. Pick the SVM, calibrate it, and score the test set.
- **Final numbers (test split of 1,760 resumes):** accuracy **0.832**, macro F1 **0.834**, top-3 accuracy **0.944**. (Macro F1 averages the score over all 43 classes equally.) The weakest class is Management (F1 about 0.42), the strongest DevOps (about 0.99).
- **What the student sees:** on the AI insights tab, the top 3 categories with confidence bars and the top words behind the best guess, with a note that the labels are US job titles and do not map one-to-one to our 14 roles.
- **Scoring:** none. Read-only signal.
- **Limits:** trained on public, mostly US resumes (not Indian engineering resumes); the categories do not match our roles; probabilities are under-confident (calibration error about 0.10); the test split was scored three times in total (once after each of two privacy clean-ups, disclosed in the report). About 658 vocabulary words that are also common names remain; a rare name missing from every list could remain.

### 5.5 NER model (trained, switched off)

- **What it is:** a spaCy "named entity recognition" model that learned to underline skill words in a sentence. We trained it on text the rule engine had already labelled (called weak supervision: the labels are good but not perfect).
- **Type:** trained machine learning (spaCy tok2vec + ner, CPU).
- **Where:** `apps/ai-service/models/ner/model-best` (about 6 MB) plus `MODEL_CARD.md`; code `app/pipeline/ner.py`; training in `apps/ai-service/ml/ner/` (`weak_labels.py`, `train.py`, `tune.py`, `candidates.py`, `hand_check.py`, `config.cfg`). Its text strings and local paths were stripped from the saved model; a test fails if they come back.
- **Flag:** `ML_NER_ENABLED`, off in code and in Docker.
- **How it was trained:** ResumeAtlas text got the same privacy cleaning, then the rules labelled skills, then the model trained with a fixed seed and a train/dev split. A hand check of 100 sample spans found 88 correct labels.
- **Result:** on the held-out set it did **not** beat the rules (rules F1 0.917 at the time, rules + NER 0.919 with one extra skill; NER alone P 0.977, R 0.723, F1 0.831). So it ships off as a documented negative result.
- **Useful by-product:** `ml/ner/candidates.json` lists 475 phrases the NER saw that the dictionary lacks. The top 60 were reviewed, which produced the taxonomy v1.1 additions (4 new skills, 25 aliases, SAP modules). The file is for staff review and never scores anything.
- **What the student sees:** nothing.
- **Limits:** it learns the rule engine's own blind spots; it does worse on paraphrases (recall 0.367).

### 5.6 Semantic skill suggestions (switched off)

- **What it is:** the same MiniLM model used to look for skills in sentences by meaning, comparing every sentence with every skill description (all 457 skills have a one-line description) and suggesting a skill the rules missed.
- **Flag:** `ML_SEMANTIC_ENABLED`, off in code and in Docker.
- **Result:** on the held-out set it lowered F1 (rules 0.917; rules + semantic 0.906 at the chosen threshold), with 12 false positives, because a general model rates neighbouring tools as similar (for example AutoCAD and a different CAD tool). Two stronger small models (`bge-small-en-v1.5`, `e5-small-v2`) did not do better either. Reported as a negative result in `docs/ml-report.md`.
- **What the student sees:** nothing by default. When on, suggestions would appear marked "Semantic match" with the evidence sentence and a confidence, and count only after Confirm.

### 5.7 How the layers fit together: one example

Resume: the fixture `apps/ai-service/tests/fixtures/resumes/01_cse_fullstack.txt` ("Rahul Verma", a
final-year computer science student with React, Node.js and MongoDB projects). It is also the text the
app inserts with "Paste sample resume". Real output from the dev stack:

| Layer | Output |
| --- | --- |
| Rule engine, sections | Summary, Education, Technical skills, Projects, Internship found |
| Rule engine, skills | 28 skills, for example React, Node.js, MongoDB, Docker (applied in the Campus Marketplace project), SQL (listed in the skills section only) |
| Rule engine, readiness | Software Developer 51, Backend Developer 47, Frontend Developer 38, DevOps Engineer 19 |
| Rule engine, quality | 82 out of 100 (Structure 100, Impact 83, Skills evidence 54, Contact and links 100) |
| Semantic similarity, role fit | 0.45, 0.60, 0.61, 0.40 for those four roles (shown beside the readiness, not used in it) |
| Classifier | React Developer 43%, Web Designing 10%, Python Developer 10%; top words: react, nodejs, rest, app, mysql, ui |
| NER | off, nothing shown |
| Semantic skill suggestions | off, nothing shown |

With a job description asking for Java, Spring Boot, SQL and Docker (must have) and Kubernetes and AWS
(nice to have): match 69%, semantic similarity 0.62; matched 5, partial 1 (SQL, listed only), missing
Spring Boot and Kubernetes. The numbers come from one real run and are not a promise for other resumes.

---

## 6. The data

### 6.1 Data files and datasets

| What | Where | Size and counts | How it was made | Committed? |
| --- | --- | --- | --- | --- |
| Skills taxonomy | `apps/ai-service/data/skills_taxonomy.json` | about 131 KB; **457 skills**, **967 aliases**, 17 categories; each has id, name, category, description, aliases | Written by hand by the team, extended in v1.1 using NER candidates | Yes |
| Role catalogue | `apps/ai-service/data/roles.json` | about 41 KB; **14 roles**, each with branches and 22 to 36 skills in core, important and bonus groups | Written by hand | Yes |
| Evaluation set | `apps/ai-service/ml/eval/` | **40** synthetic resumes (CSE/IT 10, ECE 6, EEE 6, Mechanical 6, Civil 6, Non-technical 6) and `labels.json` with **347** hand-labelled skills | Written and labelled by hand before any engine ran on it; never used for tuning | Yes |
| Dev set | `apps/ai-service/ml/dev/` | **15** synthetic resumes with hand labels | Same method; used only for tuning thresholds | Yes |
| Test fixtures | `apps/ai-service/tests/fixtures/` | **15** resumes (298 labelled skills) | Used by the analyzer's unit tests; the rules were tuned on them | Yes |
| Semantic dev resumes | `apps/ai-service/ml/semantic/` | small synthetic set and `labels.json` | Used for semantic experiments | Yes |
| ResumeAtlas | Hugging Face `ahmedheakl/resume-atlas` | **13,389** resumes, 43 categories (MIT) | Public dataset, downloaded only while training | **No** (`ml/classifier/data/` and `ml/ner/data/` are git-ignored) |
| MiniLM model | `apps/ai-service/models/hf/all-MiniLM-L6-v2` | about 88 MB | Downloaded at image build, pinned | No (git-ignored, baked into the image) |
| Classifier | `apps/ai-service/models/classifier/classifier.joblib` | about 17 MB | Trained in this repo | Yes |
| NER model | `apps/ai-service/models/ner/model-best` | about 6 MB | Trained in this repo | Yes |
| NER candidates | `apps/ai-service/ml/ner/candidates.json` | 475 distinct phrases | Output of the NER run | Yes |
| Database seed | `apps/api` repeatable migration `R__SeedCatalogue` | skills and roles copied from the two JSON files | Runs again whenever the file changes (a Flyway "repeatable" migration reruns on change) | Yes |

There is no CSV import, no scraping and no third-party API used at run time. A CSV is read in the browser
in the T&P import screen, but nothing is uploaded.

Departments are seeded by migration V2.

### 6.2 What the database stores for each action

| Action | Stored |
| --- | --- |
| Register or admin creates account | `app_user` (name, email, role, password hash, status), `student` (roll no, department, graduation year) for students |
| Sign in | `refresh_token` (hash, family, expiry), `sign_in_event` (user, time); failures go to `login_attempt` (account, address, time) |
| Forgot password or invite | `password_reset_token` (hash, expiry, used flag) |
| Choose career interests | `career_interest` (student, role) |
| Analyze resume | `resume_analysis` (student, resume text, result JSON, target roles, engine version, edits, time) |
| Edit skills | The same row, with the edit record |
| Job match | `jd_match` (analysis, the job description text, match percent, result JSON, time) |
| Delete analysis | The analysis and its job matches are removed |

**Never stored or logged:** passwords (only BCrypt hashes), plain refresh or reset tokens (only hashes),
resume or job text in logs, prompts (no LLM is used). The classifier and NER training data is not in
the repository or image. The analyzer holds nothing between requests. A privacy test checks the logs.

No cleanup job for old tokens, login attempts, sign-in events or old analyses was found.

---

## 7. Code map

```
AI_Powered_Placement/
  CLAUDE.md                  Project rules and design system (read first)
  README.md                  Setup instructions (a few numbers are out of date)
  docker-compose.yml         postgres, mailpit, ai-service, api, api-e2e (e2e profile)
  .env.example               Names of all settings (no values)
  .github/workflows/ci.yml   CI: web, api, ai-service, e2e jobs
  scripts/create-demo-users  Makes demo accounts with random passwords (alternative to the seeder)
  docs/
    ml-report.md             The AI report for the review panel (numbers, charts, negative results)
    project-inventory.md     Factual inventory of the project
    resume-analyzer.md       Analyzer design
    demo-script.md           Older 25-minute demo walkthrough
    security.md              Security notes
    milestone-1-status.md    What is built and not
    images/, screenshots/    Charts and screenshots
  apps/
    web/                     React 19 + TypeScript + Vite web app
      src/App.tsx, main.tsx  Start-up and routes
      src/routes/            Route tables per role
      src/app/               Shell: sidebar menus (nav.ts), top bar, layout
      src/components/        Shared pieces (PageHeader, DataTable, StatCard, EmptyState, ChartCard...)
      src/components/ui/     Styled building blocks (buttons, dialogs...)
      src/features/<area>/   One folder per area: auth, account, admin, career, faculty,
                             notifications, recruiter, resume, student, tp, errors
      src/features/resume/   The analyzer screens; report/ holds the report tabs
      src/lib/api/           All server calls (client.ts, resume-api.ts, admin-api.ts, pending.ts)
      src/lib/api/pending.ts Placeholder hooks for screens with no backend yet
      src/lib/notify.ts      The "isn't available yet" toasts
      src/styles/tokens.css  Colours, fonts, sizes (the design tokens)
      e2e/                   Playwright browser tests and the design audit
    api/                     Spring Boot 4.1.2, Java 21
      src/main/java/com/placewise/api/
        auth/                Sign in, tokens, reset, rate limit, demo seeder
        user/, student/      Accounts and student records
        resume/              Analyze, history, skills edit, job match, analyzer client
        role/                Role and skill catalogue endpoints
        admin/               Admin users, stats, permissions
        common/              Security config, settings, error format
      src/main/resources/db/migration/  Flyway migrations V1 to V7 and R__SeedCatalogue
      src/test/              Unit and Testcontainers integration tests
    ai-service/              Python 3.12 FastAPI analyzer
      app/main.py            Endpoints: /health, /analyze, /compare, /revise, /jd-match
      app/config.py          Reads the feature flags
      app/schemas.py         Request and response shapes
      app/pipeline/          normalize, segment, fields, skills, evidence, compare, quality,
                             suggestions, revise, jd, semantic, category, ner
      data/                  skills_taxonomy.json, roles.json
      models/                classifier/, ner/, hf/ (embedding model), each with a model card
      ml/                    Training and evaluation scripts: eval/, dev/, classifier/, ner/, semantic/
      tests/                 334 tests and fixtures/ (15 resumes)
```

---

## 8. Evaluation numbers in one table

Skill-extraction rows use the held-out set `ml/eval` (40 synthetic resumes, 347 hand-labelled skills).
"Paraphrased recall" means the share of skills that were written in a roundabout way or misspelt that
were still found. Precision = how many reported skills were right. Recall = how many true skills were found.
F1 = a single number combining the two.

| Measurement | Precision | Recall | F1 | Paraphrased recall | Notes |
| --- | --- | --- | --- | --- | --- |
| Rules v1.0 (original) | 0.977 | 0.865 | 0.917 | 0.532 (plain skills 0.963) | Baseline, 7 false positives |
| Rules v1.1 (taxonomy update) | 0.977 | 0.865 | 0.917 | 0.532 | Unchanged on this set, by design |
| **Rules v1.2** (profile links not counted) | **0.980** | **0.865** | **0.919** | 0.532 | 6 false positives (was 7); dev set F1 unchanged at 0.880 |
| Rules + semantic suggestions | 0.941 | 0.873 | 0.906 | 0.557 | Worse than rules: negative result |
| NER alone | 0.977 | 0.723 | 0.831 | 0.367 | Misses much |
| Rules + NER | 0.977 | 0.867 | 0.919 | n/a | One extra skill: no real gain |
| Rules + semantic + NER | 0.941 | 0.876 | 0.907 | 0.557 | Worse than rules |
| Career classifier (test split, 1,760 resumes) | n/a | n/a | macro F1 **0.834** | n/a | accuracy **0.832**, top-3 accuracy **0.944** |
| Classifier validation macro F1 | n/a | n/a | SVM 0.817; logistic regression 0.803; MiniLM + logistic regression 0.702 | n/a | Used to choose the model |

The machine-learning rows were measured against rules v1.1 and were not re-run for v1.2.

Why the numbers may be optimistic:

- The evaluation set is **synthetic and written by one author** who also built the system, so the writing style is familiar to the rules. Real student resumes will be messier.
- Per-branch groups have only 6 to 10 resumes, so branch figures are only a hint.
- The old fixtures score 1.0 because the rules were tuned on them. Do not quote 1.0.
- The labels were written before running any engine, and the eval set was never used for tuning, which keeps the numbers fair but not real-world.
- The classifier was tested on ResumeAtlas, which is US data in job-title classes. It does not show how well it fits Indian engineering resumes or our 14 roles. Its test split was scored three times (disclosed).
- The NER labelling was checked on only 100 hand-labelled spans (88 correct).
- No test on real student resumes exists.

Cost figures (noisy, laptop under load): `/analyze` p50 about 7 to 12 ms for rules alone on the host,
about 98 ms in the container with all layers (p95 152 ms); image 659 MB (rules only) to about 2.2 GB
(with embeddings); service ready in about 40 s in the container.

---

## 9. A 10-minute demo script

Setup before the panel arrives: the stack is running (`docker compose up -d`), `pnpm dev` is running,
and the analyzer shows ready in `docker compose ps`. Open tabs for http://localhost:5173 and
http://localhost:8025. Analysis takes a while on a laptop (up to about a minute), so run one before the
demo and show it while the second runs.

| Time | Click | What to say |
| --- | --- | --- |
| 0:00 | Open the login page | "PlaceWise helps college students prepare for placements and helps the placement office run drives. Five roles share one app." |
| 0:30 | Sign in as **student@place.com** / `Test@123` | "Each role lands on its own home. Notice the pages are empty on purpose: there is no fake data. The parts without a backend show an empty state with a faint preview." |
| 1:00 | Click **Career** (menu), mark Backend Developer and Software Developer | "Real data: 14 roles from the database. Marking interests saves to the server and pre-selects roles later." |
| 1:45 | Click **Resume analyzer** | "Text only. The student pastes the resume. Chips above the editor show which sections the page can already see." |
| 2:15 | Press **Paste sample resume**, then **Analyze resume** | "Progress steps follow the real request. Behind this: the API calls our Python analyzer, which reads the text with rules and a dictionary of 457 skills." |
| 3:00 | When the report opens, point to the score rings and quality bars | "Readiness per role is a plain formula: weight times strength, divided by total weight. Applied skills (used in a project) count fully, listed ones count half. Quality has four parts: structure, impact, skills evidence, contact." |
| 4:00 | Click **Skills**, click one skill | "Every skill shows the exact sentence it came from and jumps to it in the resume. The system never invents a skill." |
| 4:40 | Click **Gaps** | "Missing core skills are listed per role, grouped by importance." |
| 5:10 | Click **Quality**, then **Suggestions** | "Checks have severities and point to text positions. Each suggestion has a reason." |
| 5:50 | Click **AI insights** | "This is the machine-learning layer. A trained classifier guesses the field and shows the words behind its guess. A pre-trained embedding model compares meaning and shows semantic role fit beside readiness. Neither changes a score. Skill suggestions from ML are off because they did not beat the rules: we report that honestly." |
| 6:40 | Click **Job match**, paste the job description below, press the match button | "It finds required skills in the job text, splits must-have from nice-to-have, and compares them with the resume. It shows the sentence each requirement came from and the closest resume sentence." |
| 7:40 | Sign out. Sign in as **admin@place.com** / `Test@123` | "The admin sees real statistics: accounts per week by role, users by role, students by department, sign-in activity." |
| 8:20 | Open **Users**, press **Create account**, pick Faculty, fill it in | "Staff accounts are created by an admin. The person gets an emailed link to set a password." |
| 8:50 | Open Mailpit (http://localhost:8025) and show the invite | "In development emails go to this local inbox. Links last 24 hours; password resets last 30 minutes." |
| 9:20 | Sign in as **faculty@place.com** (or open `/tp`) | "These role screens are built and responsive, but their backends are future work, so they show empty states and say saving is not available." |
| 9:50 | Close | "The honest summary: a precise rule engine, plus a trained classifier and a pre-trained embedding model for extra insight. We tested on a held-out set of 40 resumes: F1 0.919. We also report two negative results." |

**Sample resume:** press **Paste sample resume** on `/s/resume`. It is a made-up resume (Rahul Verma, React/Node.js/MongoDB, Java/MySQL, Docker, AWS), also stored in `apps/web/src/features/resume/sample.ts`. A resume of your own with real project sections works too.

**Sample job description** (about 300 characters; the match needs at least 200):

```
Backend Developer (Fresher)

Requirements
- Java and Spring Boot experience
- SQL and MySQL
- Docker for packaging services
- Git and REST API design

Nice to have
- Kubernetes
- AWS
- Unit testing with JUnit

You will build REST services and write unit tests with JUnit, working with the team on Git and Docker.
```

Expected: a match of about two thirds, with Spring Boot and Kubernetes missing, and SQL or MySQL partly matched, which makes a good talking point about "applied" versus "listed".

Tips: If the report shows the "older version of the analyzer" notice, press **Re-run analysis** (this is also a feature worth showing). If an analysis takes long, say the analyzer runs on a laptop CPU.

---

## 10. Known limitations and what comes next

### Limitations today

- Only the admin area and the resume analyzer have real backends. Faculty, T&P, recruiter, assessments, training, coding practice, drives, proctoring, notifications, audit log and settings are screens only.
- Proctoring is a design only: there is no consent storage, event logging, recording or review data.
- Resume input is text only: no PDF or image upload, no OCR.
- The analyzer only knows 457 skills. It cannot understand a paraphrase without a dictionary word (paraphrased recall 0.532).
- The rule engine counts a skill mentioned in a project section as applied even if the sentence does not really show use.
- Contact and CGPA extraction use patterns and miss unusual formats.
- Evaluation is on synthetic resumes written by one author; no test on real student resumes exists.
- The classifier is trained on US public data; labels do not map to our 14 roles; it only informs.
- The NER model and semantic skill suggestions are off because they did not improve the result.
- The analyzer has no authentication of its own; it relies on the private Docker network.
- No cleanup job for old tokens, login attempts, sign-in events or old analyses.
- `faculty_assignment` exists in the database but nothing uses it yet. Department create and edit have no endpoint.
- Slow on a laptop: with all layers the container needs about 40 seconds or more to be ready and about 100 ms per analysis once warm; an analysis in the browser can take longer when the machine is busy.
- The README and some documents still contain old numbers (for example "453 skills"). Some files mentioned in `CLAUDE.md` (`docs/architecture.md`, `docs/api.md`, `docs/design-system.md`, `docs/decisions/`) are not in the repo.
- `VITE_DEMO_MODE` sample-data mode and the real-data student overview described in `CLAUDE.md` are not built.

### Planned next (not built)

- Check the Gemini career advisor against real resumes and record how often its top role is sensible.
- Test on real student resumes, with consent.
- Add the reviewed skill candidates and fix more rule gaps, re-measuring on the held-out set each time.
- Other modules: question bank, assessments and scoring, proctoring logic, eligibility engine and shortlists, drives, exports, recruiter access control, notification delivery, personalised roadmap, and real faculty, T&P and recruiter screens.
