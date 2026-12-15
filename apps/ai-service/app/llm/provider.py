"""A small interface over a language model, so the feature code never names a vendor.

A new provider is one class with `generate_json`. Nothing here logs a prompt, a response or an
exception message: those can contain resume content, so only the kind of failure is kept.
"""

from __future__ import annotations

from typing import Literal, Protocol, TypeVar

from pydantic import BaseModel, ValidationError

T = TypeVar("T", bound=BaseModel)

FailureKind = Literal["no_key", "rate_limited", "error"]


class LlmError(Exception):
    """The model could not be used. `kind` is all that is exposed, never the provider's message."""

    def __init__(self, kind: FailureKind) -> None:
        super().__init__(kind)
        self.kind: FailureKind = kind


class LlmProvider(Protocol):
    name: str
    model: str

    def generate_json(self, system: str, prompt: str, schema: type[T]) -> T:
        """Ask for an answer shaped like `schema` and return it parsed. Raises LlmError."""
        ...


class GeminiProvider:
    """Google Gen AI SDK (`google-genai`), using structured output: the reply is JSON that fits
    the Pydantic model, so a reply that is not valid JSON is the exception, not the rule."""

    name = "Gemini"

    def __init__(self, api_key: str, model: str, timeout_seconds: float = 30.0) -> None:
        from google import genai
        from google.genai import types

        self.model = model
        self._types = types
        self._client = genai.Client(
            api_key=api_key, http_options=types.HttpOptions(timeout=int(timeout_seconds * 1000))
        )

    def generate_json(self, system: str, prompt: str, schema: type[T]) -> T:
        types = self._types
        try:
            response = self._client.models.generate_content(
                model=self.model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system,
                    response_mime_type="application/json",
                    response_schema=schema,
                    temperature=0.2,
                ),
            )
            parsed = response.parsed
            if isinstance(parsed, schema):
                return parsed
            return schema.model_validate_json(response.text or "")
        except ValidationError as exc:
            raise LlmError("error") from exc
        except Exception as exc:  # the SDK raises several types; none may leak a message
            raise LlmError(_kind(exc)) from None


def _kind(exc: Exception) -> FailureKind:
    """Tell a quota or rate limit (HTTP 429) from every other failure. Only the code is read."""
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    return "rate_limited" if code == 429 else "error"
