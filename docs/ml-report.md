# PlaceWise hybrid AI: evaluation report

Status: **Phase 1 of 7 complete** (held-out evaluation set and rule baseline). This document grows with each phase. Sections for later phases are listed in the contents and marked "not started" until they have results.

## Panel summary

*To be completed in Phase 7.* So far:

| Layer | What it does | Type of AI | Status |
| --- | --- | --- | --- |
| Rule engine | Finds skills with regular expressions, dictionary phrase matching and fuzzy string matching; grades evidence; scores readiness | Rules (no learning) | Built, in use |
| Semantic matching | Finds skills the rules missed by comparing sentence meaning | Pre-trained deep learning (sentence embeddings) | Not started (Phase 2) |
| Resume category classifier | Predicts a career category from the whole resume | Trained classic ML and embedding features | Not started (Phase 3) |
| Skill NER model | Finds skill mentions the rules missed | Trained ML (spaCy NER, weak supervision) | Not started (Phase 4) |
| LLM feedback | Rewrites weak bullets and writes a summary from the analysis | Generative AI (Claude API) | Not started (Phase 5) |

Headline number so far: the rule engine scores **precision 0.977, recall 0.865, F1 0.917** on a held-out set it was never tuned on, against 1.0 on its own regression fixtures. Recall on skills the resume only paraphrases is **0.532**. That gap is what the ML layers are meant to close.

## Contents

1. Phase 1: the held-out evaluation set and the rule baseline (this document, below)
2. Phase 2: semantic skill matching (not started)
3. Phase 3: resume category classifier (not started)
4. Phase 4: skill NER via weak supervision (not started)
5. Phase 5: LLM feedback (not started)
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

*Phases 2 to 7 will be added here as they are completed.*
