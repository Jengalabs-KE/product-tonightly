"""B46 buzz, the hourly job (docs/product/19, "How it is computed").

Every hour the worker asks the database to rebuild the buzz labels from `ranking.buzz_observations` and
Plansy's own actions, through `wh_export.refresh_buzz_hourly` (the one buzz function the warehouse role may
run; it still reads nothing else in `ranking`). The database does the work in one SQL pass and makes the job
safe to repeat:

- the run is pinned to the start of the hour, so the same hour run twice gives the same labels;
- one run at a time (a lock in the database, and a lock file here so one host never starts two);
- a late run for an older hour is skipped, so a retry never rolls labels back;
- an hour in the future is refused.

Nothing is fetched here and nothing reaches the lake: buzz observations reach the lake only through the
nightly export, as counts (`specs.py`).
"""

from __future__ import annotations

import fcntl
from datetime import UTC, datetime

from .db import Config, pg
from .lake import Lake


class AlreadyRunning(Exception):
    pass


def hour_of(t: datetime) -> datetime:
    """The start of the hour, in UTC. A time without a zone is refused (it would be read as local time)."""
    if t.tzinfo is None:
        raise ValueError("the hour needs a time zone")
    return t.astimezone(UTC).replace(minute=0, second=0, microsecond=0)


def refresh(cfg: Config, hour: datetime | None = None) -> dict:
    """Rebuild the buzz labels for one hour (default: the hour of cfg.now). Returns the database's report."""
    h = hour_of(hour or cfg.now)
    with pg(cfg) as conn:
        report = conn.execute("select wh_export.refresh_buzz_hourly(%s)", (h,)).fetchone()[0]
        conn.commit()
    return dict(report)


def run(cfg: Config, lake: Lake, hour: datetime | None = None) -> tuple[int, dict]:
    """The command: one run at a time on this host. Exit code 0 for a run or a safe skip, 3 if busy, 1 on error."""
    f = open(lake.path("state", "buzz.lock"), "w")  # noqa: SIM115 - held for the whole run
    try:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return 3, {"ok": False, "error": "another buzz run holds the lock"}
        try:
            report = refresh(cfg, hour)
        except Exception as e:  # reported, so the scheduler sees it
            return 1, {"ok": False, "error": f"{type(e).__name__}: {e}"}
        return 0, {"ok": True, **report}
    finally:
        f.close()
