"""Errors as the app shows them: one short line. The whole traceback goes to the log."""

from __future__ import annotations

MAX_CHARS = 300


def short_error(exc: BaseException) -> str:
    """The error's type and the first line of its message ("ConnectError: [Errno 61] Connection refused").

    The app reads the kind of problem from it (apps/web/src/lib/errors.ts) and explains that to the person."""
    line = next((line.strip() for line in str(exc).splitlines() if line.strip()), "")
    name = type(exc).__name__
    return (f"{name}: {line}" if line else name)[:MAX_CHARS]
