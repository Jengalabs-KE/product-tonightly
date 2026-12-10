"""The per-source kill switch, read before any request and again before any write.

`public.sources.paused` and `opted_out` stop a source. A job reads them before it asks the source for
anything, and the loader reads them again (with a shared lock) inside the transaction that writes, so a
switch flipped between the download and the load still stops the write. The database refuses new rows
from a stopped source as well (migration b08_17, error 55000); these checks make the job stop cleanly
first and report the source as skipped, not failed.
"""

from __future__ import annotations

from collections.abc import Callable
from contextlib import AbstractContextManager
from typing import Any

STOPPED_ERRCODE = "55000"  # what the database raises for a row from a stopped source


class SourceStopped(RuntimeError):
    """The source is paused or opted out. Nothing was requested or written. Not an error."""


def source_state(conn: Any, key: str, *, lock: bool = False) -> tuple[Any, str, str | None]:
    """(source id, licence class, why stopped or None). `lock` takes a shared lock on the row, so a pause
    waits for this transaction and a later write sees the flag."""
    sql = "SELECT id, licence_class, paused, opted_out FROM public.sources WHERE key = %s"
    with conn.cursor() as cur:
        cur.execute(sql + (" FOR SHARE" if lock else ""), (key,))
        row = cur.fetchone()
    if row is None:
        raise RuntimeError(f"the {key!r} source is missing from public.sources; run the migrations")
    src_id, licence_class, paused, opted_out = row
    why = "opted out" if opted_out else "paused" if paused else None
    return src_id, licence_class, why


def require_running(conn: Any, key: str, *, lock: bool = True) -> tuple[Any, str]:
    """(source id, licence class), or SourceStopped if the switch is off."""
    src_id, licence_class, why = source_state(conn, key, lock=lock)
    if why:
        raise SourceStopped(f"the {key!r} source is {why} in public.sources; nothing was requested or written")
    return src_id, licence_class


Connect = Callable[[], AbstractContextManager[Any]]


def stopped_reason(connect: Connect, key: str) -> str | None:
    """Read the switch in its own short transaction. None: the source may run."""
    with connect() as conn:
        _, _, why = source_state(conn, key)
        conn.rollback()
    return None if why is None else f"the {key!r} source is {why} in public.sources"


def is_stopped_error(exc: BaseException) -> bool:
    """True for SourceStopped, or the database's own refusal of a row from a stopped source."""
    return isinstance(exc, SourceStopped) or getattr(exc, "sqlstate", None) == STOPPED_ERRCODE


def make_gate(
    connect: Connect | None, offline: Callable[[str], bool] = lambda source: False
) -> Callable[[str], str | None]:
    """The check a job runs before its first request to a source. With a database: the switch decides.
    Without one, only a source read from a saved file (`offline`) may run, since no request is made."""

    def gate(source: str) -> str | None:
        if connect is not None:
            return stopped_reason(connect, source)
        if offline(source):
            return None
        return (f"no database to read the {source!r} source switch, so nothing was requested; "
                "set DATABASE_URL or pass a saved input file")

    return gate
