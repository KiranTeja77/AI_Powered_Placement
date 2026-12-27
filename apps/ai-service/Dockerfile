# Two stages. The first has uv and does everything that downloads or builds; the second is the image
# that runs, and holds only the finished virtualenv, the pinned model and the code. uv itself, its
# download cache and the build files stay behind in the first stage.

FROM python:3.12-slim AS build
COPY --from=ghcr.io/astral-sh/uv:latest /uv /bin/uv
# No cache (it would be a second copy of every wheel), real files instead of links into a cache, and
# the Python of the base image, never a downloaded one.
ENV UV_NO_CACHE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never
WORKDIR /app
COPY pyproject.toml uv.lock .python-version ./
# CPU-only PyTorch comes from the pytorch-cpu index pinned in pyproject.toml and uv.lock.
# torch ships C++ headers and its own C++ tests, which nothing imports at run time.
RUN uv sync --frozen --no-dev --no-install-project \
    && rm -rf .venv/lib/python3.12/site-packages/torch/include \
              .venv/lib/python3.12/site-packages/torch/test
# The pinned embedding model is downloaded here, at build time, and nowhere else. Only the pin and
# the script are copied first so a code change does not download the model again.
COPY app/__init__.py app/model_pin.py app/
COPY scripts scripts
RUN PYTHONPATH=/app /app/.venv/bin/python scripts/fetch_semantic_model.py

FROM python:3.12-slim
# Tesseract reads scanned resumes and photos (POST /extract). One thread per call: OCR runs inside a
# request that other requests share the CPU with.
RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/*
ENV OMP_THREAD_LIMIT=1
WORKDIR /app
COPY --from=build /app/.venv /app/.venv
COPY --from=build /app/models/hf models/hf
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
