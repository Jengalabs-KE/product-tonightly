"""Database helpers shared by every command: connections, the vendor source, the run log, flags.

Writer contract (B08 STATUS note 5, B26's writer rules): every value carries its source and
licence class; a loader names itself with `tonightly.source`; a paused or opted-out source gets
error 55000 on any write, and the importer treats that as "stop", never as bad data.
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from typing import Any

import psycopg
from psycopg.types.json import Jsonb

from .formats import Plugin


class Stopped(Exception):
    """The source is switched off (paused, opted out, or vendor sources off). Nothing was written."""


@dataclass(frozen=True)
class Source:
    id: str
    key: str
    paused: bool
    opted_out: bool
    reliability: float


def connect(url: str) -> psycopg.Connection:
    if not url:
        raise SystemExit("No database: set DATABASE_URL (bin/run.sh points at tonightly_b27 by default).")
    return psycopg.connect(url, connect_timeout=5)


def ensure_source(conn: psycopg.Connection, plugin: Plugin, key: str | None = None) -> Source:
    """The plug-in's source row; created on first use, paused: a new vendor is switched on only by
    the founder (`source on --source <key>`). Never unpauses a source."""
    key = key or plugin.source_key
    with conn.cursor() as cur:
        cur.execute(
            """insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule, paused)
               values (%s, 'vendor', %s, %s, 'vendor', 4, 0.75, 'monthly ratings refresh', true)
               on conflict (key) do nothing""",
            (key, plugin.source_name, f"{plugin.source_url}#{key}"),
        )
        return get_source(conn, key)


def get_source(conn: psycopg.Connection, key: str) -> Source:
    with conn.cursor() as cur:
        cur.execute(
            "select id::text, key, paused, opted_out, reliability, type, licence_class from public.sources where key = %s",
            (key,),
        )
        row = cur.fetchone()
    if not row:
        raise SystemExit(f"No source {key!r} in this database.")
    if row[5] != "vendor" or row[6] != "vendor":
        raise SystemExit(f"Source {key!r} is not a vendor source (type {row[5]}, licence {row[6]}); refusing.")
    return Source(id=row[0], key=row[1], paused=row[2], opted_out=row[3], reliability=float(row[4]))


def lock_source(cur: psycopg.Cursor, src: Source) -> None:
    """One import, refresh or decision run per source at a time (two at once could each create
    the same new place). Held to the end of the transaction."""
    cur.execute("select pg_advisory_xact_lock(hashtext('b27:' || %s))", (src.key,))


def vendor_sources_on(conn: psycopg.Connection) -> bool:
    with conn.cursor() as cur:
        cur.execute("select private.flag_on('vendor_sources')")
        return bool(cur.fetchone()[0])


# Names under which a Google Places (Maps Platform) key may be configured in this environment.
GOOGLE_KEY_VARS = ("GOOGLE_PLACES_API_KEY", "GOOGLE_MAPS_API_KEY")

BOTH_ON = (
    "Refusing to run: {what} and a Google Places key is configured ({vars}). "
    "Google's platform terms bar using Google Maps content obtained outside Google (the vendor's "
    "data) alongside a Maps key, and Google could suspend the key and our maps (plan/10 section 7, "
    "docs/product/08). Pick one: switch the vendor off (vendor-import source off) or remove the key."
)


def google_key_vars(env: dict | None = None) -> list[str]:
    env = os.environ if env is None else env
    return [v for v in GOOGLE_KEY_VARS if (env.get(v) or "").strip()]


def vendor_source_on(conn: psycopg.Connection) -> bool:
    with conn.cursor() as cur:
        cur.execute("select private.vendor_source_on()")
        return bool(cur.fetchone()[0])


def guard_google_key(conn: psycopg.Connection, *, turning_on: bool = False, env: dict | None = None) -> None:
    """Start-up check (plan/10 section 12): never the vendor source and a Google Places key together.
    `turning_on`: the command is about to switch the vendor on, so a key alone is enough to refuse."""
    keys = google_key_vars(env)
    if keys and (turning_on or vendor_source_on(conn)):
        what = "this would switch the vendor source on" if turning_on else "the vendor source is on"
        raise SystemExit(BOTH_ON.format(what=what, vars=", ".join(keys)))


def check_can_write(conn: psycopg.Connection, src: Source) -> None:
    guard_google_key(conn)
    if src.paused or src.opted_out:
        state = "opted out" if src.opted_out else "paused (kill switch)"
        raise Stopped(f"Source {src.key} is {state}. Nothing was imported. Unpausing is the founder's decision.")
    if not vendor_sources_on(conn):
        raise Stopped(
            "Vendor sources are switched off (app_config vendor_sources; off by default, plan/10). "
            "Nothing was imported. Switching on is the founder's decision: vendor-import source on."
        )


def config(conn: psycopg.Connection, key: str, default: Any = None) -> Any:
    with conn.cursor() as cur:
        cur.execute("select private.config_value(%s, null)", (key,))
        row = cur.fetchone()
    return row[0] if row and row[0] is not None else default


class RunLog:
    """One vendor_import_runs row, written on its own connection so a failed run is still logged."""

    def __init__(
        self,
        url: str,
        src: Source,
        mode: str,
        *,
        fmt: str | None = None,
        file_name: str | None = None,
        sha256: str | None = None,
        dry_run: bool = False,
    ) -> None:
        self.conn = psycopg.connect(url, autocommit=True, connect_timeout=5)
        with self.conn.cursor() as cur:
            cur.execute(
                """insert into public.vendor_import_runs (source_id, mode, format, file_name, file_sha256, dry_run)
                   values (%s, %s, %s, %s, %s, %s) returning id::text""",
                (src.id, mode, fmt, file_name, sha256, dry_run),
            )
            self.id = cur.fetchone()[0]

    def finish(
        self, state: str, counts: dict, errors: list[str] | None = None, purge_run_id: str | None = None
    ) -> None:
        with self.conn.cursor() as cur:
            cur.execute(
                """update public.vendor_import_runs
                      set state = %s, counts = %s, errors = %s, purge_run_id = %s, finished_at = now()
                    where id = %s""",
                (state, Jsonb(counts), Jsonb(errors or []), purge_run_id, self.id),
            )
        self.conn.close()


def dumps(value: Any) -> str:
    return json.dumps(value, default=str, ensure_ascii=False)
