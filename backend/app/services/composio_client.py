"""
Composio singleton client.

Initialised on first access.
"""
from __future__ import annotations

import logging
from typing import Any

from composio_langchain import ComposioToolSet, App
from ..config import settings

logger = logging.getLogger(__name__)

_toolset: Any = None  # ComposioToolSet


def get_toolset():
    """Return a shared ComposioToolSet instance, or None if unavailable."""
    global _toolset
    if _toolset is not None:
        return _toolset
    
    try:
        api_key = settings.COMPOSIO_API_KEY
        if not api_key:
            raise ValueError("COMPOSIO_API_KEY not found in settings.")
        _toolset = ComposioToolSet(api_key=api_key)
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
        apps = [getattr(App, name, None) for name in app_names]
        apps = [a for a in apps if a is not None]
        return toolset.get_tools(apps=apps)
    except Exception as exc:
        logger.warning(f"Failed to fetch Composio tools: {exc}")
        return []
