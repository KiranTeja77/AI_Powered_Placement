"""Test defaults.

The meaning-level scores are on by default in the service, which loads a model at startup. Tests run
without that model, so they start with the layer off; the tests that exercise it build an index
from a deterministic stand-in encoder instead.
"""

import os

os.environ.setdefault("ML_SEMANTIC_SIMILARITY_ENABLED", "false")
