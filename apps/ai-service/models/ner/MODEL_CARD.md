# Model card: skill NER (trained in this project)

| Field | Value |
| --- | --- |
| Model | spaCy `tok2vec` (96-wide hash embeddings, 4-layer window encoder) + transition-based `ner`, one label `SKILL` |
| Files | `models/ner/model-best/` (about 7 MB, stored in Git directly) |
| Trained | 2026-12-14, CPU only, fixed seed 42, spaCy 3.8 (pinned by `uv.lock`), 6,000 steps |
| Task | Mark skill mentions in a resume shown as lowercase words with punctuation deleted |
| Feature flag | `ML_NER_ENABLED` (default `false`, also false in `docker-compose.yml`) |
| Loaded | once at startup from `models/ner/model-best`; a missing model stops the service |
| Training code | `apps/ai-service/ml/ner/` (`weak_labels.py`, `train.py`, `tune.py`, `hand_check.py`, `candidates.py`), config `ml/ner/config.cfg` |
| Serving code | `apps/ai-service/app/pipeline/ner.py` |

## Data and labels

ResumeAtlas (`ahmedheakl/resume-atlas`, MIT, pinned revision in `ml/classifier/prepare.py`), the text that
the classifier pipeline already cleaned of links, e-mail addresses, phone numbers, long digit strings,
addresses and person names. Weak labels: every skill name or alias of the taxonomy found in the text
(loose names only; context-dependent names are marked missing). 8,211 training resumes (145,378 entities in
55,474 windows) and 600 development resumes (11,756 entities). Hand check of 100 random labels: 88 correct.
Raw data and the training files are **not** stored in the repository or the image; the model holds weights
and no string table (emptied after training: spaCy would otherwise store all 77,000 words of the training
text, including e-mail fragments; a test checks it). The hand-check sample in `ml/ner/results/hand_check.json` has digits and
person, place and facility names replaced by placeholders.

## Metrics

| Check | Result |
| --- | --- |
| Dev split, against weak labels (agreement with the dictionary, not accuracy) | F1 98.98, precision 98.95, recall 99.02 |
| Held-out evaluation set, NER only | P 0.977, R 0.723, F1 0.831 |
| Held-out evaluation set, rules only | P 0.977, R 0.865, F1 0.917 |
| Held-out evaluation set, rules + NER (suggestions counted as confirmed) | P 0.977, R 0.867, F1 0.919 |
| Paraphrased or misspelt skills, rules vs rules + NER | 0.532 vs 0.532 |

## Intended use

Behind its flag, to show AI suggestions (taxonomy skills the rules missed, with the sentence and confidence;
counted only after the student confirms) and "new skill candidates" for the team to review. It changes no
score on its own.

## Limitations

A negative result for finding skills: one extra skill in 347 on the evaluation set. Labels are the rule
dictionary, so the model mostly reproduces it, with about 12% label noise. Training text is US business and
software resumes; it is weak on electronics, power and civil terms. The lowercase, punctuation-free view hides
"C++", "C#", "R" and capitalisation. Confidence is not calibrated (about 1.0 on most hits). Evaluated only on
a small synthetic set written by one author.
