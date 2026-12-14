# PlaceWise hybrid AI: evaluation report

Status: **Phase 2 of 7 complete** (held-out evaluation set, rule baseline, semantic layer). Semantic *skill suggestions* are a documented negative result and stay off; semantic *similarity scores* (role fit, job description match) are kept and on by default. This document grows with each phase. Sections for later phases are listed in the contents and marked "not started" until they have results.

## Panel summary

*To be completed in Phase 7.* So far:

| Layer | What it does | Type of AI | Status |
| --- | --- | --- | --- |
| Rule engine | Finds skills with regular expressions, dictionary phrase matching and fuzzy string matching; grades evidence; scores readiness | Rules (no learning) | Built, in use |
| Semantic skill suggestions | Proposes skills the rules missed from sentence similarity | Pre-trained deep learning (sentence embeddings) | Built, **off**: negative result with three models (sections 2 and 2b) |
| Semantic similarity scores | Role fit, resume to job description similarity, best matching resume sentence per requirement | Pre-trained deep learning (sentence embeddings) | Built, **on by default** (`ML_SEMANTIC_SIMILARITY_ENABLED`) |
| Resume category classifier | Predicts a career category from the whole resume | Trained classic ML and embedding features | Not started (Phase 3) |
| Skill NER model | Finds skill mentions the rules missed | Trained ML (spaCy NER, weak supervision) | Not started (Phase 4) |
| LLM feedback | Rewrites weak bullets and writes a summary from the analysis | Generative AI (Claude API) | Not started (Phase 5) |

Headline number so far: the rule engine scores **precision 0.977, recall 0.865, F1 0.917** on a held-out set it was never tuned on, against 1.0 on its own regression fixtures. Recall on skills the resume only paraphrases is **0.532**. That gap is what the ML layers are meant to close.

## Contents

1. Phase 1: the held-out evaluation set and the rule baseline (this document, below)
2. Phase 2: semantic skill matching (below)
   - 2b. Phase 2b: two stronger embedding models (below)
3. Phase 3: resume category classifier (not started)
4. Phase 4: skill NER via weak supervision (not started)
5. Phase 5: LLM features (not started). Part 5a, before the rewrite: **LLM skill extraction** (see "Planned: Phase 5a" at the end). Part 5b: bullet rewrite and feedback
6. Phase 6 and 7: product integration, final comparison, limitations (not started)

---

## 1. Phase 1: held-out evaluation set and rule baseline

### Why this exists

The rule engine already passes `tests/fixtures/` at precision 1.0 and recall 1.0. Those 15 resumes and their labels were written by the people who wrote the engine, and aliases were tuned while labelling, so the number only shows the engine is consistent. To judge any ML layer fairly there must be a set that **nothing is tuned on**. This is that set.

### The set (`apps/ai-service/ml/eval/`)

| Item | Value |
| --- | --- |
| Resumes | 40 synthetic, one `.txt` each in `ml/eval/resumes/` (24 KB in total) |
| Branches | CSE/IT 10, ECE 6, EEE 6, Mechanical 6, Civil 6, Non-technical 6 |
| Labelled skills | 347 (198 `applied`, 149 `listed`), written in `ml/eval/labels.json` in the same format as `tests/fixtures/labels.json` |
| Of which indirect | 79 skills are a paraphrase, abbreviation or misspelling rather than the skill's plain name. Each is tagged under `indirect` so recall can be reported for them separately |
| Writing styles | standard sectioned resumes, bullet and dash styles, pipe-separated one-line records, a single unbroken paragraph, mixed-case and all-caps headings, a misspelt heading, tools listed inline, student-activity-only resumes, and heavy typos ("Pyhton", "Java scrpit", "Javscript") |
| Paraphrase examples | "built REST endpoints" (REST API), "ran a short circuit study" (fault analysis), "5-why analysis" (root cause analysis), "two-week sprints with daily stand-ups" (Agile) |

### How it was labelled, and what that does and does not prove

- The resumes and labels were written **before any engine was run on them**, from a reading of each resume. A skill is expected when the resume names it, spells it in an ordinary variant, or plainly restates it. Skills that are only implied are not labelled (for example "MOSFET driver" does not label Semiconductor Devices).
- After the first run the labels were **not changed**, and the engine was **not changed**. When a later phase runs on this set it must not be tuned on it either; tuning uses a separate dev split (see Phase 2).
- **Limits:** the set is synthetic, it was written by one author, and that author also wrote this project, so it is not independent of how the team thinks about resumes. It is Indian engineering and business style by design, with small sample sizes per branch (6 to 10 resumes), so per-branch figures move by several points if one resume changes. Treat the overall figure as the main result and the branch figures as indicative.

### Reproduce

```sh
cd apps/ai-service
uv run python -m ml.eval.evaluate --engine rules      # prints the table and writes ml/eval/results/rules.json
uv run pytest tests/test_eval_set.py                  # checks the set itself is well formed
```

The script reads the set and scores an engine from `ml/eval/engines.py`; later phases register their configurations there so every configuration is scored by the same code. Results are written to `ml/eval/results/<engine>.json`, including each resume's missed and extra skills.

### Baseline: rule engine only (engine 1.1.0)

A skill counts as found when the rule engine reports it as `detected`. Skills the engine reports only as `possible` (a fuzzy match awaiting the student's confirmation) do not count, because they do not count toward scores today either.

| Group | Precision | Recall | F1 | True positives | False positives | False negatives |
| --- | --- | --- | --- | --- | --- | --- |
| **Overall** | **0.977** | **0.865** | **0.917** | 300 | 7 | 47 |
| CSE/IT (10 resumes) | 0.988 | 0.833 | 0.904 | 85 | 1 | 17 |
| ECE (6) | 1.000 | 0.900 | 0.947 | 54 | 0 | 6 |
| EEE (6) | 0.976 | 0.851 | 0.909 | 40 | 1 | 7 |
| Mechanical (6) | 0.956 | 0.935 | 0.945 | 43 | 2 | 3 |
| Civil (6) | 0.951 | 0.907 | 0.929 | 39 | 2 | 4 |
| Non-technical (6) | 0.975 | 0.796 | 0.876 | 39 | 1 | 10 |

| Extra measure | Value |
| --- | --- |
| Recall on plainly named skills (268 labels) | **0.963** (10 missed) |
| Recall on paraphrased or misspelt skills (79 labels) | **0.532** (37 missed) |
| Applied versus listed grade agreement, on skills found correctly | 0.860 |
| In-process analysis latency per resume | p50 4.8 ms, p95 7.8 ms (rule engine only, 40 resumes, one warm-up call; HTTP latency is measured when a layer changes it) |

### What the baseline says

1. **The 1.0 on the old fixtures was optimistic.** On unseen resumes the engine scores F1 0.917, about 8 points lower. Precision held up (0.977); the loss is almost all recall.
2. **Precision is the engine's strength.** Of 307 skills it reported, 300 were right. The 7 false positives:
   - `GitHub` read from the contact line "GitHub: github.com/...", which is a profile link and not a skill claim.
   - `Java` found inside the misspelling "Java scrpit".
   - `Semiconductor Devices` from "MOSFET driver", `Structural Analysis` from "static structural analysis" in an ANSYS project, `Manufacturing Processes`, `Water Resources Engineering` and `Project Management` from loosely related wording. These are arguable rather than wrong, but they were not labelled, so they count against the engine.
3. **Recall is the weakness, and it is almost entirely paraphrase.** The engine finds 96.3 percent of skills that the resume names plainly but only 53.2 percent of skills that are restated in other words. Examples it missed: Data Cleaning ("Cleaned missing values"), Regression Testing ("automated the regression flow"), CI/CD ("a Jenkins pipeline that builds and tests code on every commit"), Static Timing Analysis ("checked timing"), Fault Analysis ("ran a short circuit study"), Event Management ("organised two workshops").
4. **The 10 plain-name misses are mostly word-form gaps**: "neural network" (singular), "dashboard" (singular), "Lambda function", "responsive single page app", "Battery Management System" (singular), "Tally ERP", "load flow", and the one-letter language `C` in running prose. These are alias gaps a taxonomy update could close; they are recorded here and **not** fixed, so the baseline stays honest.
5. **Typos cost recall**: the engine only fuzzy-matches names of 8 or more characters, so "Pyhton" is not corrected and "Java scrpit" is read as Java.
6. **Non-technical resumes are hardest (recall 0.796)** because their skills are more often described than named. The ML layers should help most here.

These findings are the hypothesis Phase 2 to 4 test: a layer that understands meaning should raise recall on paraphrased skills without lowering precision.

### Known rule-engine issue (not fixed on purpose)

The rule engine reads `GitHub` as a skill when it only appears in the contact line, for example
"GitHub: github.com/imransheikh", because it matches the word without checking that it is a profile
link. It cost one false positive on the held-out set (resume 06). It is **left alone so the baseline stays
fixed** while the ML phases are measured against it. It will be fixed after Phase 7, and the rule
baseline will then be re-reported separately, not mixed into any ML comparison.

### The development set (`apps/ai-service/ml/dev/`)

Thresholds in Phases 2 and 4 are tuned on a separate **development set** so the evaluation set stays
untouched. It has 15 new synthetic resumes (CSE/IT 4, ECE 2, EEE 2, Mechanical 2, Civil 2,
Non-technical 3), 114 labelled skills of which 34 are paraphrases, misspellings or abbreviations, with
the same style mix as the evaluation set. The resumes and labels were written and committed **before any
engine was run on them**. The 15 older fixtures in `tests/fixtures` are deliberately not used for tuning:
the rules scored 1.0 on them and they contain almost no paraphrases, so a threshold tuned there would be
badly calibrated.

---

## 2. Phase 2: semantic skill matching

### What was built

A pre-trained sentence-embedding model, `sentence-transformers/all-MiniLM-L6-v2` (Apache-2.0, 384
dimensions, pinned to revision `1110a243`), behind two flags after the Phase 2 review:

- `ML_SEMANTIC_ENABLED` (default **off**): skill suggestions. Negative result, see below.
- `ML_SEMANTIC_SIMILARITY_ENABLED` (default **on**): role fit, job description similarity and the best
  matching resume sentence per requirement. These compare meaning, which is what embeddings are suited to.

The model is loaded when either flag is on and not at all when both are off. No model is
trained in this phase. Full details are in `apps/ai-service/models/semantic/MODEL_CARD.md`.

- All 453 taxonomy skills gained a one-line `description`. At startup each skill is embedded as
  `name. description Also called: first 8 aliases.`
- Each sentence of the projects, experience and summary sections is embedded and compared with every skill by
  cosine similarity. A skill the rules did not find, whose best sentence reaches the threshold, becomes a
  `semantic_suggestions` entry with the sentence, offsets and the similarity as confidence. It counts toward
  scores only once the student confirms it.
- **Role fit**: resume vector against the role name and summary, returned as `semantic_fit` beside the
  rule readiness, never in place of it.
- **Job description match**: `semantic_similarity` (resume against job, overall) and, for each requirement,
  the most similar resume sentence (`semantic_best`). Used only when the request carries `resume_text`.
- With the flag off the analyzer is byte-for-byte the previous behaviour; all 282 earlier tests pass
  unchanged.

### How the threshold was chosen (development set only)

A grid over minimum sentence length (3 to 6 words), suggestions per sentence (1 to 3) and threshold (0.25 to
0.70) was scored on the 15-resume development set by the F1 of rules plus all suggestions
(`ml/dev/results/semantic_tuning.json`). The best setting was **4 words, 1 per sentence, threshold 0.475**:

| Development set | Precision | Recall | F1 |
| --- | --- | --- | --- |
| Rules only | 0.968 | 0.807 | 0.880 |
| Rules + semantic (0.475) | 0.951 | 0.851 | 0.898 |

On the development set it added 7 suggestions, 5 of them correct. Alternative ways of writing the skill text
(name only, description only, name plus description, a maximum of the forms) all landed within 1 to 3 skills
of each other (F1 0.893 to 0.909), which is noise at this size, so the specified form was kept. Reading more
sections than projects, experience and summary did not help (at most 0.899).

### Result on the held-out evaluation set

Every suggestion is treated as if the student confirmed it, which is the most favourable reading.

| Engine | Precision | Recall | F1 | TP | FP | FN |
| --- | --- | --- | --- | --- | --- | --- |
| Rules only | 0.977 | 0.865 | **0.917** | 300 | 7 | 47 |
| Rules + semantic | 0.941 | 0.873 | **0.906** | 303 | 19 | 44 |

Per branch (F1):

| Branch | Rules only | Rules + semantic |
| --- | --- | --- |
| CSE / IT | 0.904 | 0.897 |
| ECE | 0.947 | 0.923 |
| EEE | 0.909 | 0.899 |
| Mechanical | 0.945 | 0.915 |
| Civil | 0.929 | 0.918 |
| Non-technical | 0.876 | 0.889 |

Plain versus paraphrased skills (recall):

| Engine | Plainly named (268 skills) | Paraphrased, misspelt or abbreviated (79) |
| --- | --- | --- |
| Rules only | 0.963 | 0.532 |
| Rules + semantic | 0.966 | 0.557 |

**Honest reading (negative result for skill suggestions).** As tuned, the semantic layer does **not** improve the engine. It found 3 correct
skills the rules missed and proposed 12 wrong ones, so precision fell by 3.6 points while recall rose by 0.8.
Paraphrase recall moved from 0.532 to 0.557, far short of closing the gap. The layer is therefore shipped
**off by default**, and as a suggestion the student can dismiss rather than as a scorer.

**Why it fails.** A general-purpose embedding model places tools of the same family close together:
Matplotlib and Seaborn, AutoCAD and AutoCAD Electrical, Jenkins and GitHub Actions. It measures how
related two ideas are, not whether the resume claims a specific one, and no threshold separates "names the
skill" from "names something next to it". Of the 12 false positives, 7 are this neighbour confusion (one of
them arguable) and 5 are related activities the student did not claim. A filter that required the sentence to contain the skill
or an alias would remove most of them, but it would also reduce the layer to the rule engine, so it was
not added.

**Decision.** Skill suggestions stay off by default. Role fit, job description similarity and the best
matching sentence per requirement are kept and have their own flag, because comparing overall meaning is a
job embeddings do well.

### The 15 suggestions at the chosen setting (all of them)

Correct (3, the only skills this layer found that the rules did not):

| Resume | Skill | Similarity | Evidence sentence |
| --- | --- | --- | --- |
| 35 non-technical marketing | Content Writing | 0.620 | "Wrote product descriptions and blog posts" |
| 03 CSE machine learning | Natural Language Processing | 0.520 | "Processed raw text by tokenising and removing stop words." |
| 07 CSE data analyst | Reporting and Dashboards | 0.503 | "Built a Power BI dashboard showing weekly sales by store for the management team" |

False positives (12):

| Resume | Suggested skill | Similarity | Evidence sentence (start) | Why it is wrong |
| --- | --- | --- | --- | --- |
| 23 mechanical CAD | AutoCAD Electrical | 0.633 | "prepared 2D drawings in AutoCAD..." | Neighbouring tool |
| 19 EEE solar | AutoCAD Electrical | 0.610 | "Made the single line diagram in AutoCAD." | Arguable: a single line diagram is electrical, but the resume names AutoCAD only |
| 04 CSE DevOps | GitHub Actions | 0.589 | "Set up a Jenkins pipeline..." | Neighbouring tool |
| 03 CSE machine learning | Seaborn | 0.567 | "Created charts of price trends with Matplotlib." | Neighbouring tool |
| 13 ECE wireless | Microwave Engineering | 0.556 | "To work in wireless communication and RF design." | A career objective, not experience |
| 27 mechanical automobile | Maintenance Engineering | 0.513 | "Maintainence Trainee ... periodic servicing..." | Related area, not claimed |
| 02 IT frontend | React Native | 0.502 | "Built a responsive single page app in React with Typescript." | Neighbouring tool |
| 09 IT cloud | GitHub | 0.500 | "Set up automatic deployment with GitHub Actions." | Neighbouring tool |
| 15 ECE IoT | Embedded C | 0.498 | "Wrote the firmware in C." | Arguable, but the resume says C |
| 33 civil BIM | ETABS | 0.487 | "Built the architectural and structural model in Revit..." | Neighbouring tool |
| 23 mechanical CAD | Machine Design | 0.481 | "Modelled the housing and gears in SolidWorks..." | Related area, not claimed |
| 15 ECE IoT | Debugging | 0.479 | "Hardware Intern ... soldered and tested prototype boards..." | Related activity, not named |

The dominant failure is a near neighbour: the embedding places two tools in the same family close together
and cannot tell that the resume names one and not the other.

### Skills only the semantic layer found, with a looser threshold

The specification asked for ten examples. Only three exist at the chosen setting. Lowering the threshold to
0.40 for illustration (not used to choose anything) gives nine correct finds (eight distinct skills) among 44
additions:

| Resume | Skill | Similarity | Evidence sentence |
| --- | --- | --- | --- |
| 35 | Content Writing | 0.620 | "Wrote product descriptions and blog posts" |
| 03 | Natural Language Processing | 0.520 | "Processed raw text by tokenising and removing stop words." |
| 07 | Reporting and Dashboards | 0.503 | "Built a Power BI dashboard showing weekly sales by store..." |
| 09 | AWS Lambda | 0.441 | "Designed a serverless pipeline: images uploaded to S3 trigger a Lambda function..." |
| 03 | Data Cleaning | 0.438 | "Cleaned missing values and built a regression model that predicts prices..." |
| 19 | Power Electronics | 0.428 | "Designed and simulated a DC-DC converter in MATLAB Simulink..." |
| 01 | Agile | 0.426 | "Worked in two-week sprints with daily stand-ups." |
| 17 | Transformers (Electrical) | 0.414 | "State Electricity Board substation visit programme (10 days): learnt about transformers..." |
| 39 | Reporting and Dashboards | 0.403 | "Cleaned a sales dataset and built a dashboard in Power BI showing region wise revenue." |

### Sensitivity (reported, not used to pick the setting)

| Threshold | Suggestions | Correct | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- |
| 0.40 | 44 | 9 | 0.880 | 0.891 | 0.885 |
| 0.45 | 21 | 3 | 0.924 | 0.873 | 0.898 |
| 0.475 (chosen) | 15 | 3 | 0.941 | 0.873 | 0.906 |
| 0.50 | 10 | 3 | 0.956 | 0.873 | 0.913 |
| 0.55 | 6 | 1 | 0.962 | 0.867 | 0.912 |
| 0.60 | 3 | 1 | 0.971 | 0.867 | 0.916 |
| 0.65 and above | 0 | 0 | 0.977 | 0.865 | 0.917 |

At no threshold does rules plus semantic beat rules alone on F1. The threshold was **not** re-tuned after
seeing these numbers, because that would make the evaluation set a tuning set.

### The other two semantic scores

- **Role fit** (34 technical evaluation resumes): the top role by rule readiness suits the branch in 33,
  by semantic fit in 32; the same top role in 24. Semantic fit is a weaker, smoother signal that sits beside
  the rule readiness.
- **Job similarity** (mean cosine of resume against a job description), with only two sample job
  descriptions: CSE/IT resumes score 0.471 against a software-engineer description and 0.276 against a
  site-engineer one; Civil resumes score 0.388 and 0.596. Those two branches show the right ordering. For ECE,
  EEE, Mechanical and non-technical neither description is a fair match, so those figures say little. Scripts:
  `ml/semantic/other_scores.py`.

### Cost

| Measure | Flag off | Flag on |
| --- | --- | --- |
| `/analyze` over HTTP, p50 | 6.8 ms | 95.5 ms |
| `/analyze` over HTTP, p95 | 8.5 ms | 128.1 ms |
| Slowest of 120 requests | 10.4 ms | 158.1 ms |
| Start to `/health` (local, uvicorn) | 5.9 s | 15.9 s |

Measured over 40 evaluation resumes three times each (`ml/semantic/http_latency.py`). The Spring API's 10 s
timeout to the analyzer is far above this, so it was **not** raised.

### Docker image and container measurements

Image `placewise-ai-service`, built with CPU-only torch and the model baked in (88 MB of model files in
`/app/models/hf`, `HF_HUB_OFFLINE=1`, no download at runtime):

| Measure | Before Phase 2 | After Phase 2 |
| --- | --- | --- |
| Image size | 659 MB | **2.24 GB** (under the 2.5 GB limit, so no ONNX alternative is needed yet) |
| Build time (cold, this machine) | not recorded | about 12.5 minutes |

Measured in the Docker container on this development machine, the same code is far slower than on the
host. The cause is the machine's load, not Docker or the layer (investigation below):

| Measure, in the container | Flag off | Flag on |
| --- | --- | --- |
| `/analyze` over HTTP, p50 | 101.9 ms | 2,448 ms |
| `/analyze` over HTTP, p95 | 158.5 ms | 5,344 ms |
| Slowest of 120 requests | 227.4 ms | 7,184 ms |
| Start to `/health` | 71 s | 187 s and 193 s (two runs) |

These were taken while the host CPU was saturated, so they overstate the cost. The host numbers above
(about 90 ms more per analysis) are what the layer costs on an idle machine.

**Why the container was slow (time-boxed investigation, nothing in the app changed).**

| Question | Finding |
| --- | --- |
| Is the repo on the Windows filesystem and bind-mounted into containers? | The repo is on the Windows disk, but the analyzer container mounts nothing: its code, data and model are baked into the image, and the only volume in `docker-compose.yml` is the Postgres data volume. Not the cause. |
| Docker Desktop limits | No `.wslconfig`, so WSL2 defaults apply: 8 logical CPUs and 7.6 GiB for a 4-core / 8-thread i5-1155G7 laptop with 15.8 GB. Not the limiting factor by itself. |
| Is anything emulated? | No. Image and engine are both native amd64. |
| CPU load on the host | Host CPU read 98 to 99% before any test ran. Two containers were crash-looping, each restart starting a Spring Boot JVM: `task_flow-backend-1` (another project, 91 restarts, 400 to 500% CPU) and `placewise-api-e2e-1` (this project's test API, 85 restarts, left running after its database and analyzer were stopped). A game was also running. |
| Is the container slower than the host? | No. Importing `spacy` took 14.0 s on the host and 13.9 s in the container, at the same moment. The earlier 5.9 s host start-up was taken on an idle machine. |
| Does torch's thread count matter? | Yes. Torch defaults to 8 threads, which oversubscribes 4 physical cores inside the VM. A 1500x1500 matrix multiply took 443 ms at 8 threads and 103 ms at 4 threads in the container. With `OMP_NUM_THREADS=4` it was 59 ms at 4 and 111 ms at 8; with the other containers quieter, 66 ms at 4 and 183 ms at 8. |

After the leftover test container was stopped, host CPU fell to 34 to 42% between restarts of the other
project's container, which keeps it near saturation. I did not stop that container because it belongs to
another project, so there is no clean re-measurement.

**What to change.** (1) Stop or fix the `task_flow` containers while working on PlaceWise: the crash loop
is the largest cost on this machine. (2) Leave `placewise-api-e2e-1` stopped unless running the end-to-end
tests (it restarts itself, `unless-stopped`). (3) Optional: set `OMP_NUM_THREADS=4` on the `ai-service`
container. It is only measured on a micro-benchmark, not end to end, so it was not applied. No Docker Desktop
setting needs changing; a `.wslconfig` with `processors=4` would only help if other containers stay busy.

### Limitations of this layer

- Near-neighbour confusion (above) is the main error and a threshold cannot remove it.
- Only the projects, experience and summary sections are read. A heading the segmenter does not know (for
  example "Thesis" or "Portfolio projects") is merged into another section, and 2 of 15 development resumes
  produced no sentences at all.
- Tuned on 15 resumes and measured on 40, all synthetic and written by one author. The wording of skills in
  real student resumes may differ.
- Possible next steps, none done: a second-stage check that the sentence names the skill or an alias
  (a margin rule against its nearest neighbour), more development data, fine-tuning on sentence and skill
  pairs, and the Phase 4 NER model as a second opinion.

### Reproduce

```sh
cd apps/ai-service
uv run python scripts/fetch_semantic_model.py          # downloads the pinned model (about 88 MB)
uv run python ml/semantic/tune.py                      # threshold grid on the development set
uv run python ml/eval/evaluate.py --engine rules+semantic
uv run python ml/semantic/findings.py                  # lists every suggestion on the evaluation set
uv run python ml/semantic/http_latency.py http://localhost:8000   # /analyze latency over HTTP (analyzer must be running)
```

## 2b. Phase 2b: two stronger embedding models (time-boxed experiment)

**Question.** Is MiniLM the problem? The Phase 2 skill-suggestion setup was repeated, unchanged, with two
stronger small models, to see whether either makes rules plus semantic beat rules alone.

| Model | Licence (checked on the model page) | Layers | Weights | Revision |
| --- | --- | --- | --- | --- |
| `sentence-transformers/all-MiniLM-L6-v2` (Phase 2) | Apache-2.0 | 6 | 91 MB | `1110a243` |
| `BAAI/bge-small-en-v1.5` | MIT | 12 | 133 MB | `5c38ec7c` |
| `intfloat/e5-small-v2` | MIT | 12 | 133 MB | `ffb93f3b` |

**Method.** Same skill text, same sentences (projects, experience, summary), same grid over minimum words
(3 to 6) and suggestions per sentence (1 to 3). The threshold range was widened to 0.25 to 0.95 because
these models give higher similarities. The setting was chosen on the **development set only** and then
scored **once** on the held-out set. e5 gets the `query: ` prefix its model card prescribes for symmetric
comparison; bge gets none, because its retrieval instruction is meant for short queries against passages.
Script: `ml/semantic/compare_models.py`, results in `ml/dev/results/` and `ml/eval/results/semantic_models.json`.
Total compute for the three models: about 3.3 minutes.

**Development set (where the setting was chosen).**

| Model | Chosen setting | Added (correct) | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- |
| Rules only | n/a | 0 | 0.968 | 0.807 | 0.880 |
| MiniLM | 4 words, 1 per sentence, 0.475 | 7 (5) | 0.951 | 0.851 | 0.898 |
| bge-small | 3 words, 1 per sentence, 0.750 | 1 (1) | 0.969 | 0.816 | 0.886 |
| e5-small | 3 words, 1 per sentence, 0.875 | 3 (3) | 0.969 | 0.833 | 0.896 |

**Held-out evaluation set (reported once, never used to choose).**

| Engine | Precision | Recall | F1 | TP | FP | FN | Added (correct) | Plain recall | Paraphrase recall |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Rules only | 0.977 | 0.865 | **0.917** | 300 | 7 | 47 | 0 | 0.963 | 0.532 |
| + MiniLM | 0.941 | 0.873 | 0.906 | 303 | 19 | 44 | 15 (3) | 0.966 | 0.557 |
| + bge-small | 0.965 | 0.865 | 0.912 | 300 | 11 | 47 | 4 (0) | 0.963 | 0.532 |
| + e5-small | 0.971 | 0.873 | **0.920** | 303 | 9 | 44 | 5 (3) | 0.963 | 0.570 |

Per branch (F1):

| Branch | Rules only | + MiniLM | + bge-small | + e5-small |
| --- | --- | --- | --- | --- |
| CSE / IT | 0.904 | 0.897 | 0.900 | 0.910 |
| ECE | 0.947 | 0.923 | 0.931 | 0.931 |
| EEE | 0.909 | 0.899 | 0.909 | 0.909 |
| Mechanical | 0.945 | 0.915 | 0.945 | 0.957 |
| Civil | 0.929 | 0.918 | 0.918 | 0.929 |
| Non-technical | 0.876 | 0.889 | 0.876 | 0.889 |

In-process time per resume (rules plus semantic, measured on a loaded machine, so compare the models with
each other and not with the earlier host figures): MiniLM p50 73 ms, bge-small 117 ms, e5-small 172 ms.

**Every suggestion the two new models made on the held-out set.**

| Model | Resume | Suggested skill | Similarity | Sentence | Correct |
| --- | --- | --- | --- | --- | --- |
| bge-small | 04 DevOps | Ansible | 0.752 | "Wrote shell scripts to automate server backups..." | No |
| bge-small | 12 VLSI | VHDL | 0.788 | "Coursework: Digital Electronics, Analog IC Design, Low Power VLSI" | No |
| bge-small | 15 IoT | Smart Grid | 0.757 | "Smart Energy Meter" | No |
| bge-small | 31 civil transport | ETABS | 0.753 | "Designed horizontal and vertical alignment in Civil 3D..." | No |
| e5-small | 03 ML | Natural Language Processing | 0.879 | "Processed raw text by tokenising and removing stop words." | Yes |
| e5-small | 24 production | Root Cause Analysis | 0.876 | "Used a Pareto chart and 5-why analysis to find the cause of recurring..." | Yes |
| e5-small | 35 marketing | Content Writing | 0.892 | "Wrote product descriptions and blog posts" | Yes |
| e5-small | 12 VLSI | Analog Electronics | 0.890 | "Coursework: Digital Electronics, Analog IC Design, Low Power VLSI" | No |
| e5-small | 13 wireless | Microwave Engineering | 0.893 | "To work in wireless communication and RF design." | No |

**Result.**

- **bge-small: negative.** Its dev-chosen threshold (0.75) made 4 suggestions on the held-out set and none was
  correct. F1 0.912 is below the rules at 0.917.
- **e5-small: above rules by 0.002 F1, which is not evidence of an improvement.** It made 5 suggestions, 3
  right and 2 wrong, so 3 more true positives and 2 more false positives than rules alone. Precision fell
  (0.977 to 0.971) and recall rose (0.865 to 0.873); F1 moves by 0.002 when one extra skill is right or
  wrong. Its threshold (0.875) was selected on 3 development-set suggestions. One of its two errors,
  Microwave Engineering from a career objective, is the same one MiniLM made.
- **Decision.** The agreed rule was to adopt a model only if rules plus semantic beats rules alone on F1. e5
  clears the letter of that rule by a margin of one skill, which is a necessary condition, not a reason to
  adopt. It was **not** adopted: the gain is within the noise of a 347-skill set, it costs about 2.4 times
  MiniLM's time per resume and 42 MB more weights, and the role fit and job similarity scores that run on
  the model have not been evaluated with it. The flag stays off. Switching is a change to the pinned model
  and one prefix if you want to pursue it; the next step would be a larger development set, not a different
  model.
- **What did not change.** Paraphrase recall is 0.53 to 0.57 with every model. Closing that gap needs a
  model that is trained on the task (Phase 4) or one that reads the sentence in context (Phase 5a), not a
  larger general-purpose embedding.

---

## Planned: Phase 5a, LLM skill extraction (before the bullet rewrite)

Not built. Agreed design, so the later phases are measured against it:

- Claude receives the resume text and the list of taxonomy skill ids and names, and returns only skills from
  that list, each with the exact evidence sentence copied from the resume.
- Code then checks that every evidence sentence appears **verbatim** in the resume and that every skill id
  exists. Anything that fails is dropped.
- Results are AI suggestions (they count only after the student confirms), like the other layers.
- Evaluated on `ml/eval`: precision, recall, F1 and, above all, **paraphrased-skill recall against the rules
  alone** (0.532). Cost per resume and latency are reported.
- Prompt changes are tested on `ml/dev` only, never on `ml/eval`.
- The API timeout (`AI_SERVICE_TIMEOUT`) is 20 s whenever any ML or LLM flag is on.

---

*Phases 3 to 7 will be added here as they are completed.*
