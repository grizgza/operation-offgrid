"""Resolve the Termux app home even when a managed service uses a private HOME."""
from __future__ import annotations

import os
from pathlib import Path


def termux_home_from_environment() -> Path | None:
    """Return canonical Termux home derived from PREFIX, never the service HOME.

    The supervisor may set HOME to a runtime-private directory. PREFIX remains
    the Termux installation prefix, so its sibling `home` is the stable boundary
    used to authorize the dedicated isolated update runtime.
    """
    if not os.environ.get("TERMUX_VERSION"):
        return None
    raw_prefix = os.environ.get("PREFIX")
    if not raw_prefix:
        return None
    try:
        prefix = Path(raw_prefix).resolve(strict=True)
        if prefix.name != "usr" or prefix.parent.name != "files":
            return None
        return (prefix.parent / "home").resolve(strict=True)
    except (OSError, RuntimeError):
        return None
