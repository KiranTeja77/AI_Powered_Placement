"""The provider loaded at startup, held here so request handlers never build a client."""

from app.llm.provider import LlmProvider

_provider: LlmProvider | None = None


def set_active_provider(provider: LlmProvider | None) -> None:
    global _provider
    _provider = provider


def active_provider() -> LlmProvider | None:
    return _provider
