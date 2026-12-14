"""OPTIONAL: fine-tune DistilBERT on the same ResumeAtlas splits, on a free Colab GPU.

NOT RUN in this project: it needs a GPU and was written without being executed, so treat it as a
starting point. Nothing in the service depends on it. See docs/ml-report.md (Phase 3) for the steps.

Step-by-step instructions are in docs/ml-report.md (Phase 3, "Optional: DistilBERT on Colab").
In short, in a Colab notebook with a T4 GPU runtime, from `apps/ai-service` of a clone:

    !pip install -q transformers accelerate scikit-learn huggingface_hub "spacy>=3.8"
    !python -m spacy download en_core_web_sm
    !PYTHONPATH=. python -m ml.classifier.prepare
    !PYTHONPATH=. python ml/classifier/colab_distilbert.py

`prepare` rebuilds the same cleaned, de-duplicated 70/15/15 split (fixed seed 42) the local models
use, so the numbers are comparable. The script trains on `train`, picks the epoch by macro F1 on
`val`, and scores `test` once at the end. Results are written next to the script as
`distilbert_results.json`; copy that file back into the repository.
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import accuracy_score, f1_score
from transformers import (
    AutoModelForSequenceClassification,
    AutoTokenizer,
    Trainer,
    TrainingArguments,
)

HERE = Path(__file__).parent
DATA = HERE / "data"
MODEL = "distilbert-base-uncased"
SEED = 42
MAX_LENGTH = 512


class Texts(torch.utils.data.Dataset):
    def __init__(self, frame: pd.DataFrame, tokenizer, label_to_id: dict[str, int]) -> None:
        self.encodings = tokenizer(
            frame.text.tolist(), truncation=True, max_length=MAX_LENGTH, padding="max_length"
        )
        self.labels = [label_to_id[label] for label in frame.label]

    def __len__(self) -> int:
        return len(self.labels)

    def __getitem__(self, i: int) -> dict:
        item = {k: torch.tensor(v[i]) for k, v in self.encodings.items()}
        item["labels"] = torch.tensor(self.labels[i])
        return item


def metrics(prediction) -> dict[str, float]:
    guess = np.argmax(prediction.predictions, axis=1)
    return {
        "accuracy": float(accuracy_score(prediction.label_ids, guess)),
        "macro_f1": float(f1_score(prediction.label_ids, guess, average="macro")),
        "weighted_f1": float(f1_score(prediction.label_ids, guess, average="weighted")),
    }


def main() -> None:
    train, val, test = (pd.read_csv(DATA / f"{n}.csv") for n in ("train", "val", "test"))
    labels = sorted(train.label.unique())
    label_to_id = {label: i for i, label in enumerate(labels)}
    tokenizer = AutoTokenizer.from_pretrained(MODEL)
    model = AutoModelForSequenceClassification.from_pretrained(MODEL, num_labels=len(labels))
    args = TrainingArguments(
        output_dir=str(HERE / "data" / "distilbert"),
        num_train_epochs=4,
        per_device_train_batch_size=16,
        per_device_eval_batch_size=32,
        learning_rate=5e-5,
        eval_strategy="epoch",
        save_strategy="epoch",
        load_best_model_at_end=True,
        metric_for_best_model="macro_f1",
        seed=SEED,
        fp16=torch.cuda.is_available(),
        report_to="none",
    )
    trainer = Trainer(
        model=model,
        args=args,
        train_dataset=Texts(train, tokenizer, label_to_id),
        eval_dataset=Texts(val, tokenizer, label_to_id),
        compute_metrics=metrics,
    )
    trainer.train()
    out = {
        "model": MODEL,
        "validation": trainer.evaluate(),
        "test": metrics(trainer.predict(Texts(test, tokenizer, label_to_id))),  # scored once
    }
    (HERE / "distilbert_results.json").write_text(
        json.dumps(out, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
