# Model card: semantic skill matcher (pre-trained, not trained here)

| Field | Value |
| --- | --- |
| Model | `sentence-transformers/all-MiniLM-L6-v2` |
| Pinned revision | `1110a243fdf4706b3f48f1d95db1a4f5529b4d41` (see `app/model_pin.py`) |
| Licence | Apache-2.0 |
| Type | Pre-trained deep learning (6-layer transformer, 384-dimension sentence embeddings) |
| Trained in this project | **No.** Used as published; no fine-tuning |
| Size | about 88 MB of files (not committed; fetched at image build by `scripts/fetch_semantic_model.py`) |
| Loaded | once at startup from `models/hf/all-MiniLM-L6-v2`, with `HF_HUB_OFFLINE=1`; no download at runtime |
| Feature flags | `ML_SEMANTIC_ENABLED` (skill suggestions, default `false`); `ML_SEMANTIC_SIMILARITY_ENABLED` (role fit, job similarity, default `true`) |

## Status after review

Skill suggestions are a **negative result** and stay off. With this model and with two stronger ones
(`bge-small-en-v1.5`, `e5-small-v2`) they did not improve on the rules in a way that can be told from noise
(`docs/ml-report.md`, sections 2 and 2b). The meaning-level scores, role fit and job description similarity,
are kept and on by default.

## What it does here

1. At startup every one of the 453 taxonomy skills is embedded as
   `"<name>. <description> Also called: <first 8 aliases>."`.
2. For each sentence in the projects, experience and summary sections (at least 4 words), the cosine
   similarity to every skill is computed.
3. A skill the rules did **not** find, whose best sentence scores at or above **0.475**, becomes a
   `semantic_suggestions` entry carrying the sentence, its character offsets and the similarity as
   confidence. At most one suggestion per sentence and 15 per resume.
4. Role fit: the mean sentence vector of the resume against `"<role name>. <summary>"`.
5. Job description match: overall resume to job similarity, and the most similar resume sentence for each
   requirement.

Nothing here is scored automatically. A suggestion counts toward readiness only after the student confirms
it, like a "possible" skill.

## Data used for tuning

- Settings tuned on `ml/dev/` (15 synthetic resumes, 114 labelled skills) only: minimum words per sentence
  (4), suggestions per sentence (1) and the threshold (0.475). The grid is in
  `ml/dev/results/semantic_tuning.json`.
- `ml/eval/` (40 synthetic resumes) was used only to report results, never to choose a setting.
- The 453 skill descriptions in `data/skills_taxonomy.json` were written for this project.

## Metrics (held-out set, all suggestions treated as confirmed)

| | Precision | Recall | F1 |
| --- | --- | --- | --- |
| Rules only | 0.977 | 0.865 | 0.917 |
| Rules + semantic (0.475) | 0.941 | 0.873 | 0.906 |

Of 15 suggestions, 3 were correct and 12 were not. At this setting the layer **lowers** F1. See
`docs/ml-report.md`, section 2.

## Intended use

Surface candidate skills for a student to confirm or dismiss, and show a similarity measure next to the
rule-based readiness. It is a suggestion tool, not a scorer.

## Limitations

- It confuses neighbouring tools and skills (Matplotlib to Seaborn, AutoCAD to AutoCAD Electrical, Jenkins to
  GitHub Actions). These are the dominant errors.
- English only. Sentences are cut at 256 word pieces by the model; very long bullets lose their tail.
- It reads only sections the segmenter labels projects, experience or summary. Resumes with unusual headings
  can yield no sentences at all.
- Tuned on 15 synthetic resumes written by the same author as the evaluation set. The threshold may not
  transfer to real student resumes.
- The model was trained on general web text pairs, not on resumes, and may carry the biases of that data.
