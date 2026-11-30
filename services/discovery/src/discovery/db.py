"""One connection type for the store: SQLite (offline runs, tests) or Postgres (the real database).

The store's SQL is written once, in the part both databases understand:
`?` placeholders (turned into `%s` for Postgres), `true`/`false`, `on conflict`, `case` instead of
the two-argument `max()`/`min()`. Postgres hands timestamps back as UTC ISO text and JSON back as
text, exactly as SQLite stores them, so the store reads both the same way.

Postgres connections run as the writer's narrow role (`tonightly_discovery`, migration b26_01)
when the server knows it, so a bug in the pipeline cannot touch users, Plans or payments.
"""

from __future__ import annotations

import os
import sqlite3
from datetime import timezone
from pathlib import Path
from typing import Any, Iterable, Sequence

WRITER_ROLE = "tonightly_discovery"


class Row:
    """A row readable by position and by column name (like sqlite3.Row)."""

    __slots__ = ("_names", "_values")

    def __init__(self, names: Sequence[str], values: Sequence[Any]):
        self._names = names
        self._values = values

    def __getitem__(self, key: int | str) -> Any:
        if isinstance(key, int):
            return self._values[key]
        return self._values[self._names.index(key)]

    def keys(self) -> list[str]:
        return list(self._names)

    def __iter__(self):
        return iter(self._values)

    def __len__(self) -> int:
        return len(self._values)


def _postgres_loaders(conn) -> None:
    from psycopg.adapt import Loader
    from psycopg.types.datetime import TimestamptzLoader

    class IsoTimestamptz(TimestamptzLoader):
        def load(self, data):  # type: ignore[override]
            return super().load(data).astimezone(timezone.utc).isoformat()

    class Text(Loader):
        def load(self, data):
            return bytes(data).decode()

    class Number(Loader):
        def load(self, data):
            return float(bytes(data).decode())

    conn.adapters.register_loader("timestamptz", IsoTimestamptz)
    for t in ("json", "jsonb"):
        conn.adapters.register_loader(t, Text)
    conn.adapters.register_loader("numeric", Number)


class Connection:
    """A thin wrapper: `execute(sql, params)` with `?` placeholders on either database."""

    def __init__(self, raw: Any, dialect: str):
        self.raw = raw
        self.dialect = dialect
        self.depth = 0          # open savepoints
        self.no_commit = False  # tests: one transaction, rolled back at the end

    @property
    def is_pg(self) -> bool:
        return self.dialect == "postgres"

    def execute(self, sql: str, params: Iterable[Any] = ()):
        if self.is_pg:
            return self.raw.execute(_qmarks(sql), tuple(params))
        return self.raw.execute(sql, tuple(params))

    def executescript(self, sql: str) -> None:
        if self.is_pg:
            raise RuntimeError("the Postgres schema comes from supabase/migrations")
        self.raw.executescript(sql)

    def savepoint(self, name: str = "item"):
        """`with conn.savepoint():` undoes only this block when it fails; the transaction goes on."""
        conn = self

        class _Savepoint:
            def __enter__(self):
                conn.execute(f"savepoint {name}")
                conn.depth += 1
                return conn

            def __exit__(self, exc_type, exc, tb):
                conn.depth -= 1
                if exc_type is None:
                    conn.execute(f"release savepoint {name}")
                else:
                    conn.execute(f"rollback to savepoint {name}")
                    conn.execute(f"release savepoint {name}")
                return False

        return _Savepoint()

    def commit(self) -> None:
        if self.depth:
            # On Postgres a commit ends the transaction and drops every savepoint: never inside one.
            raise RuntimeError("commit inside a savepoint")
        if self.no_commit:
            return
        self.raw.commit()

    def rollback(self) -> None:
        if self.no_commit:
            return
        self.raw.rollback()

    def close(self) -> None:
        self.raw.close()


def _qmarks(sql: str) -> str:
    """`?` to `%s` outside quoted text; a literal `%` must be doubled for psycopg."""
    out, quote = [], False
    for ch in sql:
        if ch == "'":
            quote = not quote
            out.append(ch)
        elif ch == "?" and not quote:
            out.append("%s")
        elif ch == "%":
            out.append("%%")
        else:
            out.append(ch)
    return "".join(out)


def connect_sqlite(path: Path | str) -> Connection:
    if path != ":memory:":
        Path(path).parent.mkdir(parents=True, exist_ok=True)
    raw = sqlite3.connect(str(path))
    raw.row_factory = sqlite3.Row
    return Connection(raw, "sqlite")


def connect_postgres(url: str, role: str | None = WRITER_ROLE) -> Connection:
    """Open the real database. `role` is the narrow writer role; None keeps the login role (tests)."""
    import psycopg

    def row_factory(cursor):
        names = [c.name for c in cursor.description] if cursor.description else []
        return lambda values: Row(names, values)

    raw = psycopg.connect(url, row_factory=row_factory, application_name="plansy-discovery")
    _postgres_loaders(raw)
    if role:
        has = raw.execute("select 1 from pg_roles where rolname = %s", (role,)).fetchone()
        if not has:
            raw.close()
            # Fail closed: never run the writer with the login role's wider rights.
            raise RuntimeError(f"database role {role} is missing: apply migration b26_01 first")
        raw.execute(f'set role "{role}"')
    raw.execute("set time zone 'UTC'")
    # Never wait for ever: a lock staff hold in the console, or a stuck statement, fails the step instead.
    raw.execute("set lock_timeout = '30s'")
    raw.execute("set statement_timeout = '10min'")
    raw.commit()
    return Connection(raw, "postgres")


def database_url(explicit: str | None = None) -> str | None:
    """The Postgres URL from a flag or DISCOVERY_DATABASE_URL. None means the local SQLite file."""
    return explicit or os.environ.get("DISCOVERY_DATABASE_URL") or None
