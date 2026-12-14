# Model card: resume category classifier (trained in this project)

| Field | Value |
| --- | --- |
| Model | TF-IDF (1 to 2 word n-grams, 60,000 features) + linear SVM (C = 10), sigmoid-calibrated |
| File | `classifier.joblib`, 17.0 MB (below the 50 MB Git LFS threshold, so stored in Git directly) |
| Trained | 2026-12-14, CPU only, fixed seed 42, scikit-learn 1.10.0 (pinned by `uv.lock`) |
| Task | Predict one of 43 job-field categories from the text of a resume; top three shown with probabilities |
| Feature flag | `ML_CLASSIFIER_ENABLED` (default `false`) |
| Loaded | once at startup from `models/classifier/classifier.joblib`; a missing file stops the service |
| Training code | `apps/ai-service/ml/classifier/` (`prepare.py`, `train.py`, `final.py`), one command each |

## Data

- **ResumeAtlas**, Hugging Face `ahmedheakl/resume-atlas`, revision `3f80ca91`, 13,389 resumes in 43
  categories. Dataset card and source repository (`noran-mohamed/Resume-Classification-Dataset`) both
  declare the **MIT licence**, which permits academic use. The card itself is two links; the details below
  come from the source repository's README and the arXiv paper it links (2406.18125).
- **Provenance.** Resume images scraped from Google Images (3,015), Bing Images (2,722) and LiveCareer
  (7,652), turned into text by OCR. The licence is the dataset compilers' statement; the rights of the
  people or sites behind the underlying resumes are not stated. The README itself warns that the text
  contains names, phone numbers and e-mail addresses.
- **What was done here.** The raw data is **not committed** (`ml/classifier/data/` is git-ignored); only
  counts are (`ml/classifier/results/dataset.json`). The saved model holds words that appear in at least 5
  resumes, never raw resume text. The text was cleaned of personal strings before training (links, e-mail, phone numbers,
  tokens with 5+ digits, addresses, and person names via spaCy NER plus public name lists; see
  `docs/ml-report.md`, "Privacy audit"). Raw data, cleaned splits and the removed-names list are **not**
  stored in the repository or in the Docker image; the model file holds only a 60,000-entry vocabulary and
  weights. A test fails if any vocabulary entry matches an e-mail, link, site-fragment or 5+ digit pattern.
  Residual risk: name removal is statistical, so a name absent from the public lists and never tagged by
  NER can remain, and about 650 listed words (mostly common words that are also names) remain.
- **Cleaning.** Lowercase, remove links and e-mail addresses, delete punctuation (the dataset's own text is
  already lowercased with punctuation removed), drop resumes under 50 words. Resumes whose first 100 tokens
  match are one document: if their labels disagree all copies are dropped (396 rows), otherwise one is kept.
  13,389 rows became 11,731.
- **Split.** Stratified 70 / 15 / 15 with seed 42: 8,211 train, 1,760 validation, 1,760 test.

## Metrics

Chosen by macro F1 on the validation split from three models (TF-IDF + logistic regression 0.802, TF-IDF +
linear SVM 0.816, MiniLM embeddings + logistic regression 0.702). Test split, final model after the privacy clean-up (first version, before cleaning: accuracy 0.835, macro F1 0.837; the split has been scored three times in total, all choices made on validation only):

| Accuracy | Macro F1 | Weighted F1 | Top-3 accuracy | Expected calibration error |
| --- | --- | --- | --- | --- |
| 0.832 | 0.834 | 0.831 | 0.944 | 0.099 (under-confident: mean confidence 0.73) |

Full tables, the confusion matrix and the comparison are in `docs/ml-report.md`, section 3.

## Intended use

A **rough, explainable signal** shown beside the analysis: "this resume reads like a Data Science / Civil
Engineer / Sales resume", with the words that led there. It never changes a skill, a score or a readiness
figure.

## Limitations

- **Labels do not map to our roles.** They are US job titles (for example "Apparel", "BPO", "Advocate"),
  not the 14 roles in this tool.
- **Different population.** Trained on mostly US, OCR'd, professional resumes. Student resumes from Indian
  engineering colleges are shorter and differently worded. On our 55 synthetic resumes it agrees well for
  Civil, Mechanical and EEE, and spreads CSE/IT across several developer categories; it has not been
  tested on real student resumes.
- **Noisy, overlapping labels.** The same resume appears under several categories in the source data;
  Management, Consultant, Sales, Arts and BPO are the weakest classes (F1 0.42 to 0.73).
- **Input format.** The training text had punctuation deleted and stop words removed; `clean_text` does the
  same at serving time, so very different input (tables, symbols) will drift.
- **Probabilities** come from sigmoid calibration fitted on the validation split and are under-confident.
  The "top words" explain the SVM's score for the predicted class, not the calibrated probability.
- Resumes under 30 words get no prediction.
