FROM python:3.12-slim
# Tesseract reads scanned resumes and photos (POST /extract). One thread per call: OCR runs inside a
# request that other requests share the CPU with.
RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/*
ENV OMP_THREAD_LIMIT=1
COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock .python-version ./
# CPU-only PyTorch comes from the pytorch-cpu index pinned in pyproject.toml and uv.lock.
RUN uv sync --frozen --no-dev --no-install-project
# The pinned embedding model is downloaded here, at build time, and nowhere else. Only the pin and
# the script are copied first so a code change does not download the model again.
COPY app/__init__.py app/model_pin.py app/
COPY scripts scripts
RUN PYTHONPATH=/app /app/.venv/bin/python scripts/fetch_semantic_model.py
COPY app app
COPY data data
# The trained category classifier (17 MB), saved by ml/classifier/final.py and loaded only when
# ML_CLASSIFIER_ENABLED is on.
COPY models/classifier models/classifier
# The trained skill NER pipeline, saved by ml/ner/train.py and loaded only when ML_NER_ENABLED is on.
COPY models/ner models/ner
ENV PATH="/app/.venv/bin:$PATH" \
    HF_HUB_OFFLINE=1 \
    TRANSFORMERS_OFFLINE=1
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
