# Coding practice

Students solve programming problems in the browser. Code runs on a self-hosted
[Piston](https://github.com/engineer-man/piston) container. Nothing is sent to a public service.

## Flags (all off by default, switch them on at `/admin/features`)

| Flag | What it turns on | Depends on |
| --- | --- | --- |
| `coding.practice` | The student problem list, problem page, Run, Submit, history, and the coding card on Progress | none |
| `coding.authoring` | Faculty and admin screens to write problems and tests, and the admin list of all submissions | `coding.practice` |
| `coding.in_assessments` | A coding question in a mock test can point at a practice problem | `coding.practice`, `assessments.mock_tests` |

## Running it locally

The runner is in the `coding` compose profile, so a plain `docker compose up` does not start it.

```powershell
docker compose --profile coding up -d --build
```

The first build takes about ten minutes and the image is about 4 GB. After a start, Piston needs about
a minute and a half to load its languages. The API runs a tiny program in each of the four languages
every few seconds and reports the runner ready only when all four pass. `GET /api/v1/health` shows
`"runner": "warming_up"`, `"ready"` or `"unavailable"`. While it warms up, Run and Submit answer
503 "Runner is starting, try again in a moment." and nothing is saved.
The API reaches it at `http://piston:2000` on the internal network. Nothing publishes the port.

### Privileged mode

Piston uses Linux namespaces and cgroups to isolate each program, so its container runs with
`privileged: true`. A privileged container is close to root on the machine that hosts it. So:

- Use it on a laptop or a CI runner only, never on a shared or production server.
- It sits on an `internal` network with no route to the internet, and only the API can reach it.
- Programs inside it have no network (`PISTON_DISABLE_NETWORKING`, tested) and write only inside their
  own throw-away box.

A production deployment should use a different runner, for example gVisor or Firecracker, behind the
same `CodeRunner` interface.

## Languages and limits

Pinned in `infra/piston/Dockerfile`: Python 3.12.0, GCC and G++ 10.2.0, Node 20.11.1 and Java 21.0.5
(Temurin, built into a Piston package in the image because Piston's repository has no Java 21).

| Limit | Value |
| --- | --- |
| Time per test | Base limit 2 s (each problem may set less), times a factor for the language: C++ x1 (2 s), Python x1.5 (3 s), JavaScript x1.5 (3 s), Java x2 (4 s) |
| Memory | 256 MB |
| Output | 64 KB |
| Compile time | 10 s |
| Code size | 64 KB |
| Runs and submits | 10 per student per minute (held in memory, so one API instance) |

The factors exist because Java starts a virtual machine and Python and JavaScript are interpreted, so
the same correct solution is slower there than in C++. `Language.limitMs` applies the factor, the problem
page shows the limit for the chosen language, and a problem's detail carries `timeLimitsMs` with all four.
Piston caps each request at its own configured maximum, so `docker-compose.yml` sets
`PISTON_RUN_TIMEOUT=4000` (2 s base x 2) and `PISTON_RUN_CPU_TIME=5000` (1 s of CPU headroom, because
a Java machine uses several threads to start). The API never asks for more than 4 s.

## Verdicts

Accepted, Wrong answer, Time limit exceeded, Runtime error, Compile error. Output is compared after
trailing spaces on each line and trailing blank lines are removed. A compile error ends the run early.
If the runner is down, the API answers 503 with a retry hint and saves nothing.

## Problems

40 original problems (16 easy, 18 medium, 6 hard) covering arrays, strings, hashing, two pointers,
stack, binary search, trees, graphs, dynamic programming and greedy. Each has 2 or 3 sample tests and
8 to 15 hidden tests. They are stdin to stdout programs, so any language can solve them.

They are generated from `tools/coding-problems/`: one Python file per problem holds the statement, the
samples, a test generator with a fixed seed and a reference solution. `build.py` writes
`apps/api/src/main/resources/seed/coding_problems.json`; `verify_piston.py` runs every reference
solution on the real runner against every test. Statements and tests are our own. The optional
"Similar practice" field is an external link only; nothing from another site is copied.

Seeded problems are read only. Faculty can edit problems they wrote; admins can edit any of those.
A problem with submissions cannot be deleted. Hidden tests are returned only by the authoring
endpoints, never by the student ones.

## Privacy

Submitted code is stored only in `coding_submission`, for the student who wrote it, and is never logged,
nor are test inputs or outputs. Admins list, filter and delete submissions at `/admin/submissions`
(filter by student, problem, verdict and date; deleting asks first). The code of a submission is
readable only by an admin and by the student who wrote it.

## Coding questions in mock tests

With `coding.in_assessments` on, a coding question in the bank can point at a practice problem. When
the attempt ends, the question is marked from the student's best submission on that problem made
between the start of the attempt and now: marks are the share of tests passed. No submission is zero.
The test player shows the problem, the editor, Run and Submit inside the test page, so nothing opens
in another tab and a proctored test never counts a tab switch for it.

## Tests

- Unit: the verdict rules, the rate limiter and the runner client (no container).
- Integration with a stubbed runner: the student and authoring endpoints, and coding in mock tests.
- `PistonIntegrationTest` (real runner, skipped unless `PISTON_URL` is set): a solution in each
  language, the time, memory and output limits, no network, no writing outside the sandbox, no secrets
  in the environment, and every reference solution on every test.
- `apps/web/e2e/coding.spec.ts` (skipped unless `E2E_CODING=1`): a student solves an easy problem
  in Python and is told Accepted.
- The last two run in the `coding` CI job, which caches the runner image, so they never slow the
  other jobs.
