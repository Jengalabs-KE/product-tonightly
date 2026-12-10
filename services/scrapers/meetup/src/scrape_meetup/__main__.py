"""python -m scrape_meetup run [--dry-run] [--fixtures DIR]

    python -m scrape_meetup run --dry-run                          # live gate check; today it stops and says why
    python -m scrape_meetup run --dry-run --fixtures tests/fixtures # offline, saved made-up pages

Takedown and kill switch use discovery's own commands on the same store:
    discovery takedown --url <event page> --reason "..." --requested-by organiser
    discovery purge-source --source scrape:meetup --reason "..."
"""

from __future__ import annotations

import argparse
import sys
from datetime import datetime
from pathlib import Path

from discovery.cli import DEFAULT_DB, DEFAULT_OPTOUT
from discovery.config import CONFIG_DIR, load_city
from discovery.db import connect_postgres, database_url
from discovery.optout import OptOutList
from discovery.store import Store

from .config import ConfigError, load_config
from .job import run_job


def _now(value: str | None, tz) -> datetime:
    if value:
        d = datetime.fromisoformat(value)
        return d.astimezone(tz) if d.tzinfo else d.replace(tzinfo=tz)
    return datetime.now(tz)


def cmd_run(args) -> int:
    try:
        cfg = load_config(args.config)
    except ConfigError as e:
        print(f"config refused: {e}", file=sys.stderr)
        return 1
    city = load_city("nairobi", CONFIG_DIR)
    now = _now(args.now, city.tz)
    fixtures = Path(args.fixtures).resolve() if args.fixtures else None
    stopped: set[str] = set()
    if fixtures:
        optout = OptOutList.load(fixtures / "optout.json")
        optout.path = None  # never write into the fixtures
        store = Store(args.db or ":memory:")
    else:
        optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
        url = database_url(args.database_url)
        if url:
            store = Store(conn=connect_postgres(url))
            from discovery.writer import LiveWriter

            writer = LiveWriter(store, city)
            writer.load_controls()
            stopped = writer.stopped()  # a paused or opted-out scrape:meetup row stops the job
        else:
            db_path = args.db or str(DEFAULT_DB)
            if args.dry_run and not Path(db_path).exists():
                db_path = ":memory:"  # a dry run never creates a database
            store = Store(db_path)
    report = run_job(cfg, store=store, optout=optout, now=now, dry_run=args.dry_run, fixtures=fixtures,
                     stopped=stopped, city=city)
    print(report.summary())
    return 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="python -m scrape_meetup", description="Meetup event job (ships switched off)")
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="one run: gate, then read, clean, score and store")
    r.add_argument("--dry-run", action="store_true", help="store nothing")
    r.add_argument("--fixtures", help="read saved pages from this folder; never use the network")
    r.add_argument("--config", help="job settings (default config/meetup.toml)")
    r.add_argument("--db", help=f"SQLite store (default {DEFAULT_DB}, the one discovery's takedown uses)")
    r.add_argument("--database-url", help="the real database (default: DISCOVERY_DATABASE_URL)")
    r.add_argument("--optout", help=f"opt-out list (default {DEFAULT_OPTOUT})")
    r.add_argument("--now", help="pretend it is this time (ISO 8601)")
    r.set_defaults(func=cmd_run)
    args = p.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
