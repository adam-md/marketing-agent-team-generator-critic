"""
Composio singleton client.

Initialised lazily on first access so it never blocks startup.
If the COMPOSIO_API_KEY env var is missing or Composio is unreachable,
get_social_tools() returns an empty list and logs a warning — callers
must handle the empty list gracefully (graceful degradation, Phase 4).
"""
from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger(__name__)

_toolset: Any = None  # ComposioToolSet, typed as Any to avoid hard import-time crash


def get_toolset():
    """Return a shared ComposioToolSet instance, or None if unavailable."""
    global _toolset
    if _toolset is not None:
        return _toolset
    try:
        from composio_langchain import ComposioToolSet  # lazy import
        _toolset = ComposioToolSet()
        logger.info("Composio toolset initialized.")
    except Exception as exc:
        logger.warning(f"Composio toolset could not be initialised: {exc}")
        _toolset = None
    return _toolset


def get_social_tools(app_names: list[str] | None = None) -> list:
    """
    Return LangChain-compatible tools for the given Composio app names.

    Falls back to [] if Composio is unavailable so callers never crash.
    """
    toolset = get_toolset()
    if toolset is None:
        return []

    app_names = app_names or ["TWITTER", "LINKEDIN"]
    try:
        from composio_langchain import App
        apps = [getattr(App, name, None) for name in app_names]
        apps = [a for a in apps if a is not None]
        return toolset.get_tools(apps=apps)
    except Exception as exc:
        logger.warning(f"Failed to fetch Composio tools: {exc}")
        return []
