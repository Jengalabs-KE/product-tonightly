"""Connections: Postgres as the warehouse role (never more), and DuckDB with the Postgres reader."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from urllib.parse import quote

import duckdb
import psycopg

ROLE_RE = re.compile(r"^[a-z_][a-z0-9_]{0,62}$")


@dataclass
class Config:
    database_url: str
    role: str
    now: datetime
    overlap_seconds: int = 3600
    min_reliability_sample: int = 20

    @classmethod
    def from_env(cls) -> Config:
        url = os.environ.get("WAREHOUSE_DATABASE_URL", "")
        if not url:
            raise SystemExit("WAREHOUSE_DATABASE_URL is not set")
        role = os.environ.get("WAREHOUSE_ROLE") or "tonightly_warehouse"
        if not ROLE_RE.match(role):
            raise SystemExit(f"bad WAREHOUSE_ROLE {role!r}")
        now_s = os.environ.get("WAREHOUSE_NOW")
        now = datetime.fromisoformat(now_s.replace("Z", "+00:00")) if now_s else datetime.now(UTC)
        return cls(url, role, now)

    def conninfo(self) -> str:
        """The database address with the role set at connection start, for the DuckDB reader."""
        sep = "&" if "?" in self.database_url else "?"
        return f"{self.database_url}{sep}options={quote(f'-c role={self.role}')}"


def pg(cfg: Config) -> psycopg.Connection:
    conn = psycopg.connect(cfg.database_url, autocommit=False)
    conn.execute(f"set role {cfg.role}")  # validated name; the role can read only wh_export
    return conn


def duck(cfg: Config | None = None) -> duckdb.DuckDBPyConnection:
    c = duckdb.connect()
    c.execute("set timezone = 'UTC'")
    if cfg is not None:
        c.execute("load postgres")
        c.execute(f"attach '{cfg.conninfo()}' as pg (type postgres, read_only)")
    return c


def sql_str(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"
