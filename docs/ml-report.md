# PlaceWise hybrid AI: evaluation report

Status: **final.** Phases 1 to 4, 6 and 7 are done. The language-model layer is the Gemini career advisor (section 8); there is no other LLM feature. What ships is a hybrid analyzer in which the rule engine stays the base, two extra layers are on by default and only add information beside the rule scores (semantic similarity and the category classifier), and two layers are built, measured and **switched off** because they did not beat the rules on the held-out set (semantic skill suggestions and skill NER). Every number below is reproducible from the scripts under `apps/ai-service/ml/`.

## Panel summary

**One sentence.** PlaceWise reads a pasted resume with a deterministic rule engine and adds three machine-learning layers around it, each behind its own switch and none able to invent or score a skill by itself; two of those layers were built and honestly measured as not better than the rules, and the large-language-model layer is future work.

| Layer | What it does | Type of AI | Status | Headline number |
| --- | --- | --- | --- | --- |
| 1. Rule engine | Finds skills with regular expressions, dictionary phrase matching and fuzzy string matching; grades evidence (applied or listed); scores readiness per role with its breakdown | Rules, no learning | **In use, always** | Held-out F1 **0.912** strict (precision 0.965, recall 0.865) with the shipped rules v1.3; **0.919** on the 457 skills v1.2 knew; 0.917 for v1.0 and v1.1 |
| 2a. Semantic similarity | Meaning-level role fit, resume-to-job-description similarity and the closest resume sentence per job requirement | Pre-trained deep learning (sentence embeddings, MiniLM, not trained here) | **On by default** (`ML_SEMANTIC_SIMILARITY_ENABLED`); shown beside the rule scores, never inside them | 384-dimension embeddings; about 96 ms per `/analyze` on the host |
| 2b. Semantic skill suggestions | Proposes skills the rules missed | Pre-trained deep learning | Built, **off**. Negative result, three models | Rules + semantic F1 **0.906** against 0.917 for the rules |
| 3. Category classifier | Predicts the field a resume reads like (top three, with the words behind it) | Trained classic ML (TF-IDF + calibrated linear SVM), trained here on ResumeAtlas | **On in docker-compose**, off in code defaults (`ML_CLASSIFIER_ENABLED`); read-only signal, changes no score | Test accuracy **0.832**, macro F1 **0.834**, top-3 accuracy 0.944 |
| 4. Skill NER | Marks skill mentions the rules missed; lists phrases outside the taxonomy for review | Trained ML (spaCy NER, weak supervision from the rule dictionary) | Built, **off** (`ML_NER_ENABLED`). Negative result | Rules + NER F1 **0.919** against 0.917: one extra skill in 347 |
| 5. Career advisor | Suggests roles to consider, with reasons that cite the analysis (section 8) | Generative AI (Gemini), as a writer only | Built, on when a Gemini key is set | none |

**Headline numbers.** On a held-out set of 40 synthetic resumes (347 hand-labelled skills) that no rule or model was tuned on, the rule engine (v1.3, as shipped) scores precision 0.965, recall 0.865 and F1 0.912, against 1.0 on its own regression fixtures. The drop from v1.2 (0.980, 0.865, 0.919) is five detections of the 38 skills added in taxonomy 1.3, which the frozen labels do not contain; on the 457 skills v1.2 knew, v1.3 scores exactly what v1.2 did (see Rules v1.3). (Rules v1.0 and v1.1 scored 0.977, 0.865 and 0.917; the ML layers below were all measured against that 0.917 baseline and were not re-run.) Recall on skills a resume only paraphrases or misspells is **0.532**: this gap is the reason the ML layers were tried, and none of them closed it. The best any layer achieved was 0.557, at the cost of 12 false suggestions. The trained classifier reaches 0.832 accuracy on 1,760 public resumes it never saw, on 43 US-style job-title labels that do not map to PlaceWise's 14 roles.

**What the honest result is.** The rules are hard to beat on a closed vocabulary of 457 skills because the vocabulary is the answer key. Embeddings and a trained tagger helped with meaning-level comparisons (role fit, job match) but not with deciding that a resume claims a skill. That is why they stay beside the rules instead of replacing them.

## Contents

1. Phase 1: the held-out evaluation set and the rule baseline (below), including Rules v1.1
2. Phase 2: semantic skill matching (below); 2b: two stronger embedding models
3. Phase 3: resume category classifier, with the privacy audit
4. Phase 4: skill NER via weak supervision
5. Phase 5: the LLM layer is a Gemini **career advisor**, see section 8
6. Phase 6: product integration (section 6)
7. Phase 7: final comparison, architecture, limitations and next steps (sections 5 to 7, after the phase sections)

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

### Rules v1.1: taxonomy 1.1.0 (engine 1.2.0)

Phase 4's candidate list (section 4) showed gaps in the skill dictionary. Taxonomy 1.1.0 closes the ones
a person reviewed and judged to be real skills. The rule code did not change.

| Change | Count | What |
| --- | --- | --- |
| Aliases on existing skills | 25 | 13 SAP modules and editions on `SAP` (SAP PM, ABAP, SD, BI, HCM, CRM, SRM, ECC, R/3, NetWeaver, B1, S/4, S/4HANA, SuccessFactors), `asp.net core mvc`, `python language`, `oops principles`, `interpersonal abilities`, `autocad solid modeling`, `database management` (DBMS), `time series`, `cloud platform` |
| New skills | 4 | Vulnerability Management, Process Engineering, Structural Drawings, Construction Inspection (each with a description and aliases) |
| Totals | 457 skills (was 453), 967 aliases (was 937) | |

Two of the six "plausible new skills" in the review turned out not to be new: `time series` and `cloud platform`
were already covered by Time Series Analysis and Cloud Computing under other spellings, so they became
aliases; `database management` likewise became an alias of the existing DBMS skill. Two proposed aliases
(`vulnerability assessment`, `site inspection`) already belong to other skills, which the data validation
refused, and were dropped.

| Rules | Skills | Eval P | Eval R | Eval F1 | Dev F1 | Paraphrase recall (eval) |
| --- | --- | --- | --- | --- | --- | --- |
| v1.0 (engine 1.1.0, taxonomy 1.0.0) | 453 | 0.977 | 0.865 | 0.917 | 0.880 | 0.532 |
| v1.1 (engine 1.2.0, taxonomy 1.1.0) | 457 | 0.977 | 0.865 | 0.917 | 0.880 | 0.532 |
| **v1.2 (engine 1.3.0, taxonomy 1.1.0)** | 457 | **0.980** | 0.865 | **0.919** | 0.880 | 0.532 |

**The held-out numbers did not move, and they could not.** The evaluation and development resumes were written
before the changes and contain none of the added terms, and the additions came from ResumeAtlas, not from
them, so the set was not tuned on. What v1.1 is worth is shown on the public resumes instead, descriptively
(not as accuracy): on 800 ResumeAtlas validation resumes the rules find 7,767 skills in v1.1 against 7,702
in v1.0, and **65 resumes (8%) gain at least one skill** (Process Engineering 21, DBMS 14, SAP 14,
Vulnerability Management 5, Interpersonal Skills 4, Structural Drawings 3, Construction Inspection 3).
Whether those extra detections are right was not hand-checked beyond the reviewed candidate list.
`apps/ai-service/ml/ner/candidates.json` keeps the reviewed list with a column saying which entries v1.1 added.

### Rules v1.2: profile links are not skills (engine 1.3.0)

The rule engine used to read `GitHub` as a skill when it only appeared in the contact line, for example
"GitHub: github.com/imransheikh", because it matched the word without checking that it was a profile link.
It cost one false positive on the held-out set (resume 06). It was left alone on purpose so that the baseline
stayed fixed while the ML phases were measured, and it is fixed now, after Phase 7.

**The rule.** A mention of a profile-site skill (`github`, `linkedin`; only GitHub exists in the taxonomy) is
dropped when it sits in the header section (the name and contact lines before the first heading) or inside a
profile link found by the link extractor. The same word in the skills, projects or experience sections is
still found, and three new tests in `tests/test_skills.py` pin both sides.

**Result on the held-out set (`ml/eval`).** One false positive removed, nothing else changed:

| Rules | Precision | Recall | F1 | FP | FN |
| --- | --- | --- | --- | --- | --- |
| v1.1 | 0.977 | 0.865 | 0.917 | 7 | 47 |
| **v1.2** | **0.980** | 0.865 | **0.919** | 6 | 47 |

CSE/IT precision rises from 0.988 to 1.000 (F1 0.904 to 0.909); the other five branches are identical.
Recall, paraphrase recall (0.532) and the development set (F1 0.880) do not move.

**What this does and does not mean.** The fix is a rule change made after seeing the error on this very set,
so it is a correction of a known bug, not a tuned improvement, and the 0.002 gain should not be read as
better skill finding. It does mean the rules now tie the best ML row below (rules + NER, F1 0.919) with no
suggestion for a student to confirm. **The ML rows in this report were measured against rules v1.1 and were
not re-run**, so their "+" and "-" comparisons are against 0.917.

### Rules v1.3: non-technical skills and roles (engine 1.4.0, taxonomy 1.3.0)

The skill list and the role list were all engineering. Taxonomy 1.3.0 adds the vocabulary of people
operations, talent acquisition, sales, marketing, operations and finance, and the catalogue gains eight
non-technical roles. The matching rules did not change: this is data, plus a ranked "best-fit" list.

| Change | Count | What |
| --- | --- | --- |
| New skills | 38 | HR and people 18 (Recruitment, Talent Acquisition, Candidate Sourcing, Interview Coordination, Onboarding, HRIS, Workday, BambooHR, Zoho People, Payroll, Employee Engagement, Performance Management, Compensation and Benefits, Labour Law Compliance, HR Policies, Employee Relations, Learning and Development, HR Analytics); sales, marketing and operations 11 (Sales, Business Development, Lead Generation, Account Management, Customer Success, Google Ads, Email Marketing, Canva, Operations Management, Vendor Management, Procurement); finance and accounts 8 (GST, Reconciliation, Accounts Payable, Accounts Receivable, Financial Reporting, Invoicing, MIS Reporting, Data Entry); Confidentiality 1. Each has aliases (262 in all) and a one-line description |
| Aliases on existing skills | 69, on 7 skills | SEO, social media and content marketing phrases on Digital Marketing and Content Writing; supply chain and inventory phrases; bookkeeping phrases on Accounting; relationship-building on Interpersonal Skills; process-improvement phrases on Process Mapping; project coordination on Project Management. Skills that would have duplicated an existing one were not added: the data validation refuses any phrase that belongs to two skills |
| New roles | 8 | People Operations / HR Associate, Talent Acquisition Specialist, Operations Executive, Sales / Business Development Executive, Digital Marketing Executive, Customer Success Associate, Content Writer, Finance / Accounts Analyst. Each has 6 core, 7 important and 6 to 8 bonus skills, and suits every branch |
| Role groups | 22 roles | Every role carries `group`: `technical` (14) or `non_technical` (8) |
| Totals | 495 skills (was 457), 1,298 aliases, 22 roles (was 14) | |

**Best fit.** `/analyze`, `/compare` and `/revise` also return `best_fit`: every role of the catalogue is
scored with the same readiness formula, and the top three (score above zero) are returned with the core
skills matched, how many core skills the role has and the main missing one. It adds a ranking and no new
number. The classifier's label is mapped to roles in `data/category_roles.json` and noted beside a best-fit
role as supporting evidence; it changes no score.

**Tuning, on the development set only.** Three non-technical resumes (d16 to d18) were written and
hand-labelled in `ml/dev` before any engine ran on them, and the labels of d13 to d15 were extended for the
new skills. With the new skills in and no alias tuning, development F1 was 0.859 (18 resumes, 148 skills).
Looking at the misses there, four skills were missing plain spellings of themselves (for example "sourced
candidates", "scheduled interviews", "raised invoices", "onboarding checklist"), so nine such aliases were added
and no rule changed. Development F1 became **0.872** (precision 0.952, recall 0.804; non-technical branch 0.835
to 0.872; paraphrase recall 0.357 to 0.405). That is a tuned number on the set it was tuned on, so it is not
evidence of accuracy. The paraphrases the rules cannot read ("followed up on payments that were still
pending" for Accounts receivable) were left as misses on purpose: that is what the semantic layer was tried
for, and it did not help (section 2b).

**Held-out result (`ml/eval`, scored once, after the tuning above).**

| Rules | Skills | Precision | Recall | F1 | FP | FN | Paraphrase recall |
| --- | --- | --- | --- | --- | --- | --- | --- |
| v1.2 (engine 1.3.0, taxonomy 1.1.0) | 457 | 0.980 | 0.865 | 0.919 | 6 | 47 | 0.532 |
| **v1.3, strict (engine 1.4.0, taxonomy 1.3.0)** | 495 | **0.965** | 0.865 | **0.912** | 11 | 47 | 0.532 |
| v1.3, on the 457 original skills only | 495 | 0.980 | 0.865 | 0.919 | 6 | 47 | 0.532 |

Per branch (strict): CSE/IT 0.909, ECE 0.947, EEE 0.909, Mechanical 0.935, Civil 0.929, non-technical 0.839
(precision 0.886, recall 0.796).

**Why the strict number is lower, and why it is the one to quote.** The held-out labels were written for
the 457 skills of taxonomy 1.1 and are frozen, so a new skill the engine now finds in those resumes counts as
a false positive whether or not it is really there. Exactly five detections are of that kind, in four
resumes, and none of the six old false positives or 47 misses changed. Reading the five (an audit, not
tuning): Canva ("created posters in Canva" and a skills list), GST ("assisted with GST returns") and
Reconciliation ("prepared bank reconciliation statements") are correct, so those four are label gaps and not
errors; Procurement ("coordinated with the procurement team") is a weak match, a team and not a skill, and
is a real false positive. So the honest reading is: **on skills the rules already knew, nothing changed;
on the new skills the strict number is a lower bound, because the labels cannot reward correct finds.**
The new skills were therefore not measured for recall on held-out data at all; the three development
resumes are the only check, and they were tuned on.

**Latency.** In-process time per resume was 27.5 ms (p50) and 36.5 ms (p95) in this run, against 5.4 ms
for v1.2. This machine was building Docker images at the time, so treat the figure as an upper bound; the
extra work is scoring 22 roles instead of 14 and matching about 40 more skills.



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

**Re-measurement with `OMP_NUM_THREADS=4` (task_flow containers stopped).** The `ai-service` container now
sets `OMP_NUM_THREADS=4` and torch's thread count from the same variable. Same image, flags as in
`docker-compose.yml` (similarity on, classifier on, skill suggestions off), 120 requests over HTTP per run
(40 held-out resumes, 3 rounds, one warm-up request), runs alternated between the two settings. No other
container was busy (`docker stats` showed 0% for the two remaining containers). The host was not idle: a
browser, an editor and a game client were open, and host CPU read about 21 to 66% during the warm-up
and up to 96% in one run. Image size: 2,171 MB (as reported by `docker image inspect`).

| Run | Threads | Start to `/health` | `/analyze` p50 | p95 | Slowest |
| --- | --- | --- | --- | --- | --- |
| A1 | default (8) | not recorded | 197.9 ms | 473.4 ms | 851.8 ms |
| B1 | `OMP_NUM_THREADS=4` | not recorded | 130.3 ms | 322.0 ms | 472.7 ms |
| A2 | default (8) | not recorded | 123.3 ms | 237.4 ms | 803.7 ms |
| B2 | `OMP_NUM_THREADS=4` | not recorded | 105.2 ms | 176.3 ms | 307.5 ms |
| A3 | default (8) | 43 s | 96.6 ms | 288.9 ms | 653.9 ms |
| B3 | `OMP_NUM_THREADS=4` | 42 s | not completed (name-resolution error from the test client) | | |
| A4 | default (8) | 37 s | not completed (same error) | | |
| B4 | `OMP_NUM_THREADS=4` | 30 s | not completed (same error) | | |
| A5 | default (8) | 37 s | 64.4 ms | 88.0 ms | 139.7 ms |
| B5 | `OMP_NUM_THREADS=4` | 42 s | 99.4 ms | 238.8 ms | 467.6 ms |

Reading this honestly: in the first two pairs 4 threads was faster (p50 105 to 130 ms against 123 to 198
ms; p95 176 to 322 ms against 237 to 473 ms), but in the last pair 8 threads was faster (64 ms against
99 ms). The host load changed from run to run, and that is larger than the difference between the two
settings, so **this measurement does not show a reliable effect of `OMP_NUM_THREADS=4` on end-to-end
latency**. What it does show is the size of the improvement over the earlier container numbers: p50 of
about 65 to 200 ms with similarity on, against 2,448 ms measured when the host CPU was saturated, and
start to `/health` of 30 to 43 s against 187 s. The two-orders-of-magnitude gap was the machine load, as
the investigation above concluded. The 4-thread setting stays because it is safe on a 4-core host and
the earlier micro-benchmark favoured it, not because this table proves it. Four runs had no latency
figure because the test client failed to resolve `localhost` for a moment (a network-stack error on the
host); they were not re-run. A clean comparison would need a machine with nothing else open.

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
  model that is trained on the task (Phase 4) or one that reads the sentence in context, not a
  larger general-purpose embedding.

---

## 3. Phase 3: resume category classifier

### What it is, and what it is not

A **trained** model (the first in this project): it reads the whole resume and says which of 43 job fields
it reads like, with the top three and the words that led there. It is a separate, read-only signal
(`predicted_category` in `/analyze`, behind `ML_CLASSIFIER_ENABLED`, off by default). It changes no skill,
score or readiness figure. Its labels are **US job titles from public resume data and do not map one-to-one
to our 14 roles**, and every prediction says so.

### Data

- **ResumeAtlas** (`ahmedheakl/resume-atlas`, revision `3f80ca91`): 13,389 resumes, 43 categories.
- **Licence: MIT**, stated on the dataset card and on the source repository, so academic use is allowed. The
  card is only two links; the provenance comes from the source README: images scraped from Google Images
  (3,015), Bing Images (2,722) and LiveCareer (7,652), converted to text by OCR, and the README itself warns
  the text contains names, phone numbers and e-mail addresses. The MIT statement is the compilers' and does
  not say who holds rights to the underlying resumes, so the raw data is **not committed** and the saved
  model contains only words found in at least 5 resumes. Details in `models/classifier/MODEL_CARD.md`.
- The text is already lowercased with punctuation deleted and stop words removed. Serving applies the same
  cleaning (`clean_text`) to a student's resume, and training and serving share that one function.

### Cleaning and splitting

| Step | Rows |
| --- | --- |
| Downloaded | 13,389 |
| After dropping resumes under 50 words | 13,369 |
| Dropped: same first 100 tokens, different labels (ambiguous) | 396 |
| After keeping one copy of each remaining duplicate | **11,731** |

169 texts in the source carry more than one label (the same resume listed under several searches), so some
categories overlap by construction. Stratified split with seed 42:

| Split | Resumes |
| --- | --- |
| Train | 8,211 |
| Validation | 1,760 |
| Test | 1,760 |

Class distribution: 43 classes, from Education (387) and Electrical Engineering (351) down to Food and
Beverages (140), React Developer (102) and Blockchain (39), a ratio of about 10 to 1. The full per-split
table is in the appendix at the end of this section.

### Three models, compared on the validation split

All three were fitted on the training split. One value of C per model was chosen by macro F1 on the
**validation** split. The test split was not read until the single final scoring below.

| Model | C | Validation accuracy | Validation macro F1 |
| --- | --- | --- | --- |
| TF-IDF + logistic regression | 3 | 0.796 | 0.793 |
| TF-IDF + logistic regression | **10** | 0.804 | **0.803** |
| TF-IDF + logistic regression | 30 | 0.806 | 0.803 |
| TF-IDF + linear SVM | 0.1 | 0.778 | 0.766 |
| TF-IDF + linear SVM | 0.3 | 0.806 | 0.799 |
| TF-IDF + linear SVM | 1 | 0.822 | 0.814 |
| TF-IDF + linear SVM | **3** | 0.824 | **0.817** |
| TF-IDF + linear SVM | 10 | 0.821 | 0.815 |
| MiniLM embeddings + logistic regression | 1 | 0.684 | 0.670 |
| MiniLM embeddings + logistic regression | **10** | 0.705 | **0.702** |
| MiniLM embeddings + logistic regression | 100 | 0.684 | 0.681 |

TF-IDF used 1 to 2 word n-grams, English stop words removed, a word in at least 5 resumes, 60,000 features.
The embedding model embeds up to four 150-word chunks per resume (the first 600 words; the median resume
has 389) with the pinned MiniLM model and averages them. The SVM grid originally stopped at C = 1 and was
extended to 3 and 10 because 1 was the best at the edge; it peaked at 3.

**The winner by validation macro F1 is the linear SVM (C = 3).** The embedding model, the "deep learning
features" option, is the weakest: general-purpose sentence embeddings truncated to the start of a resume
lose the specific vocabulary (tool and job-title words) that separates these categories, which TF-IDF keeps.
A DistilBERT fine-tune is a plausible next step and was **not run** (see below).

### Test result (after the privacy clean-up)

The first version of the model (before the privacy audit) was scored once on this test split. The
privacy clean-up changed the training text, so the model was retrained and the **same** test resumes
were scored again, twice more in total (after the NER-only name removal, then after the name-list
pass). Every choice (model, C, cleaning rules) was made on validation, not on test numbers, but the
test split has now been looked at three times, which is disclosed here. The table shows the final model.

The SVM has no probabilities, so sigmoid calibration was fitted on the **validation** split to produce them;
the numbers below are for the calibrated model as it is deployed.

| Accuracy | Macro F1 | Weighted F1 | Top-3 accuracy |
| --- | --- | --- | --- |
| **0.832** | **0.834** | 0.831 | **0.944** |

| | First version | Final (privacy-cleaned) | Change |
| --- | --- | --- | --- |
| Accuracy | 0.8352 | 0.8324 | -0.003 (5 resumes of 1,760) |
| Macro F1 | 0.8367 | 0.8341 | -0.003 |
| Top-3 accuracy | 0.9449 | 0.9437 | -0.001 |
| Expected calibration error | 0.103 | 0.099 | -0.004 |

The drop is within the noise of a 1,760-resume test set (one standard error is about 0.9 points), so
removing personal strings cost essentially no accuracy. The confusion matrix PNG and
`ml/classifier/results/test_report.json` are for the final model; the list of most common confusions and
the strongest and weakest classes below were read from the first version and are close but not identical.

For scale, always guessing the biggest class would score about 3% and random guessing 2%. Calibration: mean
confidence 0.73 against accuracy 0.832 (expected calibration error 0.099), so the model is under-confident.

![Confusion matrix on the test split](images/phase3_confusion_matrix.png)

The matrix shows each true category's share predicted as each category. Errors sit between neighbouring
fields, not at random:

| Most common confusion (true to predicted) | Count (of 1,760) |
| --- | --- |
| Arts to Education | 5 |
| Finance to Accountant | 4 |
| Management to Banking | 4 |
| Management to Accountant | 4 |
| Digital Media to Designing | 4 |
| Accountant to Finance | 3 |
| Sales to Apparel | 3 |
| SAP Developer to Consultant | 3 |

**Strongest** classes: DevOps (F1 0.99), Mechanical Engineer (0.96), Python Developer (0.94), Public
Relations (0.94), React Developer (0.93). **Weakest**: Management (0.42), BPO (0.68), Arts (0.69), Designing
(0.70), Consultant (0.71). The weak ones are broad or overlapping labels; the strong ones have distinctive
vocabulary. The per-class table is in the appendix.

### Privacy audit of the vocabulary

The model stores a vocabulary of 60,000 words and word pairs. The source resumes are real people's
documents (the dataset README warns they contain names, phone numbers and e-mail addresses), so the
vocabulary was audited and the training text cleaned.

**Before cleaning**, 1,060 of the 60,000 vocabulary entries matched a personal-string pattern: 914 with a
token of 5 or more digits, 131 site fragments (`...com`), 22 links, 22 profile links and 3 mail providers.
About 55% of the training resumes also contain template boilerplate (a sample name and address such as
"jessica claire, 100 montgomery street"), which the model had learned as vocabulary.

**Cleaning** (`app/pipeline/category.py`, `clean_text`, used for training and for every request, so serving
sees the same text as training): lowercase; drop links and e-mail addresses; delete punctuation; drop phone
numbers, any token with more than 4 digits, mail providers, site fragments and profile links; drop street
and address patterns (street words, PO box, suite and unit numbers).

**Names**, removed at training time only (nothing below is shipped and the lists are not committed):

1. A pre-trained spaCy NER pass (`en_core_web_sm`) tags PERSON tokens. A token is removed everywhere when at
   least half of its occurrences were tagged (and at least 3): 1,121 tokens.
2. Two public name lists: US first names (baby-names counts, hadley/data-baby-names) and the US Census 2010
   surname file. A listed name is removed unless it is part of a skill name or alias, an English stop word,
   shorter than 3 letters, or present in 0.5% or more of all resumes (so common words that are also
   surnames, such as "manager", survive): 7,909 further tokens.

In total 9,030 name tokens were removed. The training text went from 5,499,535 to 5,279,444 words (-4.0%,
including the other removals). The split is unchanged: the same resumes are in train, validation and test
(checked by comparing label sequences with the first version).

**After cleaning**, all pattern checks find 0 hits in the 60,000 entries (e-mail, link, site fragment, mail
provider, profile link, any word with 5+ digits). `tests/test_category.py` loads the saved model and fails if
any entry matches those patterns, so a retrain that reintroduces them cannot be committed unnoticed.

**Manual spot-check** of 200 random vocabulary entries (seed 42, made from the final model, listed in
`ml/classifier/results/vocabulary_sample_200.txt`). Nothing personal was found: no names of people, e-mail
addresses, phone numbers, digit strings or street addresses. The sample does contain places and
institutions (`bogota`, `new zealand`, `new hampshire`, `eastern michigan`, `brenau university`,
`university dallas`, `art institute`, `tx managed`, `india city`) and ordinary resume phrases. These are
not personal data about a person but are listed for completeness.

**What is still not guaranteed.** Name removal is statistical. A scan of the final vocabulary against the
public lists still finds 658 listed words. The sampled ones are almost all common English words that are
also names (`cover`, `summer`, `box`, `river`, `bank`, `young`, `bell`), plus a few that are real first names
or surnames but also name a place or thing (`foster`, `morgan`, `jasmine`, `max`, `ada`, `diego`). An NER
screen of the final vocabulary ("Contact: <entry>") flags 3,112 of 60,000 entries, but it is very noisy on
resume words (capitalised nouns, tools, places), so it is a screen, not a count of names. A name that is
not on a public list and was never tagged by NER can remain, and the vocabulary was not checked entry by
entry beyond the 200-entry sample. Name removal also deletes some real words and tool names that look like
names; the reported metrics already include that effect.

**Not stored.** The raw dataset, the cleaned splits and the removed-names list are under
`ml/classifier/data/` (git-ignored), so they are not in the repository or the Docker image. The model file
holds only the vocabulary and the weights.

### Explainability

The classifier is linear, so each prediction can be explained exactly: a word's contribution is its weight
for the predicted class times its TF-IDF value in this resume, and the eight largest positive contributions
are returned as `top_words`. Real examples from the test split (the true label was predicted in each):

| Predicted (probability) | Words that pushed toward it |
| --- | --- |
| Health and Fitness (0.92) | fitness, exercise, health fitness, health, classes, group fitness, wellness, trainer |
| Information Technology (0.76) | information technology, technology, information, technology technician, network, hardware, security, users |
| SQL Developer (0.89) | sql, sql server, bi developer, ssis, server bi, developer, experience sql, stored procedures |
| Agriculture (0.87) | agriculture, crops, harvested, machinery, harvesting, worker, hand, acres |

The words explain the SVM's score, not the calibrated probability. (For the embedding model the planned
explanation was the resume sentences closest to the class centroid; it was not built because that model
did not win.)

### How it behaves on our own resumes

An informational run on the 55 synthetic resumes of the evaluation and development sets, which were never
used to train or tune the classifier (`ml/classifier/synthetic_check.py`, top-1 prediction):

| Branch | Predictions |
| --- | --- |
| Civil (8) | Civil Engineer 8 |
| Mechanical (8) | Mechanical Engineer 6, Operations Manager 1, Automobile 1 |
| EEE (8) | Electrical Engineering 6, Civil Engineer 1, Python Developer 1 |
| ECE (8) | Electrical Engineering 4, Python Developer 2, Digital Media 1, Testing 1 |
| CSE / IT (14) | Data Science 3, Java Developer 2, Python Developer 2, DevOps 1, Testing 1, Management 1, others |
| Non-technical (9) | spread across Digital Media, Human Resources, Public Relations, Business Analyst, Accountant, Education |

It carries over well for the engineering branches with a clear counterpart, and it has nothing like "software
engineer" or "front-end" to say for CSE/IT, so those spread over developer categories. This is a sanity
check on 55 synthetic resumes written by one author, not an accuracy.

### Cost

Prediction takes about 7 ms per resume in process (the model file is 17.0 MB, loaded once at startup). The
first version took 139 ms because it rebuilt the 60,000-word feature-name array on every call; it is cached
now. The image gains scikit-learn and SciPy (see "Docker image" below).

### Docker image

| Measure | Phase 2 image | With the classifier |
| --- | --- | --- |
| Image size | 2,242 MB | **2,277 MB** (+35 MB: scikit-learn, SciPy and the 17 MB model; still under the 2.5 GB limit) |
| Build time (cold, this machine) | about 12.5 min | 7.5 min (cached layers) |
| Start to `/health`, classifier on, similarity off | n/a | 20.5 s |
| `/analyze` over HTTP in the container, p50 / max | n/a | 20 ms / 29 ms (15 calls) |

Checked in the real container: a backend Java resume came back as Java Developer (0.79) with `java`,
`spring`, `hibernate`, `boot`, `spring boot`, `junit`, `maven` as the words behind it, and the container log
held no resume text. The container figures come from a machine that was less loaded than during the
Phase 2 container run, so they are not comparable with those.

### Limitations

- **Labels are not our roles.** They are US job titles ("Apparel", "BPO", "Advocate" and others) and several
  overlap (Accountant, Finance, Banking, Management). The prediction is a hint, not a recommendation.
- **A different population.** Mostly US, OCR'd, professional resumes. Student resumes from Indian engineering
  colleges are shorter and worded differently, and it has not been tested on real ones.
- **Noisy ground truth.** The same resume sits under several categories in the source, so a 100% score is not
  possible and the test accuracy of 0.832 already includes some label noise. Strict de-duplication makes
  the figure lower, and more honest, than one measured on a split with near-duplicates in both halves.
- **Data provenance.** Scraped real resumes with personal information; see the model card.
- **Format drift.** It expects punctuation-free, lowercase text. Tables and symbols in a pasted resume are
  cleaned the same way, but unusual layouts may drift from what it saw in training.
- **Under-confident probabilities** (above), and no prediction for resumes under 30 words.

### Optional: DistilBERT on Colab (not run; do it yourself later)

`ml/classifier/colab_distilbert.py` fine-tunes `distilbert-base-uncased` (a pre-trained transformer, 66
million parameters) on **the same cleaned splits** the local models use, so the result is directly
comparable. **It has not been run and was written without being executed**, so expect to fix small things.
Nothing in the service depends on it. Plan for about an hour in total.

**Before you start.** You need a Google account and the repository reachable from Colab (a public GitHub
URL, or upload the `apps/ai-service` folder to Google Drive). The dataset is downloaded inside Colab from
Hugging Face; do not upload the ResumeAtlas files anywhere else.

**Steps**

1. Open <https://colab.research.google.com> and choose **New notebook**.
2. Menu **Runtime, Change runtime type**, pick **T4 GPU**, then **Save**. (Without a GPU, training takes
   many hours.)
3. Cell 1, get the code:
   ```
   !git clone <your repository url> placewise
   %cd placewise/apps/ai-service
   ```
4. Cell 2, install what the script needs (Colab already has torch, numpy, pandas and pydantic):
   ```
   !pip install -q transformers accelerate scikit-learn huggingface_hub "spacy>=3.8"
   !python -m spacy download en_core_web_sm
   ```
5. Cell 3, rebuild the identical splits. This downloads the dataset, applies the same privacy cleaning
   (regular expressions plus the name-removal pass) and the same seed-42 split. Expect 10 to 20 minutes:
   ```
   !PYTHONPATH=. python -m ml.classifier.prepare
   ```
   Check the printed counts: train 8,211, validation 1,760, test 1,760, and
   `same resumes in each split as the first version` should say `no earlier files` (it is a fresh machine).
   If the counts differ, stop: the comparison would not be fair.
6. Cell 4, train. Four epochs at length 512 take roughly 20 to 40 minutes on a T4. The best epoch is
   picked by validation macro F1, and the test split is scored once at the end:
   ```
   !PYTHONPATH=. python ml/classifier/colab_distilbert.py
   ```
   If it stops with `CUDA out of memory`, open the script, change `per_device_train_batch_size=16` to `8`,
   and run it again. If the session disconnects, reconnect and start from cell 3 (free Colab sessions end
   after a few hours or when idle, so keep the tab open).
7. Cell 5, download the result:
   ```
   from google.colab import files
   files.download("ml/classifier/distilbert_results.json")
   ```
8. Back in the repository, save the file as `apps/ai-service/ml/classifier/results/distilbert_results.json`
   and add its `validation` and `test` numbers to the comparison tables above (accuracy, macro F1,
   weighted F1). Compare with the SVM's test numbers; the only fair comparison is test against test.
9. Close the Colab notebook and choose **Runtime, Disconnect and delete runtime**, so the dataset copy
   is removed from Google's machine.

**If it wins.** Serving it would need `transformers` and torch in the image and a larger model file
(about 270 MB, so Git LFS), and it would be slower than the 7 ms TF-IDF model. Do not adopt it without
discussing that first; a gain of a few points of macro F1 may not justify it.

### Reproduce

```sh
cd apps/ai-service
uv run --group ml python -m ml.classifier.prepare          # download, clean, de-duplicate, split
uv run --group ml python -m ml.classifier.train tfidf      # TF-IDF + LR and SVM, validation scores
uv run --group ml python -m ml.classifier.train embedding  # MiniLM embeddings + LR, validation scores
uv run --group ml python -m ml.classifier.final            # pick on validation, score test once, save
uv run python -m ml.classifier.synthetic_check             # predictions on our own 55 resumes
```

`final.py` refuses to run twice (the test result file is the record).

### Appendix: class distribution and per-class test results

| Category | Train | Validation | Test | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- |
| Accountant | 233 | 50 | 50 | 0.79 | 0.90 | 0.84 |
| Advocate | 194 | 42 | 41 | 0.77 | 0.90 | 0.83 |
| Agriculture | 154 | 33 | 33 | 0.84 | 0.82 | 0.83 |
| Apparel | 216 | 46 | 46 | 0.86 | 0.93 | 0.90 |
| Architecture | 208 | 45 | 44 | 0.85 | 0.77 | 0.81 |
| Arts | 174 | 37 | 37 | 0.77 | 0.62 | 0.69 |
| Automobile | 207 | 45 | 44 | 0.78 | 0.82 | 0.80 |
| Aviation | 226 | 48 | 49 | 0.83 | 0.90 | 0.86 |
| BPO | 137 | 29 | 29 | 0.70 | 0.66 | 0.68 |
| Banking | 202 | 44 | 43 | 0.86 | 0.88 | 0.87 |
| Blockchain | 27 | 6 | 6 | 1.00 | 0.67 | 0.80 |
| Building and Construction | 232 | 50 | 49 | 0.77 | 0.84 | 0.80 |
| Business Analyst | 216 | 46 | 47 | 0.83 | 0.96 | 0.89 |
| Civil Engineer | 213 | 45 | 46 | 0.82 | 0.87 | 0.84 |
| Consultant | 236 | 51 | 50 | 0.71 | 0.70 | 0.71 |
| Data Science | 186 | 40 | 39 | 0.79 | 0.79 | 0.79 |
| Database | 142 | 30 | 31 | 0.95 | 0.68 | 0.79 |
| Designing | 164 | 35 | 35 | 0.74 | 0.66 | 0.70 |
| DevOps | 164 | 35 | 35 | 0.97 | 1.00 | 0.99 |
| Digital Media | 234 | 51 | 50 | 0.89 | 0.78 | 0.83 |
| DotNet Developer | 185 | 40 | 39 | 0.94 | 0.82 | 0.88 |
| ETL Developer | 160 | 35 | 34 | 0.87 | 0.97 | 0.92 |
| Education | 271 | 58 | 58 | 0.73 | 0.83 | 0.77 |
| Electrical Engineering | 246 | 52 | 53 | 0.90 | 0.87 | 0.88 |
| Finance | 227 | 48 | 49 | 0.82 | 0.82 | 0.82 |
| Food and Beverages | 98 | 21 | 21 | 1.00 | 0.81 | 0.89 |
| Health and Fitness | 205 | 44 | 44 | 0.95 | 0.91 | 0.93 |
| Human Resources | 209 | 45 | 45 | 0.83 | 0.89 | 0.86 |
| Information Technology | 175 | 38 | 37 | 0.82 | 0.86 | 0.84 |
| Java Developer | 200 | 43 | 42 | 0.95 | 0.90 | 0.93 |
| Management | 221 | 47 | 48 | 0.47 | 0.38 | 0.42 |
| Mechanical Engineer | 232 | 49 | 50 | 0.98 | 0.94 | 0.96 |
| Network Security Engineer | 211 | 45 | 46 | 0.90 | 0.96 | 0.93 |
| Operations Manager | 225 | 49 | 48 | 0.83 | 0.92 | 0.87 |
| PMO | 167 | 36 | 36 | 0.89 | 0.94 | 0.92 |
| Public Relations | 213 | 45 | 46 | 0.92 | 0.96 | 0.94 |
| Python Developer | 114 | 24 | 25 | 1.00 | 0.88 | 0.94 |
| React Developer | 71 | 15 | 16 | 1.00 | 0.88 | 0.93 |
| SAP Developer | 195 | 42 | 42 | 0.94 | 0.81 | 0.87 |
| SQL Developer | 171 | 37 | 36 | 0.94 | 0.92 | 0.93 |
| Sales | 239 | 51 | 52 | 0.69 | 0.77 | 0.73 |
| Testing | 220 | 47 | 48 | 0.81 | 0.79 | 0.80 |
| Web Designing | 191 | 41 | 41 | 0.76 | 0.78 | 0.77 |

## 4. Phase 4: skill NER trained by weak supervision

### What was built

A spaCy `tok2vec + ner` pipeline (CPU, 96-wide hash embeddings, 4-layer window encoder, about 7 MB) trained
to mark `SKILL` entities in resume text. The training labels were not written by hand. They came from the
rule engine's own skill dictionary applied to ResumeAtlas text ("weak supervision"). Code: `app/pipeline/ner.py`
(serving), `ml/ner/` (training), flag `ML_NER_ENABLED` (default off, also off in `docker-compose.yml`).
Model card: `apps/ai-service/models/ner/MODEL_CARD.md`.

How it plugs in, with the same rules as every other layer: what the model finds that the rules did not is
an `ner_suggestions` entry (taxonomy skill, the words marked, the sentence, confidence, `via` exact or fuzzy)
that counts toward no score until the student confirms it. A phrase the model marks that matches nothing in
the taxonomy is a `skill_candidates` entry for the team to review. It is never scored.

### Privacy: the same preprocessing as the classifier

No new data was downloaded. Training reads the ResumeAtlas text that `ml.classifier.prepare` has already
cleaned (links, e-mail addresses, phone numbers, tokens with 5 or more digits, addresses, and 9,030 name
tokens removed; see section 3, "Privacy audit"). The training files (`ml/ner/data/`) are git-ignored. What is
committed is the trained model (7 MB), the config, the scripts, counts, and a 100-span hand-check sample
with every digit replaced by `#` and every word that spaCy tags as a person, place or facility replaced by a
placeholder. Organisation names are not masked in that sample (skill lists trigger the tag constantly).

One thing the audit of the saved model found: spaCy writes every string it saw in training into the model
(77,153 here, including fragments such as `adminexamplecomau` from e-mail addresses) and records the training
file paths of the machine it ran on. Neither is needed to run the model, whose embeddings are hashes of each
word. `ml/ner/train.py` therefore empties the string table and rewrites the paths after training; hits on the
40 held-out resumes are identical with and without the strings, and `tests/test_ner.py` fails if the table
grows back.

### Weak labels

| | Train | Dev |
| --- | --- | --- |
| Resumes | 8,211 | 600 (a sample of the ResumeAtlas validation split) |
| Words | 3,710,636 | 268,220 |
| 50-word windows kept | 55,474 (47,896 contain a skill) | 4,071 (3,560) |
| SKILL entities | 145,378 | 11,756 |
| Distinct taxonomy skills labelled | 430 of 453 | 324 |

Method (`ml/ner/weak_labels.py`): every word sequence equal to a skill name or alias (lowercased, punctuation
deleted, the same view the model sees at serving time) becomes an entity; longest match wins. Names that the
rule engine only accepts in some contexts ("react", "go", "r", "excel") cannot be judged in lowercase text,
so their words are marked as **missing** and the model learns nothing from them (3,706 such spans). Windows
with no skill are kept with probability 0.25. Seed 42.

**Label noise, hand-checked.** 100 random weak-labelled spans (seed 42) were read in context
(`ml/ner/results/hand_check.json`, redacted). **88 were correct, 12 were not**: five job titles ("site
engineer", "business analyst" twice, "accounting assistant", "customer service representative"), two degree
fields, "ERP consultants", "financial statements", "loan documentation", "bed rails" matched as the Rails
framework, and a hobby. So the labels are about 88% precise (a 95% interval of roughly 80 to 94% on 100
spans). The other kind of noise, a real skill that is not in the taxonomy and so is labelled "not a skill",
was not measured; in the 100 contexts many neighbouring skill words were unlabelled.

### Training

`spacy train` with the committed `ml/ner/config.cfg`: seed 42, dropout 0.1, batches of 100 to 1,000 words,
6,000 steps (about 1.5 passes over the data), evaluated every 250 steps on the dev split.

![Training loss and dev scores](images/phase4_training_curve.png)

Dev score against the weak labels at the end: **F1 98.98, precision 98.95, recall 99.02**. That number says
the model learned its labels, not that it finds skills: the labels are the dictionary, so a model that
reproduces the dictionary scores near 100. The curve is `ml/ner/results/training_curve.json`; there are 25
evaluation points, F1 63 at step 250, 78 at step 500, 85 at step 750.

### Thresholds (development set only)

Two settings: the minimum entity confidence and the fuzzy-mapping threshold (how close a marked phrase must
be to a skill name to be mapped to it; 100 means exact only). The grid of 7 confidences by 4 fuzzy
thresholds was scored as rules + NER on `ml/dev`. **All 28 settings gave the same result: F1 0.8804,
identical to the rules alone**, because on the development resumes the model found nothing the rules had
missed. With nothing to separate the settings, the rule written in `ml/ner/tune.py` picked the most
conservative one: confidence 0.9, exact mapping only. Confidences are not informative anyway: the model
reports 1.0 on almost everything it marks, since it was trained to reproduce a dictionary.

### Result on the held-out evaluation set (`ml/eval`, never tuned on)

| Configuration | Precision | Recall | F1 | Recall, plainly named | Recall, paraphrased or misspelt |
| --- | --- | --- | --- | --- | --- |
| Rules only | 0.977 | 0.865 | 0.917 | 0.963 | 0.532 |
| NER only | 0.977 | 0.723 | 0.831 | 0.828 | 0.367 |
| Rules + NER | 0.977 | 0.867 | **0.919** | 0.966 | 0.532 |
| Rules + semantic suggestions + NER | 0.941 | 0.876 | 0.907 | 0.970 | 0.557 |

(NER and semantic suggestions counted as if the student confirmed every one: the best case for recall,
the worst case for precision.) Rules + NER per branch: CSE/IT F1 0.910 (rules 0.904); the other five
branches are identical to the rules.

What this says:

- **Adding NER to the rules gains one true skill (AWS Lambda, in the serverless cloud resume) and no false
  positive.** Recall goes from 0.865 to 0.867 and F1 from 0.917 to 0.919. One skill in 347 is within noise.
  Paraphrase recall does not move (0.532): the model did not recover a single misspelt or paraphrased skill
  beyond that one. **Not adopted as a skill finder.** It stays behind its flag.
- **NER alone is worse than the rules** (recall 0.723): it misses 50 skills the rules find. The biggest
  groups are context-dependent names that were labelled "missing" (Microsoft Excel 6, C 3, React, Express),
  and engineering terms (STM32, ESP32, ModelSim, Cadence Virtuoso, SystemVerilog, KiCad, MQTT, CMOS design,
  signals and systems). ResumeAtlas is mostly business and software resumes, so the model has barely seen
  electronics or civil vocabulary.
- **Why it cannot beat its teacher by much.** Its labels are the rules' own dictionary matches, so what it
  learns to mark is mostly what the dictionary would mark. Context could let it generalise to a skill that
  is not in the dictionary, but that is exactly what the labels train it to call "not a skill".

### New skill candidates (for the team, never scored)

Run over 800 ResumeAtlas validation resumes: 475 distinct phrases (665 mentions) were marked that match no
taxonomy name or alias. The 60 most frequent were reviewed by hand
(`ml/ner/candidates.json`):

| Review | Count | Examples |
| --- | --- | --- |
| Extends an existing skill (SAP modules, ASP.NET) | 14 | SAP PM, SAP ABAP, SAP SD, SAP BI, SAP SuccessFactors, core MVC |
| Alias of an existing skill | 5 | "python language", "oops principles", "interpersonal abilities" |
| Plausible new skill | 6 | vulnerability management, process engineering, structural drawings, time series, construction inspection, cloud platform |
| Not a skill | 32 | an employer name, generic work phrases ("sap consultant", "project engagement") |
| Dataset artefact | 3 | in some resumes the source text replaces "r" with "claire" ("version claireontrol") |

This is the most useful output of the layer: a short list of aliases and SAP modules the taxonomy lacks.
Nothing was added to the taxonomy; that is a decision for the team.

### Cost

| Measure | Value |
| --- | --- |
| Model file | 7.1 MB, so the image grows by about 7 MB |
| `/analyze` over HTTP, host, no Docker, other layers off | p50 12.1 ms, p95 17.1 ms with the layer off; **p50 31.5 ms, p95 49.0 ms** with it on |
| In-process per resume, evaluation set | rules 10 ms, rules + NER 42 ms, rules + semantic + NER 141 ms |
| Start to `/health`, host | 11 s off, 12 s on |
| Docker image | 2,182 MB with the NER model (2,171 MB without; under the 2.5 GB limit) |
| In the container, `OMP_NUM_THREADS=4`, similarity, classifier and NER all on | start to `/health` 40 s; `/analyze` p50 98 ms, p95 152 ms, slowest 181 ms (browser, editor and game client open on the host, so not an idle-machine figure) |

### Limitations

- A negative result for skill finding on this evaluation set: one extra skill in 347.
- The labels are the dictionary, so the model inherits its coverage and about 12% label noise; the dev F1
  of 99 measures agreement with the dictionary, not accuracy.
- Training text is US resumes, mostly business and software. It is weak on electronics, power and civil
  terms, which are most of what the other branches need.
- The text view (lowercase, punctuation deleted) drops capitalisation and symbols, so "C++", "C#", "R" and
  list structure are invisible to it; the model cannot tell "Rails" from "rails".
- Confidence is not calibrated: 1.0 on nearly everything. The minimum-confidence threshold does nothing
  useful, which is why the development sweep was flat.
- The evaluation set is small (347 skills), written by one author, and synthetic.

### Reproduce

```
cd apps/ai-service
uv run --group ml python -m ml.classifier.prepare   # cleaned text (see section 3)
uv run --group ml python -m ml.ner.weak_labels      # weak labels -> ml/ner/data/*.spacy
uv run --group ml python -m ml.ner.train            # trains, saves models/ner/model-best and the curves
uv run --group ml python -m ml.ner.tune             # thresholds, on ml/dev only
uv run --group ml python -m ml.eval.evaluate --engine rules+ner   # also: ner, rules+semantic+ner
uv run --group ml python -m ml.ner.candidates       # raw candidate counts (not committed)
```

---

## 5. Final comparison

### Architecture of the hybrid pipeline

```mermaid
flowchart TD
    A[Student pastes resume text] --> B[Spring API: validate, owner check, store]
    B --> C[ai-service /analyze]
    C --> R[Rule engine: normalize, sections, fields, skills, evidence, role scores, quality, suggestions]
    R --> S[(Scores and skills: source of truth)]
    C -. ML_SEMANTIC_SIMILARITY_ENABLED, on .-> E[Pre-trained MiniLM embeddings: role fit, JD similarity, best sentence]
    C -. ML_CLASSIFIER_ENABLED, on in compose .-> K[Trained TF-IDF + SVM: category top 3 + words]
    C -. ML_SEMANTIC_ENABLED, off .-> X[Semantic skill suggestions]
    C -. ML_NER_ENABLED, off .-> N[Trained spaCy NER: suggestions + new skill candidates]
    E --> O[Extra fields next to the scores]
    K --> O
    X -. confirm to count .-> O
    N -. confirm to count .-> O
    S --> B
    O --> B
    B --> D[(resume_analysis JSONB)]
    D --> W[Web: report, AI insights tab, job match]
    L[LLM layer: not built] -.-> C
```

Solid lines are in use; dotted lines are behind a flag, and the LLM box is future work. Nothing from an ML
layer feeds a score. An AI suggestion would count only after the student confirms it through the existing skill
edit flow, and those layers are off.

### Skill extraction on the held-out set (`ml/eval`, 40 resumes, 347 skills)

| Configuration | Precision | Recall | F1 | Recall, plain | Recall, paraphrased | Cost (host, `/analyze` p50) |
| --- | --- | --- | --- | --- | --- | --- |
| **Rules v1.0** (taxonomy 453) | 0.977 | 0.865 | **0.917** | 0.963 | 0.532 | 6.8 ms |
| Rules v1.1 (taxonomy 457) | 0.977 | 0.865 | 0.917 | 0.963 | 0.532 | about 7 to 12 ms |
| Rules v1.2 (profile-link fix) | 0.980 | 0.865 | 0.919 | 0.963 | 0.532 | 5.4 ms in process |
| **Rules v1.3** (non-technical skills, shipped, strict) | 0.965 | 0.865 | **0.912** | 0.963 | 0.532 | 27.5 ms in process (machine busy) |
| Rules + semantic suggestions (MiniLM) | 0.941 | 0.873 | 0.906 | 0.966 | 0.557 | 95.5 ms |
| NER only | 0.977 | 0.723 | 0.831 | 0.828 | 0.367 | not measured alone |
| Rules + NER | 0.977 | 0.867 | **0.919** | 0.966 | 0.532 | 31.5 ms |
| Rules + semantic + NER | 0.941 | 0.876 | 0.907 | 0.970 | 0.557 | in process 141 ms |
| bge-small / e5-small as the semantic model | not better than the rules; see section 2b | | | | | |

Suggestions are counted as if the student confirmed all of them (best case for recall, worst for precision). Latency figures come from separate runs on a shared laptop and are indicative only; they are not a like-for-like benchmark. Where a row says "in process", it was measured per resume in Python rather than over HTTP.

### Other layers

| Layer | Result | Where |
| --- | --- | --- |
| Category classifier | Test accuracy 0.832, macro F1 0.834, per-class table in the appendix of section 3, top-3 accuracy 0.944, calibration error 0.099; confusion matrix `docs/images/phase3_confusion_matrix.png` | section 3 |
| Classifier on our synthetic resumes | Civil resumes all predicted Civil Engineer; EEE and Mechanical mostly match; CSE/IT spreads over developer categories | section 3 |
| NER label quality | 88 of 100 hand-checked weak labels correct | section 4 |
| NER new skill candidates | 475 distinct unmapped phrases over 800 resumes; the top 60 were reviewed by hand; the reviewed gaps became 4 new skills and 25 aliases in taxonomy 1.1.0, the rest are not skills or were refused by data validation | section 4, `ml/ner/candidates.json` |
| LLM | not built: no pass rate or cost to report | section 7 |

### Container cost (all layers except the two negative ones off or on as noted)

| Measure | Value |
| --- | --- |
| Image size | rules only 659 MB; with semantic similarity 2,242 MB; + classifier 2,277 MB; + NER model 2,182 MB in the later build (image layers changed between builds); limit set at 2.5 GB |
| Start to `/health` in the container | 40 s with similarity, classifier and NER on (`OMP_NUM_THREADS=4`) |
| `/analyze` p50 / p95 in the container, all on | 98 ms / 152 ms (host not idle) |
| API timeout to the analyzer | 10 s with all ML flags off, `AI_SERVICE_TIMEOUT` 20 s when any ML flag is on (docker-compose default) |

## 6. Phase 6: product integration

What a student sees on `/s/resume/:id`, with no layer able to change a score:

- **AI insights tab.** The predicted field with its top three confidence bars and the words that pushed toward it, with a note that its labels are US job titles that do not map to PlaceWise roles. A table of every target role with the rule readiness beside the meaning-level fit and a tooltip explaining the difference. A plain-language note on how the layers work.
- **Score header.** Each role card shows "Meaning-level fit" under the verdict when the layer was on for that analysis.
- **Job match.** The whole-resume similarity to the job description, and under every requirement the closest sentence in the resume with its similarity, shown beside the match percentage and not inside it.
- **Backwards compatible.** Analyses saved before the layers existed simply have no such fields; the tab shows a designed empty state and the rest of the report is unchanged. The Spring API stores the new fields in `resume_analysis.result` and passes the resume text to the matcher.
- **Screenshots** (1280 px and 375 px, light): `docs/screenshots/ml/ml-ai-insights-*.png` and `ml-jd-match-*.png`.
- **Not shown on purpose.** Semantic and NER skill suggestions (both off), and the new-skill candidates (kept in `ml/ner/candidates.json` for the team only).
- Checked in the real stack: login, analyze, the tab values (the full-stack sample resume, built on React, Node.js and MongoDB, read as "React Developer" at 43 percent, with "Web Designing" and "Python Developer" at 10 percent each: a low-confidence, rough signal, as the note says), the job match with similarity 0.62, axe accessibility with no violations and no horizontal scroll at 375 px and 1280 px (light). That run also found and fixed two accessibility problems in earlier report screens (a scroll area that could not take keyboard focus, and chip colours below 4.5:1).

## 7. Limitations, negative results and next steps

### Negative results (kept, not hidden)

1. **Semantic skill suggestions** (sections 2 and 2b). With MiniLM, bge-small and e5-small the layer lowered F1 on the held-out set. General-purpose embeddings rank neighbouring tools as similar, and no threshold separates "names the skill" from "names something next to it".
2. **Skill NER** (section 4). Trained on weak labels from the rule dictionary, it can only learn what the dictionary already says. Rules + NER found one extra skill in 347 and no paraphrases; alone it is worse than the rules.
3. **Embedding classifier** (section 3). MiniLM features with logistic regression scored 0.702 macro F1 on validation against 0.817 for the TF-IDF SVM and were not used.

### Limitations

- **The evaluation set is synthetic and single-author.** 40 resumes and 15 development resumes were written by one person, who also wrote the engine and the taxonomy. The 0.917 is fairer than the 1.0 on the old fixtures but it is not an accuracy figure for real students. Per-branch numbers rest on 6 to 10 resumes each and are only indicative.
- **Public training data differs from our users.** ResumeAtlas is mostly US business and software resumes. The classifier and the NER model are weak on electronics, power, civil and mechanical vocabulary.
- **Category labels do not map to our roles.** The 43 labels are US job titles; the predicted field is a rough signal and is labelled as such.
- **Privacy of the classifier vocabulary is reduced, not guaranteed.** Emails, links, phones, long digit strings and address patterns are stripped, and 9,030 name tokens were removed. 658 listed names that are also ordinary words remain, and a name on no list that name recognition missed could still be present. Raw data is not stored in the repo or the image (section 3).
- **Measurements are noisy.** Latency and image figures come from one shared laptop with other programs running; the Docker numbers vary by a large factor with machine load.
- **Coverage is the taxonomy.** A skill outside the 457 cannot be reported; the NER candidate list is the intended way to grow it, reviewed by a person.

### Next steps

1. **Evaluate on real student resumes, with consent**, labelled by a second person who did not write the engine. This is the single most valuable next piece of work.
2. **Check the career advisor on real resumes**: how often a person finds its top role sensible, using the hand-review table in section 8.
3. Grow the taxonomy from reviewed NER candidates, then re-run the held-out comparison.
4. Retrain the classifier on resumes from our own branches, with consent, so that its labels can map to our roles.

---

## 8. AI career advisor (Gemini)

*Added after the phases above. It is a generative layer, so it is described separately.*

### What it is

For one analysis, a Gemini Flash model suggests up to five roles the student could aim for, each with
two or three reasons, the two most useful skills to build, and a fit level (strong, possible,
stretch). It is **type: generative AI, used as a writer**. It does not score, and it does not change the
skills, the readiness or the quality score, which stay with the rule engine.

There is no fine-tuning. The model is grounded in the analyzer's own output: the request carries the
skills that count (id, name, strength, applied or listed, and up to two evidence sentences each), the
sections found, the rule readiness for each role, the classifier's top categories and the list of
catalogue roles. The resume text is never sent. E-mail addresses, phone numbers and links are removed
from the evidence sentences first (`scrub` in `app/llm/advisor.py`). A person's name can still appear
inside a sentence if the resume names one there.

| Part | Where |
| --- | --- |
| Provider interface and the Gemini adapter (`google-genai`, structured JSON output from a Pydantic schema) | `apps/ai-service/app/llm/provider.py` |
| Prompt, request preparation, checks | `apps/ai-service/app/llm/advisor.py` |
| Endpoint `POST /recommend-roles`, `llm_enabled` in `GET /health` | `apps/ai-service/app/main.py` |
| Cache per analysis, 20 requests per student per day, owner check | `apps/api/.../resume/RoleAdviceService.java`, migration `V8__role_advice.sql` |
| Card on the analysis page | `apps/web/src/features/resume/report/RoleAdviceCard.tsx` |
| Evaluation script (dev set only) | `apps/ai-service/ml/advisor/evaluate.py` |

Settings: `LLM_ENABLED` (off in code; docker-compose turns it on when `GEMINI_API_KEY` is set),
`GEMINI_API_KEY` (environment only), `GEMINI_MODEL` (default `gemini-3.8-flash`, a stable, non-preview
Flash model according to the Gemini model list when this was written).

### How a bad answer is stopped

Every answer is checked in code against what was sent, and anything that fails is dropped and counted:

1. each reason cites skill ids, and every id must be one of the skills sent;
2. each reason's quotation must be a word-for-word piece (at least 8 characters) of an evidence
   sentence of **a skill that reason cites**;
3. the role's catalogue id must be a real role id, or `outside_catalogue`;
4. two or three reasons per role; a second recommendation for the same catalogue role is dropped;
5. at most five roles are shown;
6. **evidence quality:** only sentences from the projects, experience, skills, education and
   certifications sections are shown to the model, so a summary or objective ("eager to learn X")
   can never support a reason, and a reason citing a skill with no such sentence is dropped;
7. **applied evidence:** each recommendation needs a cited skill graded "applied", or a quotation
   that states a figure (a number); otherwise it is dropped. "States a figure" means the quotation
   contains a digit, which is a rough stand-in for a concrete achievement;
8. **the fit level may not exceed what the rule engine allows**, and the code lowers it (and records
   the level the model asked for, shown to the student as "Lowered from ...") when it does. For a
   catalogue role: readiness 60 or more allows "strong", 35 to 59 "possible", below 35 "stretch". A
   role outside the catalogue, or one that was not scored in this analysis, is capped at
   "possible" unless at least three cited skills are graded "applied".

A recommendation that fails 1 to 7 is dropped whole, not repaired. A fit level that fails 8 is
lowered, and the recommendation is kept. If the key is missing, the
quota is used up or the provider fails, the endpoint returns no recommendations and a status, and the
page works as before. Roles outside the catalogue are shown as "Suggested by AI, not scored". The
checks verify that the text is grounded in the analysis. They do not verify that a recommendation is
wise, which is why the evaluation below includes a human review.

### Privacy

On Gemini's free tier, Google may use requests to improve its products. That is why only the
structured, de-identified analysis is sent and never the resume text, and why a paid key is the
better choice for real student data. Prompts and responses are never logged; a failure logs only its
kind (`rate_limited` or `error`). Tests assert that no sentence reaches the logs.

### Tests (all with the Gemini client faked)

- ai-service: 51 tests in `tests/test_advisor.py` for each check above (including both fit and
  evidence rules at every threshold), the scrubbing of e-mails, phone
  numbers and links, the cap on skills and sentences, the failure kinds without the provider message,
  the endpoint and the structured-output request to the SDK.
- API: 10 integration tests (`RoleAdviceControllerIntegrationTest`) for owner-only access, the cache,
  the daily limit (per student, refresh counts, refused with 429 and `Retry-After`), no resume text in
  the analyzer request, provider limits not being saved or counted, edits making saved advice stale,
  and cascade delete.
- Web: 10 tests for the card's states (hidden, not asked until pressed, saved advice, add to interests,
  provider limit, all dropped, daily limit, 429, error).

### Evaluation on the development set

`apps/ai-service/ml/advisor/evaluate.py` ran the advisor on all 15 `ml/dev` resumes (which include the
3 non-technical ones), through the same request the product builds. Model: `gemini-3.1-flash-lite`
(see "Which model", below). `ml/eval` was not used. Results are in `ml/advisor/results/`.

| Run | What it is | Produced | Dropped | Drop rate | Fit lowered | p50 / p95 latency |
| --- | --- | --- | --- | --- | --- | --- |
| before | grounding checks only (items 1 to 5) | 58 | 9 | 15.5% | n/a | 3.6 s / 9.8 s |
| a | + rules 6 to 8, first prompt | 47 | 15 | 31.9% | 8 | 4.1 s / 14.3 s |
| b | same code, finer drop reasons | 48 | 16 | 33.3% | 8 | 3.8 s / 10.2 s |
| **final** | + prompt change on `ml/dev` | **31** | **6** | **19.4%** | **9** | **5.2 s / 6.9 s** |

Calls to Gemini used in this evaluation: 60 (four runs of 15, no retries needed), plus a handful of
small probes. Run b has the same code as run a, so a to b shows the run-to-run noise (temperature
0.2). The "before" run was the earlier prompt and checks, so its drop rate is not comparable in kind
with the others: it did not have the new rules.

Drop reasons, final run: 5 with no applied evidence, 1 wrong number of reasons. None dropped for an
unknown skill id, a quotation that is not in the evidence, or an unknown role. In run a the reasons
were 9 no applied evidence and 6 wrong shape; in run b 8 wrong number of reasons, 6 no applied
evidence and 2 quotations not in the evidence. One prompt change was made, after run b ("exactly 2 or
3 reasons", "leave the role out if it has no applied evidence", "copy quotations exactly"). The model
then wrote fewer roles (31 against 48), most of them better supported.

**What the fit rule did.** Before it, the model's fit levels were 22 strong, 20 possible and 7
stretch (49 shown). After it, all 25 shown are **stretch**. The highest rule readiness for any dev
resume is 25.5, so with the thresholds 60 and 35 nothing can be "strong" or "possible" for these
resumes. That is the rule working as written, but it means the fit label carries almost no
information on resumes like these, and it is worth deciding whether the thresholds suit the way the
rule engine scores (it scores against every skill a role lists, so short student resumes sit low).
The thresholds were not changed.

### Hand review: was the top recommendation sensible?

I read 10 of the 15 dev resumes (the first of each branch plus the non-technical ones) against the
top recommendation of the final run. This is one reviewer's judgement, so treat it as a rough check.

| Resume | Top recommendation (fit) | Sensible? | Why |
| --- | --- | --- | --- |
| d01 web full stack | Frontend Developer (stretch) | Yes | Figma, HTML, CSS and responsive pages are real, quoted work |
| d02 computer vision | none returned | No result | A strong project (82% to 91%), but every skill the rules found is only listed (none graded applied) |
| d04 messy formatting | Backend Developer (stretch, lowered from strong) | Yes | Java and MySQL voting system |
| d05 LoRa and ECE | Embedded Systems Engineer (stretch, lowered from possible) | Yes | ESP32 and LoRa nodes |
| d07 substation design | none returned | No result | A clear electrical design project, but every skill the rules found is only listed |
| d09 CNC and workshop | Mechanical Design/CAD Engineer (stretch, lowered from strong) | Yes | SolidWorks fixture design |
| d11 highway | Site/Structural Engineer (stretch) | Yes | Road survey in Civil 3D |
| d13 HR | Graduate Engineer Trainee (stretch) | No | An HR intern told to be an engineer trainee: the catalogue has no HR role |
| d14 sales | Business Analyst (stretch) | Partly | Salesforce and Excel are real, but the evidence for "analyst" is thin |
| d15 content and media | none returned | No result | No catalogue role fits, and every skill the rules found is only listed, so nothing had applied evidence |

Yes 5, partly 1, no 1, nothing returned 3.

What this shows:

- For the engineering resumes the advice was sensible and grounded.
- **The catalogue is the limit for the non-technical resumes.** There are no HR, sales or content
  roles, so the model either picks an engineering role or, when it suggests a role outside the
  catalogue, loses it to the rules. The final run shows no outside-catalogue recommendation at all
  (the earlier run had 3 in 49).
- Three resumes got nothing. For each, the rule engine graded every skill "listed" (checked), because
  it grades a skill "applied" only when the skill is named inside a project or job. "Trained a
  convolutional network" does not name PyTorch. The advisor rule then has no applied skill to rest on.
- The "eager to learn Workday and Confluence" example from a real resume can no longer be cited:
  summary sentences are not shown to the model.

### Re-run on all 18 dev resumes, after the fit-level and role-catalogue work

The tables above were made before the 8 non-technical roles existed (Phase 1.5) and before the fit
ceiling computed a role's readiness itself. This run repeats the evaluation on the 18 `ml/dev`
resumes (15 earlier ones plus 3 non-technical ones, d16 to d18), with the current code and the
catalogue of 22 roles. The prompt was **not** changed for it, and `ml/eval` was not used. Model:
`gemini-3.1-flash-lite`. Raw results: `apps/ai-service/ml/advisor/results/dev_run_18.json`.

| Measure | Result |
| --- | --- |
| Resumes / answered | 18 / 18 (all status "ok") |
| Calls to Gemini (free tier) | **18**, one per resume, 8 s pause between calls, no retries |
| Recommendations produced | 34 |
| Kept / dropped | 27 / **7** (drop rate **20.6%**) |
| Drop reasons | 5 no applied evidence, 1 wrong number of reasons, 1 quotation not in the evidence |
| Fit level lowered by the rule | **6** of the 27 kept (strong to stretch: d04, d09; possible to stretch: d05 twice, d12, d16 second role) |
| Fit levels shown | 25 stretch, 2 possible, 0 strong |
| Latency per request | mean 1.66 s, p50 1.65 s, p95 2.57 s (range 1.14 to 2.57 s) |
| Resumes with nothing returned | 3 (d02 vision, d07 substation, d15 content), every recommendation dropped |

Latency here is much lower than the 5.2 s p50 of the earlier run with the same model. The difference
is most likely Google's capacity at the time (see "Which model"), not the code.

A bug found by this run: a student with no chosen roles sends all 22 scored roles with the request, and
the analyzer accepted at most 20, so the first attempt was refused with a validation error. The limit
is now 60 and a test sends all 22. Separately, a catalogue role that the request did not score used to
have no readiness and could reach "strong" with three applied skills. The analyzer now computes the
readiness of every catalogue role itself (scores the caller sent win) before applying the ceiling.

### Hand review, 18 dev resumes

One reviewer's judgement of the **top** recommendation (the one the student sees first), against what
the resume really contains and against the rule engine's own top role. Ten resumes across all branches:

| Resume | Top recommendation (fit) | Rule engine's top role (readiness) | Sensible? | Why |
| --- | --- | --- | --- | --- |
| d01 web full stack | Frontend Developer (stretch) | Frontend Developer (20.7) | Yes | Figma screens turned into pages, HTML, CSS and JavaScript are real work |
| d03 IT and databases | Backend Developer (stretch) | Backend Developer (8.7) | Partly | SQL and Oracle reports are real, but a database resume fits Data Analyst at least as well, which the model listed second (8.2) |
| d06 ECE verification | VLSI Design Engineer (stretch) | VLSI Design Engineer (25.5) | Yes | RTL in Verilog and a UVM-style testbench are quoted directly |
| d10 mechanical HVAC | Mechanical Design/CAD Engineer (stretch) | Site/Structural Engineer (11.9) | Partly | Right branch, but the resume is HVAC and drawings; one reason calls HVAC design "applied" while quoting the skills line |
| d12 civil seismic | Site/Structural Engineer (stretch, lowered from possible) | Site/Structural Engineer (7.6) | Yes | ETABS frames, IS 1893 analysis, a SAP2000 truss |
| d13 HR | Talent Acquisition Specialist (stretch) | Talent Acquisition Specialist (26.2) | Yes | Interview scheduling and onboarding kit are real. The third reason only restates a skills line. The earlier run gave this resume "Graduate Engineer Trainee" |
| d14 sales | Sales / Business Development Executive (stretch) | Sales / Business Development Executive (28.2) | Yes | Salesforce follow-ups are real. The third role (Talent Acquisition) is weak, built from a skills line. The earlier run gave "Business Analyst" |
| d16 talent acquisition | Talent Acquisition Specialist (possible) | Talent Acquisition Specialist (37.5) | Yes | Sourcing, 18 joining formalities, a TA internship. "Possible" matches the readiness of 37.5 |
| d17 accounts and operations | Finance / Accounts Analyst (possible) | Finance / Accounts Analyst (38.8) | Yes | Tally entries, GST returns, a monthly MIS sheet |
| d18 digital marketing | Digital Marketing Executive (stretch) | Digital Marketing Executive (25.0) | Yes | Google Ads budget, on-page SEO for 15 pages, an 8,000-subscriber newsletter. The second role (Content Writer) rests on a skills line |

Top recommendation: **yes 8, partly 2, no 0** out of 10. In all 10 the model's top role equals or sits
next to the rule engine's top role; for the 6 resumes where they differ, see d03 and d10 above. Plus 3
resumes (d02, d07, d15) for which nothing was returned.

What this shows:

- **The non-technical roles fixed the weakest result of the earlier table.** HR and sales resumes now
  get the roles they should (Talent Acquisition, Sales), where before an HR intern was told to become
  an engineer trainee.
- **The fit level is now consistent with the rule engine.** A role at 37.5 readiness is "possible", and
  every role under 35 is "stretch". The students' screens no longer show "strong" next to 22%.
  The cost: with these short resumes nothing reaches "strong", so the label says little.
- **Second and third roles are weaker than the first.** Several of them lean on a single line of the
  Skills section that the model words as "applied" experience (d10, d14, d18). The checks confirm that
  the quotation is real, not that the claim is fair, so the review looked at the top role only.
- **Three resumes got nothing.** For d02, d07 and d15 every recommendation was dropped for having no
  applied skill. The cause is the same as before: the rules grade a skill "applied" only when it is
  named inside a project or job sentence.

### Which model

`gemini-3.8-flash`, `gemini-3.7-flash` and `gemini-3.6-flash` were overloaded when this was run
(HTTP 503 "high demand" and 504 deadline errors, some after 60 to 90 seconds). The same real request
took 3.5 s on `gemini-3.1-flash-lite`, 2.8 s on `gemini-2.5-flash` and 31 s on `gemini-3.5-flash`.
The development `.env` uses `gemini-3.1-flash-lite`. The code default is still `gemini-3.8-flash`.
This is a one-afternoon observation of Google's capacity and may not hold later.

### Limits of this evaluation

- 15 to 18 synthetic resumes, one reviewer, one model, free-tier quota, runs that differ by noise. The 18-resume run was made once, with no prompt change.
- The checks prove that a reason is grounded in the analysis, not that it is wise. Quality was judged
  by hand on 10 resumes only.
- The prompt was changed once, on `ml/dev`. `ml/eval` was never used.

## 9. Phase 5: roadmap planner and AI notes

The planner is deterministic code (`docs/roadmap.md`); there is no trained model in it. Gemini only writes
optional notes from the de-identified plan.

### Planner, on the 18 `ml/dev` profiles

Each profile is a resume analysis (engine 1.4.0, no resume text) planned for its top 3 best-fit roles over
8 weeks. Reproduce with `uv run python -m ml.roadmap.export_profiles` and the `RoadmapEvaluationTest`.

| Weekly hours | Core gaps | Covered in weeks 1 to 4 | Tasks for applied skills | Weeks over budget | Skill tasks in weeks 1 to 4 that serve a core gap | Mean tasks per plan |
|---|---|---|---|---|---|---|
| 4 | 266 | 29 (10.9%) | 0 | 0 | 44 of 44 | 8.8 |
| 6 | 266 | 36 (13.5%) | 0 | 0 | 55 of 55 | 10.4 |
| 10 | 266 | 65 (24.4%) | 0 | 0 | 125 of 125 | 18.5 |

- **The two hard rules hold:** no task for a skill the student already applies, and no week over the hours.
- **Low coverage is a capacity limit, not a ranking fault:** each profile has about 15 core gaps, and a skill
  takes 8 to 30 hours, so 4 to 10 hours a week cannot cover them in a month. Everything in weeks 1 to 4 serves a core gap.
- **Not measured:** the weakness boost from test and coding results, because synthetic profiles have none.

### Gemini notes, on the same 18 plans (6 hours a week)

Model `gemini-3.1-flash-lite`, 8 s between calls, 18 calls used.

| Measure | Result |
|---|---|
| Plans answered | 17 of 18 (1 unavailable, not investigated) |
| Pieces produced (summary and week tips) | 153 |
| Kept after the code checks | 127 |
| Dropped | 26 (17.0%), all `tip_skill_not_in_plan` |
| Latency | mean 1.69 s, median 1.66 s, max 2.1 s |

- **Limit:** the checks prove that a tip names only skills of its week, not that the tip is good advice.
- Raw output: `apps/ai-service/ml/roadmap/results/notes_run.json`.
