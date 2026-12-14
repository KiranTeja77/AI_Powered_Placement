"""Download the pinned sentence embedding model into models/hf/ (one command, run at build time).

    uv run python scripts/fetch_semantic_model.py

Only the files the service needs are fetched (about 90 MB, no ONNX, TensorFlow or Rust copies). The
revision is fixed in app/model_pin.py, so every build gets the same weights.
"""

from pathlib import Path

from huggingface_hub import snapshot_download

from app.model_pin import SEMANTIC_MODEL_ID, SEMANTIC_MODEL_REVISION

# The same folder app/config.py loads from by default.
SEMANTIC_MODEL_DIR = Path(__file__).resolve().parent.parent / "models" / "hf" / "all-MiniLM-L6-v2"

FILES = [
    "config.json",
    "config_sentence_transformers.json",
    "modules.json",
    "sentence_bert_config.json",
    "special_tokens_map.json",
    "tokenizer.json",
    "tokenizer_config.json",
    "vocab.txt",
    "model.safetensors",
    "1_Pooling/config.json",
]

if __name__ == "__main__":
    path = snapshot_download(
        repo_id=SEMANTIC_MODEL_ID,
        revision=SEMANTIC_MODEL_REVISION,
        local_dir=SEMANTIC_MODEL_DIR,
        allow_patterns=FILES,
    )
    print(f"{SEMANTIC_MODEL_ID}@{SEMANTIC_MODEL_REVISION} -> {path}")
