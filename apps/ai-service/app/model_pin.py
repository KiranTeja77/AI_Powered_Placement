"""The one pre-trained model the service may load, fixed to an exact revision.

Kept in its own file so the Docker build can fetch the model before the rest of the app is copied.
"""

SEMANTIC_MODEL_ID = "sentence-transformers/all-MiniLM-L6-v2"
# Hugging Face commit of the model repository (Apache-2.0).
SEMANTIC_MODEL_REVISION = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
